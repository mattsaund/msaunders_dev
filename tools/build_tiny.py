#!/usr/bin/env python3
"""builds the browser version of tiny into pages/projects/tiny/app/

python3 tools/build_tiny.py              everything
python3 tools/build_tiny.py --project    just project.json
python3 tools/build_tiny.py --wasm       tiny.wasm, the licenses and the first frames
python3 tools/build_tiny.py --start      just the first frames, using the tiny.wasm already in app/

pages/projects/tiny/web/ is a clone of tiny. main is the real one, web has the browser changes

tiny.wasm         the program
project.json      the code it opens and the saved git answers
start/            first frame at every size, one file per height
manifest.json     hashes so the page gets the new ones

app/ only changes if the whole build works
"""

import argparse
import gzip
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import textwrap

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLONE = os.path.join(ROOT, "pages", "projects", "tiny", "web")
OUT = os.path.join(ROOT, "pages", "projects", "tiny", "app")
WASM_OPT = os.path.expanduser("~/.local/opt/binaryen/bin/wasm-opt")
TARGET = "wasm32-wasip1"

#folder name that shows up in tiny
PROJECT_DIR = "tiny"

#way more commits than would ever fit, the page cuts it off
GRAPH_LIMIT = "1000"

#every size the page can be, same as COLS and ROWS in term.js
#change both or the screen is blank until you press start
START_SIZES = [(c, r) for r in range(24, 49, 2) for c in range(40, 161, 4)]

#wasmtime gets its own venv
TOOLS_VENV = os.path.expanduser("~/.local/opt/tiny-web-venv")


#wasm-opt needs every feature listed, and it has its own names for them
FEATURE_FLAGS = {
    "bulk-memory": ["--enable-bulk-memory", "--enable-bulk-memory-opt"],
    "bulk-memory-opt": ["--enable-bulk-memory-opt"],
    "call-indirect-overlong": ["--enable-call-indirect-overlong"],
    "exception-handling": ["--enable-exception-handling"],
    "multivalue": ["--enable-multivalue"],
    "mutable-globals": ["--enable-mutable-globals"],
    "nontrapping-fptoint": ["--enable-nontrapping-float-to-int"],
    "reference-types": ["--enable-reference-types"],
    "sign-ext": ["--enable-sign-ext"],
    "simd128": ["--enable-simd"],
    "tail-call": ["--enable-tail-call"],
}

#what rust turns on when the module doesn't say
RUST_DEFAULT_FEATURES = ["bulk-memory", "sign-ext", "mutable-globals",
                         "nontrapping-fptoint", "multivalue", "reference-types",
                         "call-indirect-overlong"]


#features the module says it uses, None if it doesn't say
def target_features(path):
    with open(path, "rb") as fh:
        d = fh.read()

    def leb(i):
        r = s = 0
        while True:
            b = d[i]
            i += 1
            r |= (b & 0x7F) << s
            s += 7
            if b < 0x80:
                return r, i

    i = 8
    while i < len(d):
        sid = d[i]
        size, i = leb(i + 1)
        end = i + size
        if sid == 0:
            n, j = leb(i)
            if d[j:j + n] == b"target_features":
                count, j = leb(j + n)
                used = []
                for _ in range(count):
                    prefix = d[j]
                    ln, j = leb(j + 1)
                    if prefix == ord("+"):
                        used.append(d[j:j + ln].decode())
                    j += ln
                return used
        i = end
    return None


def run(cmd, cwd=None, env=None):
    r = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True)
    if r.returncode != 0:
        sys.exit("failed: {}\n{}".format(" ".join(cmd), r.stderr.decode("utf-8", "replace")))
    return r.stdout


def kb(n):
    return "{:,} KB".format(round(n / 1024))


