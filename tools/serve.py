#!/usr/bin/env python3
"""runs the site locally like cloudflare does

python3 tools/serve.py [port]          8788 if you don't pick one
python3 tools/serve.py [port] --lan    lets phones on the same wifi open it

python -m http.server doesn't work for this, it can't read _redirects so the short urls 404
"""

import argparse
import http.server
import os
import subprocess
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RULES_FILE = os.path.join(ROOT, "_redirects")
NOT_FOUND = os.path.join(ROOT, "404.html")

#cloudflare settings, not pages
CONFIG = {"/_redirects", "/_headers"}


#reads _redirects, gives back (pattern, target, status)
def rules():
    out = []
    if not os.path.exists(RULES_FILE):
        return out
    with open(RULES_FILE, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split()
            if len(parts) < 2:
                continue
            status = int(parts[2]) if len(parts) > 2 else 302
            out.append((parts[0], parts[1], status))
    return out


#finds the rule that matches, ones without a * go first
def apply_rules(path, table):
    for pattern, target, status in table:
        if "*" not in pattern and path == pattern:
            return target, status
    for pattern, target, status in table:
        if pattern.endswith("/*"):
            stem = pattern[:-1] #keep the trailing slash
            if path.startswith(stem):
                return target.replace(":splat", path[len(stem):]), status
    return None


#everything git ignores, so it doesn't get served
def ignored():
    try:
        out = subprocess.run(
            ["git", "ls-files", "--others", "--ignored", "--exclude-standard", "--directory"],
            cwd=ROOT, capture_output=True, text=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return ()
    return tuple("/" + line for line in out.splitlines() if line)


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kw):
        super().__init__(*args, directory=ROOT, **kw)

    def send_head(self):
        url = urllib.parse.urlsplit(self.path)
        if not self.host_allowed():
            #only answers to its own address, or other sites could read the repo through your browser
            self.send_error(403)
            return None
        if self.hidden(urllib.parse.unquote(url.path)):
            self.send_error(404)
            return None
        hit = apply_rules(url.path, rules())
        if hit:
            target, status = hit
            if status == 200:
                self.path = target
            else:
                if url.query and "?" not in target:
                    target += "?" + url.query
                self.send_response(status)
                self.send_header("Location", target)
                self.end_headers()
                return None
        #cloudflare serves page.html at /page
        path = urllib.parse.urlsplit(self.path).path
        if os.path.isfile(self.translate_path(path) + ".html"):
            self.path = path + ".html"
        return super().send_head()

    def host_allowed(self):
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]").lower()
        return host in self.server.hosts

    #stuff cloudflare wouldn't serve
    def hidden(self, path):
        if path in CONFIG:
            return True
        if any(part.startswith(".") and part != ".well-known" for part in path.split("/")):
            return True
        return any(path == p.rstrip("/") or path.startswith(p) for p in self.server.ignored)

    def list_directory(self, path):
        #no folder listings
        self.send_error(404)
        return None

    def send_error(self, code, message=None, explain=None):
        if code != 404 or not os.path.isfile(NOT_FOUND):
            return super().send_error(code, message, explain)
        with open(NOT_FOUND, "rb") as fh:
            body = fh.read()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def end_headers(self):
        #same header cloudflare sends, without it browsers hang on to old css and js
        self.send_header("Cache-Control", "public, max-age=0, must-revalidate")
        super().end_headers()

    #shorter log lines
    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))


#finds this computer's ip on the wifi, doesn't actually send anything
def lan_address():
    import socket
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("192.0.2.1", 9)) #fake address, goes nowhere
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("port", nargs="?", type=int, default=8788)
    ap.add_argument("--lan", action="store_true", help="also answer on the local network")
    a = ap.parse_args()
    #only this computer unless you use --lan, it serves the whole repo
    server = http.server.ThreadingHTTPServer(("0.0.0.0" if a.lan else "127.0.0.1", a.port), Handler)
    server.hosts = {"localhost", "127.0.0.1", "::1"}
    server.ignored = ignored()
    print("serving %s  (%d rules from _redirects)" % (ROOT, len(rules())), flush=True)
    print("  http://127.0.0.1:%d" % a.port, flush=True)
    if a.lan:
        ip = lan_address()
        if ip:
            server.hosts.add(ip)
        print("  http://%s:%d   on this network" % (ip or "<this machine>", a.port), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