def project(stage):
    commit = run(["git", "rev-parse", "--short", "main"], cwd=CLONE).decode().strip()

    #files come from main, not web. text only, images would just make it bigger
    files, skipped = {}, []
    with tarfile.open(fileobj=io.BytesIO(run(["git", "archive", "main"], cwd=CLONE))) as tar:
        for m in tar.getmembers():
            if m.isfile():
                data = tar.extractfile(m).read()
                try:
                    files[m.name] = data.decode("utf-8")
                except UnicodeDecodeError:
                    skipped.append(m.name)

    #real answers from a real checkout, same flags tiny uses
    env = dict(os.environ, GIT_OPTIONAL_LOCKS="0")
    with tempfile.TemporaryDirectory() as tmp:
        co = os.path.join(tmp, "checkout")
        run(["git", "clone", "--quiet", "--single-branch", "--branch", "main", CLONE, co])
        asked = {
            #source control
            "status": ["status", "--porcelain=v1", "--branch", "-z"],
            "graph": ["log", "--graph", "--all", "--decorate", "--color=never",
                      "--date=short", "--pretty=format:%h %d %s", "-n", GRAPH_LIMIT],
            "head": ["rev-parse", "--verify", "--quiet", "HEAD"],
            "remote": ["remote"],
            #branch list
            "branches": ["for-each-ref",
                         "--format=%(HEAD)%00%(refname)%00%(upstream:short)%00%(upstream:track,nobracket)",
                         "refs/heads", "refs/remotes"],
        }
        answers = {name: run(["git"] + args, cwd=co, env=env).decode("utf-8") for name, args in asked.items()}

    image = {
        "commit": commit,
        "dir": PROJECT_DIR,
        "files": files,
        "git": answers,
    }
    data = json.dumps(image, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with open(os.path.join(stage, "project.json"), "wb") as fh:
        fh.write(data)
    print("  project.json   {} files at {}   {} raw, ~{} gzipped".format(
        len(files), commit, kb(len(data)), kb(len(gzip.compress(data, 9)))))
    if skipped:
        print("                 left out, not text: " + ", ".join(sorted(skipped)))


def wasm(stage):
    #rust puts file paths in the wasm, this hides my home folder
    home = os.path.expanduser("~")
    c_flags = "CFLAGS_" + TARGET.replace("-", "_")
    env = dict(os.environ)
    env["RUSTFLAGS"] = (env.get("RUSTFLAGS", "") + " --remap-path-prefix={}=~".format(home)).strip()
    env[c_flags] = (env.get(c_flags, "") + " -ffile-prefix-map={}=~".format(home)).strip()
    run(["cargo", "build", "--release", "--lib", "--target", TARGET], cwd=CLONE, env=env)
    built = os.path.join(CLONE, "target", TARGET, "release", "tiny.wasm")
    out = os.path.join(stage, "tiny.wasm")
    if os.path.exists(WASM_OPT):
        features = target_features(built)
        if features is None:
            features = RUST_DEFAULT_FEATURES
        flags = [f for name in features for f in FEATURE_FLAGS.get(name, [])]
        run([WASM_OPT, "-Oz", "--strip-debug"] + flags + [built, "-o", out])
    else:
        shutil.copyfile(built, out)
        print("  (wasm-opt not found at {}; shipped unoptimized)".format(WASM_OPT))
    raw = os.path.getsize(out)
    with open(out, "rb") as fh:
        gz = len(gzip.compress(fh.read(), 9))
    print("  tiny.wasm      {} raw, ~{} gzipped   (cargo output {})".format(
        kb(raw), kb(gz), kb(os.path.getsize(built))))


#tiny's license and notices to go with the wasm
#stops if a crate isn't in the notices
def licenses():
    license = run(["git", "show", "main:LICENSE"], cwd=CLONE)
    notices = run(["git", "show", "main:THIRD-PARTY-NOTICES.md"], cwd=CLONE).decode("utf-8")
    notices = notices.replace("\r\n", "\n")
    if "\n## Crates\n" not in notices:
        sys.exit("tiny's THIRD-PARTY-NOTICES.md has no '## Crates' part to check the build against")
    commit = run(["git", "rev-parse", "--short", "main"], cwd=CLONE).decode().strip()

    #crates in the notices, they look like "### name 1.2.3"
    listed = set()
    crates = notices.split("\n## Crates\n", 1)[1].split("\n## ", 1)[0]
    for m in re.finditer(r"^### ([A-Za-z0-9_-]+) (\d\S*(?:, \d\S*)*)$", crates, re.M):
        for version in m.group(2).split(", "):
            listed.add((m.group(1), version))

    #crates that are really in the wasm
    tree = run(["cargo", "tree", "--target", TARGET, "-e", "normal,no-proc-macro",
                "--prefix", "none", "--no-dedupe"], cwd=CLONE).decode("utf-8")
    inside = set()
    for line in tree.splitlines():
        m = re.match(r"^(\S+) v(\S+)", line)
        if m and m.group(1) != "tiny":
            inside.add((m.group(1), m.group(2)))

    unlisted = sorted(inside - listed)
    if unlisted:
        sys.exit("the browser build carries crates tiny's notices do not list: "
                 + ", ".join("{} {}".format(*c) for c in unlisted)
                 + "\nwrite the notices again in tiny (see its src/licenses.rs)")
    left_out = sorted(listed - inside)
    note = ("This copy ships with the browser build of tiny at msaunders.dev/tiny/, "
            "built from tiny {} for WebAssembly. Below this note is tiny's own "
            "notices file, unchanged. The browser build carries every crate it "
            "lists except any named here, and it does not carry Lua, which it "
            "leaves out along with plugins. The syntax definitions' "
            "acknowledgments are in SYNTAX-ACKNOWLEDGMENTS.md beside this file."
            ).format(commit)
    wrap = dict(width=76, break_on_hyphens=False, break_long_words=False)
    text = textwrap.fill(note, **wrap)
    if left_out:
        #the no-break space keeps the name and version on one line
        #don't indent it or markdown thinks it's code
        names = ", ".join("{}\u00a0{}".format(*c) for c in left_out) + "."
        text += "\n\n" + textwrap.fill(
            "Not in the browser build: " + names, **wrap).replace("\u00a0", " ")
    print("  licenses       {} crates in the wasm, all listed; {} listed ones not in it".format(
        len(inside), len(left_out)))
    #has to be ---, === would turn the note into a heading
    return license, text + "\n\n---\n\n" + notices


def write_licenses(stage, files):
    license, notices = files
    with open(os.path.join(stage, "LICENSE"), "wb") as fh:
        fh.write(license)
    with open(os.path.join(stage, "THIRD-PARTY-NOTICES.md"), "w", encoding="utf-8") as fh:
        fh.write(notices)


#runs tiny at every size and saves the first frame
def start_frames(stage):
    py = os.path.join(TOOLS_VENV, "bin", "python")
    if not os.path.exists(py):
        run([sys.executable, "-m", "venv", TOOLS_VENV])
    if subprocess.run([py, "-c", "import wasmtime, brotli"], capture_output=True).returncode:
        run([py, "-m", "pip", "install", "--quiet", "wasmtime", "brotli"])
    if subprocess.run([py, os.path.abspath(__file__), "--start-worker", stage]).returncode:
        sys.exit("start frames failed")


#the part that needs wasmtime, runs in its venv
def start_worker(stage):
    import ctypes
    import time
    import wasmtime

    def made(name):
        here = os.path.join(stage, name)
        return here if os.path.exists(here) else os.path.join(OUT, name)

    with open(made("project.json"), encoding="utf-8") as fh:
        project = json.load(fh)
    engine = wasmtime.Engine()
    module = wasmtime.Module.from_file(engine, made("tiny.wasm"))
    linker = wasmtime.Linker(engine)
    linker.define_wasi()

    def read(store, ex, name):
        ptr, n = ex[name + "_ptr"](store), ex[name + "_len"](store)
        memory = ex["memory"]
        try:
            return bytes(memory.read(store, ptr, ptr + n))
        except AttributeError:
            base = ctypes.addressof(memory.data_ptr(store).contents)
            return ctypes.string_at(base + ptr, n)

    by_rows = {}
    began = time.time()
    with tempfile.TemporaryDirectory() as root:
        #same files term.js makes but on disk
        for path, text in project["files"].items():
            full = os.path.join(root, project["dir"], path)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            with open(full, "w", encoding="utf-8") as fh:
                fh.write(text)
        os.makedirs(os.path.join(root, ".tiny-web"))
        for name, text in project["git"].items():
            with open(os.path.join(root, ".tiny-web", name), "w", encoding="utf-8") as fh:
                fh.write(text)
        #empty .git and the last commit, same as term.js
        os.makedirs(os.path.join(root, project["dir"], ".git"))
        for path, text in project["files"].items():
            full = os.path.join(root, ".tiny-web", "committed", path)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            with open(full, "w", encoding="utf-8") as fh:
                fh.write(text)
        os.makedirs(os.path.join(root, "home", ".config"))
        os.makedirs(os.path.join(root, "tmp"))

        #starts over for each size, resizing doesn't give the same frame
        for cols, rows in START_SIZES:
            store = wasmtime.Store(engine)
            wasi = wasmtime.WasiConfig()
            wasi.argv = ["tiny"]
            wasi.env = [("HOME", "/home"), ("XDG_CONFIG_HOME", "/home/.config"), ("TERM", "xterm-256color")]
            try:
                wasi.preopen_dir(root, "/")
            except TypeError:
                wasi.preopen_dir(root, "/", wasmtime.DirPerms.READ_WRITE, wasmtime.FilePerms.READ_WRITE)
            store.set_wasi(wasi)
            ex = linker.instantiate(store, module).exports(store)
            if ex["tiny_start"](store, cols, rows) != 0:
                sys.exit("tiny_start failed at {}x{}: {}".format(
                    cols, rows, read(store, ex, "tiny_error").decode("utf-8", "replace")))
            frame = read(store, ex, "tiny_frame").decode("utf-8")
            by_rows.setdefault(rows, {})["{}x{}".format(cols, rows)] = frame

    #one file per height so the page only gets the one it needs
    import brotli
    os.makedirs(os.path.join(stage, "start"))
    raw = packed = 0
    for rows, frames in sorted(by_rows.items()):
        data = json.dumps({"frames": frames}, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        with open(os.path.join(stage, "start", "{}.json".format(rows)), "wb") as fh:
            fh.write(data)
        raw += len(data)
        packed += len(brotli.compress(data, quality=5))
    print("  start/         {} frames in {} files, {:.1f}s   {} raw, ~{} brotli".format(
        len(START_SIZES), len(by_rows), time.time() - began, kb(raw), kb(packed)))

    #the syntax credits are only in the program so ask it for them
    store = wasmtime.Store(engine)
    store.set_wasi(wasmtime.WasiConfig())
    ex = linker.instantiate(store, module).exports(store)
    ex["tiny_acknowledgments"](store)
    text = read(store, ex, "tiny_acknowledgments")
    with open(os.path.join(stage, "SYNTAX-ACKNOWLEDGMENTS.md"), "wb") as fh:
        fh.write(text)
    print("  acknowledgments SYNTAX-ACKNOWLEDGMENTS.md   {} for the syntax definitions".format(kb(len(text))))


#moves it all into app/ once everything worked
def install(stage):
    os.makedirs(OUT, exist_ok=True)
    for name in os.listdir(stage):
        made, dest = os.path.join(stage, name), os.path.join(OUT, name)
        if os.path.isdir(made):
            shutil.rmtree(dest, ignore_errors=True)
        os.replace(made, dest)
    #old one from before they were split up
    if os.path.isdir(os.path.join(OUT, "start")) and os.path.exists(os.path.join(OUT, "start.json")):
        os.remove(os.path.join(OUT, "start.json"))
    #this used to be a .txt
    if os.path.exists(os.path.join(OUT, "THIRD-PARTY-NOTICES.md")) \
            and os.path.exists(os.path.join(OUT, "THIRD-PARTY-NOTICES.txt")):
        os.remove(os.path.join(OUT, "THIRD-PARTY-NOTICES.txt"))


#hash of every file for the page
def manifest():
    def entry(name):
        with open(os.path.join(OUT, name), "rb") as fh:
            return {"file": name, "hash": hashlib.md5(fh.read()).hexdigest()[:8]}

    man = {key: entry(name) for key, name in (("wasm", "tiny.wasm"), ("project", "project.json"))
           if os.path.exists(os.path.join(OUT, name))}
    start = os.path.join(OUT, "start")
    if os.path.isdir(start):
        heights = sorted(int(n[:-5]) for n in os.listdir(start) if n.endswith(".json"))
        man["start"] = {str(r): entry("start/{}.json".format(r)) for r in heights}
    with open(os.path.join(OUT, "manifest.json"), "w") as fh:
        json.dump(man, fh, indent=2)
        fh.write("\n")
    print("  manifest.json  " + ", ".join(
        "{}={}".format(man[k]["file"], man[k]["hash"]) for k in ("wasm", "project") if k in man)
        + ", start/ at {} heights".format(len(man.get("start", {}))))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--project", action="store_true", help="build project.json only")
    ap.add_argument("--wasm", action="store_true",
                    help="build tiny.wasm, and its licenses, opening frames and acknowledgments")
    ap.add_argument("--start", action="store_true",
                    help="build the opening frames and acknowledgments from the tiny.wasm in app/")
    ap.add_argument("--start-worker", metavar="STAGE", help=argparse.SUPPRESS)
    a = ap.parse_args()
    if a.start_worker:
        return start_worker(a.start_worker)
    every = not (a.project or a.wasm or a.start)
    print("building tiny for the browser...")
    #in target/ so git ignores it, and it's on the same disk
    os.makedirs(os.path.join(CLONE, "target"), exist_ok=True)
    stage = tempfile.mkdtemp(prefix="site-stage-", dir=os.path.join(CLONE, "target"))
    try:
        if every or a.wasm:
            notices = licenses()
            wasm(stage)
            write_licenses(stage, notices)
        if every or a.project:
            project(stage)
        if every or a.wasm or a.start:
            start_frames(stage)
        install(stage)
    finally:
        shutil.rmtree(stage, ignore_errors=True)
    manifest()
    print("done.")


if __name__ == "__main__":
    main()
