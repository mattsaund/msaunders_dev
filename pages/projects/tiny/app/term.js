//runs tiny in the page
//tiny is a terminal program so this gives it files, a keyboard, a mouse and a screen

import { WASI, File, Directory, OpenFile, PreopenDirectory, ConsoleStdout } from "./wasi/index.js";

const APP = new URL(".", import.meta.url);

//separators in the frame text, web.rs in the tiny repo has the format
const US = String.fromCharCode(0x1f);
const RS = String.fromCharCode(0x1e);
const GS = String.fromCharCode(0x1d);
const FS = String.fromCharCode(0x1c);
const LF = String.fromCharCode(0x0a);

//ratatui's style bits
const BOLD = 1, DIM = 2, ITALIC = 4, UNDERLINED = 8, REVERSED = 64, HIDDEN = 128, CROSSED_OUT = 256;

const BG = "#000000";
const FG = "#e6e6e6";
const CURSOR = "#3f8352"; //same green as the page
const FAMILY = '"Paper Mono", ui-monospace, monospace';

//sizes it can be, [min, max, step]. same as START_SIZES in build_tiny.py, change both
const COLS = [40, 160, 4];
const ROWS = [24, 48, 2];
//phones always get 30 rows
const PHONE_ROWS = 30;

//tiny's 16 colors
const ANSI = [
  "#000000", "#e06c75", "#7fbf7f", "#e5c07b", "#61afef", "#c678dd", "#56b6c2", "#c8c8c8",
  "#6b6b6b", "#ef8f97", "#a6e3a1", "#f2d58f", "#8cc8ff", "#dca3ef", "#8be0eb", "#ffffff",
];

//key numbers web.rs uses
const NAMED = {
  Enter: 1, Escape: 2, Backspace: 3, Tab: 4, ArrowLeft: 6, ArrowRight: 7, ArrowUp: 8,
  ArrowDown: 9, Home: 10, End: 11, PageUp: 12, PageDown: 13, Delete: 14, Insert: 15,
};

//lines get drawn by hand, the font leaves gaps between them
//goes up right down left. 1 is light, 2 is heavy, 3 is double
const BOX = {
  0x2500: [0, 1, 0, 1], 0x2501: [0, 2, 0, 2], 0x2502: [1, 0, 1, 0], 0x2503: [2, 0, 2, 0],
  0x2504: [0, 1, 0, 1], 0x2505: [0, 2, 0, 2], 0x2506: [1, 0, 1, 0], 0x2507: [2, 0, 2, 0],
  0x2508: [0, 1, 0, 1], 0x2509: [0, 2, 0, 2], 0x250A: [1, 0, 1, 0], 0x250B: [2, 0, 2, 0],
  0x250C: [0, 1, 1, 0], 0x250F: [0, 2, 2, 0], 0x2510: [0, 0, 1, 1], 0x2513: [0, 0, 2, 2],
  0x2514: [1, 1, 0, 0], 0x2517: [2, 2, 0, 0], 0x2518: [1, 0, 0, 1], 0x251B: [2, 0, 0, 2],
  0x251C: [1, 1, 1, 0], 0x2523: [2, 2, 2, 0], 0x2524: [1, 0, 1, 1], 0x252B: [2, 0, 2, 2],
  0x252C: [0, 1, 1, 1], 0x2533: [0, 2, 2, 2], 0x2534: [1, 1, 0, 1], 0x253B: [2, 2, 0, 2],
  0x253C: [1, 1, 1, 1], 0x254B: [2, 2, 2, 2],
  0x2550: [0, 3, 0, 3], 0x2551: [3, 0, 3, 0], 0x2554: [0, 3, 3, 0], 0x2557: [0, 0, 3, 3],
  0x255A: [3, 3, 0, 0], 0x255D: [3, 0, 0, 3], 0x2560: [3, 3, 3, 0], 0x2563: [3, 0, 3, 3],
  0x2566: [0, 3, 3, 3], 0x2569: [3, 3, 0, 3], 0x256C: [3, 3, 3, 3],
  0x2574: [0, 0, 0, 1], 0x2575: [1, 0, 0, 0], 0x2576: [0, 1, 0, 0], 0x2577: [0, 0, 1, 0],
  0x2578: [0, 0, 0, 2], 0x2579: [2, 0, 0, 0], 0x257A: [0, 2, 0, 0], 0x257B: [0, 0, 2, 0],
};
//rounded corners
const ARC = { 0x256D: "dr", 0x256E: "dl", 0x256F: "ul", 0x2570: "ur" };

const decoder = new TextDecoder();
const encoder = new TextEncoder();

const box = document.getElementById("term");
if (box) mount(box);

function mount(box) {
  const screen = box.querySelector(".term__screen");
  const start = box.querySelector(".term__start");
  const status = box.querySelector(".term__status");
  const section = box.closest(".try");
  const inner = box.closest(".try__inner");
  const buttons = [...document.querySelectorAll(".term__win")];
  const keys = [...document.querySelectorAll(".term__key")];

  let m = metrics();
  let want = { cols: 0, rows: 0 };
  let ex = null;
  let booting = null;
  let focused = false;
  let wheel = 0;
  let resizing = 0;
  let ticking = 0;
  let escaped = false; //last key was escape
  let pasteKey = false; //ctrl+v is about to paste
  let previewing = false; //scrolled close enough to show the first frame
  const startFiles = new Map(); //first frames, by height

  const manifest = fetch(new URL("manifest.json", APP), { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);

  const refit = () => {
    clearTimeout(resizing);
    resizing = setTimeout(fit, 80);
  };
  fit();
  new ResizeObserver(refit).observe(section);
  //height changes how many rows fit
  addEventListener("resize", refit);
  document.fonts.ready.then(fit);
  //redraw if the window moves to a screen with a different scale
  const watchScale = () =>
    matchMedia("(resolution: " + (window.devicePixelRatio || 1) + "dppx)").addEventListener(
      "change",
      () => {
        refit();
        watchScale();
      },
      { once: true },
    );
  watchScale();

  //dimmed first frame behind the button, loads when you scroll near it
  new IntersectionObserver(
    (entries, seen) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      previewing = true;
      preview();
    },
    { rootMargin: "600px 0px" },
  ).observe(section);

  start.addEventListener("click", () => boot().catch(() => {}));
  //buttons under the screen, they start tiny if it's not running
  const press = (b, f) =>
    b.addEventListener("click", async () => {
      try {
        await boot();
      } catch (_) {
        return;
      }
      call(f);
      paint();
      box.focus({ preventScroll: true });
    });
  buttons.forEach((b) => press(b, (t) => t.tiny_window(Number(b.dataset.window))));
  keys.forEach((b) => press(b, (t) => t.tiny_key(0, b.dataset.key.codePointAt(0), 2)));

  box.addEventListener("focus", () => {
    focused = true;
    box.classList.add("is-focused");
    paint();
  });
  box.addEventListener("blur", () => {
    focused = false;
    box.classList.remove("is-focused");
    paint();
  });
  box.addEventListener("mousedown", (e) => {
    if (!start.contains(e.target)) box.focus();
  });

  box.addEventListener("keydown", (e) => {
    if (!ex) {
      if (e.target === box && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        boot().catch(() => {});
      }
      return;
    }
    //escape then tab gets you out of the terminal
    if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) {
      const was = escaped;
      escaped = e.key === "Escape" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey;
      if (e.key === "Tab" && was) return;
    }
    //only the browser can read the clipboard so let it do the paste
    //if it doesn't, tiny pastes the last thing it copied
    if (e.ctrlKey && !e.altKey && e.key.toLowerCase() === "v") {
      pasteKey = !e.shiftKey;
      if (pasteKey) setTimeout(() => pasteKey && pasteInto("tiny_paste_key", ""), 100);
      return;
    }
    if (e.shiftKey && e.key === "Insert") return;
    if (e.isComposing || reserved(e)) return;
    const altGraph = e.getModifierState && e.getModifierState("AltGraph");
    const mods = (e.shiftKey ? 1 : 0) | (e.ctrlKey && !altGraph ? 2 : 0) | (e.altKey && !altGraph ? 4 : 0);
    let key;
    let ch = 0;
    if (e.key in NAMED) {
      key = NAMED[e.key];
      if (key === 4 && e.shiftKey) key = 5;
    } else if (/^F([1-9]|1[01])$/.test(e.key)) {
      key = 16;
      ch = Number(e.key.slice(1));
    } else if ([...e.key].length === 1) {
      key = 0;
      let c = e.key;
      //terminals send ctrl and a letter as lowercase
      if (mods & 2 && /^[A-Z]$/.test(c) && !e.shiftKey) c = c.toLowerCase();
      ch = c.codePointAt(0);
    } else {
      return; //shift, ctrl and other keys that don't type anything
    }
    e.preventDefault();
    call((t) => t.tiny_key(key, ch, mods));
    paint();
    handOver();
  });

  //ctrl+v is tiny's own paste, the others paste like a normal terminal
  box.addEventListener("paste", (e) => {
    if (!ex) return;
    e.preventDefault();
    const text = (e.clipboardData && e.clipboardData.getData("text")) || "";
    if (pasteKey) pasteInto("tiny_paste_key", text);
    else if (text) pasteInto("tiny_paste", text);
  });

  //mouse. left button and wheel go to tiny, the browser keeps the rest
  const cellAt = (e) => {
    const at = screen.getBoundingClientRect();
    return [
      Math.min(want.cols - 1, Math.max(0, Math.floor((e.clientX - at.left) / m.cw))),
      Math.min(want.rows - 1, Math.max(0, Math.floor((e.clientY - at.top) / m.ch))),
    ];
  };
  //true if the screen changed
  const send = (kind, [col, row], e) =>
    call((t) => t.tiny_mouse(kind, col, row, (e.shiftKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.altKey ? 4 : 0)));
  let held = null; //where the mouse is held down
  const drag = (e) => {
    const at = cellAt(e);
    if (at[0] === held[0] && at[1] === held[1]) return;
    held = at;
    if (send(2, at, e)) paint();
  };
  const release = (e) => {
    if (e.button !== 0) return;
    removeEventListener("mousemove", drag);
    removeEventListener("mouseup", release);
    held = null;
    if (send(1, cellAt(e), e)) paint();
    handOver();
  };
  screen.addEventListener("mousedown", (e) => {
    if (!ex || e.button !== 0) return;
    //don't select text or drag the canvas
    e.preventDefault();
    box.focus({ preventScroll: true });
    held = cellAt(e);
    if (send(0, held, e)) paint();
    handOver();
    addEventListener("mousemove", drag);
    addEventListener("mouseup", release);
  });

  //40px of scrolling is one notch
  screen.addEventListener(
    "wheel",
    (e) => {
      if (!ex) return;
      e.preventDefault();
      wheel += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const at = cellAt(e);
      let changed = false;
      while (Math.abs(wheel) >= 40) {
        changed = send(wheel > 0 ? 3 : 4, at, e) || changed;
        wheel -= Math.sign(wheel) * 40;
      }
      if (changed) paint();
    },
    { passive: false },
  );

  function say(text) {
    status.textContent = text;
  }

  //fn is tiny_paste or tiny_paste_key
  function pasteInto(fn, text) {
    pasteKey = false;
    call((t) => {
      const bytes = encoder.encode(text);
      const at = t.tiny_text(bytes.length);
      //has to be read now, the buffer changes when the memory grows
      new Uint8Array(t.memory.buffer, at, bytes.length).set(bytes);
      t[fn]();
    });
    paint();
  }

  //sends what tiny copied to the clipboard and opens links from notes, web and mail only
  //browsers only allow it right after a key or a click
  function handOver() {
    const [text, link] = call((t) => {
      const n = t.tiny_copied_len(), l = t.tiny_link_len();
      return [n ? read(t, t.tiny_copied_ptr(), n) : "", l ? read(t, t.tiny_link_ptr(), l) : ""];
    }) || ["", ""];
    if (text && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
    if (/^mailto:/i.test(link)) location.href = link;
    else if (/^https?:\/\//i.test(link)) window.open(link, "_blank", "noopener,noreferrer");
  }

  //every call to tiny goes through here, if it crashes it stops and you can restart
  function call(f) {
    if (!ex) return undefined;
    try {
      return f(ex);
    } catch (err) {
      stopped(err);
      return undefined;
    }
  }

  function stopped(err) {
    clearInterval(ticking);
    ex = null;
    booting = null;
    box.classList.remove("is-running");
    start.disabled = false;
    say("tiny stopped: " + ((err && err.message) || err) + ". Press the button to start it again.");
    console.error(err);
  }

  function boot() {
    if (booting) return booting;
    //focus first or the page jumps back to the top
    box.focus({ preventScroll: true });
    start.disabled = true;
    say("Loading tiny...");
    booting = load().catch((err) => {
      booting = null;
      ex = null;
      start.disabled = false;
      say("tiny could not start: " + ((err && err.message) || err));
      console.error(err);
      throw err;
    });
    return booting;
  }

  async function load() {
    const man = await manifest;
    if (!man || !man.wasm || !man.project) throw new Error("the build is missing");
    const url = (f) => new URL(f.file + "?v=" + f.hash, APP);
    const [project] = await Promise.all([
      fetch(url(man.project)).then((r) => {
        if (!r.ok) throw new Error("project.json " + r.status);
        return r.json();
      }),
      document.fonts.load("400 " + m.fs + "px " + FAMILY),
      document.fonts.load("700 " + m.fs + "px " + FAMILY),
    ]);

    const wasi = new WASI(
      ["tiny"],
      ["HOME=/home", "XDG_CONFIG_HOME=/home/.config", "TERM=xterm-256color"],
      [
        new OpenFile(new File([])),
        ConsoleStdout.lineBuffered((line) => console.log("[tiny]", line)),
        ConsoleStdout.lineBuffered((line) => console.warn("[tiny]", line)),
        new PreopenDirectory("/", filesystem(project)),
      ],
      //logs everything if this isn't off
      { debug: false },
    );
    const imports = { wasi_snapshot_preview1: wasi.wasiImport };
    let instance;
    try {
      ({ instance } = await WebAssembly.instantiateStreaming(fetch(url(man.wasm)), imports));
    } catch (_) {
      //backup for servers that send the wrong type for wasm
      const bytes = await (await fetch(url(man.wasm))).arrayBuffer();
      ({ instance } = await WebAssembly.instantiate(bytes, imports));
    }
    wasi.initialize(instance);
    const exports = instance.exports;
    if (exports.tiny_start(want.cols, want.rows) !== 0) {
      throw new Error(read(exports, exports.tiny_error_ptr(), exports.tiny_error_len()));
    }
    ex = exports;
    //draw first, then take off the dimming
    paint();
    box.classList.add("is-running");
    say("");
    box.focus({ preventScroll: true });
    //checks git and the files twice a second
    ticking = setInterval(() => {
      if (!document.hidden && call((t) => t.tiny_tick())) paint();
    }, 500);
  }

  function fit() {
    m = metrics();
    const style = getComputedStyle(section);
    const room = section.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const cols = snap(Math.floor((room - 2 * m.pad - 2) / m.cw), COLS);
    const rows = m.small ? PHONE_ROWS : snap(Math.floor(heightLeft() / m.ch), ROWS);
    const dpr = window.devicePixelRatio || 1;
    inner.style.width = cols * m.cw + 2 * m.pad + 2 + "px";
    box.style.padding = m.pad + "px";
    if (cols === want.cols && rows === want.rows && dpr === want.dpr) return;
    const resized = cols !== want.cols || rows !== want.rows;
    want = { cols, rows, dpr };
    if (ex) {
      if (resized) call((t) => t.tiny_resize(cols, rows));
      paint();
    } else {
      sizeScreen(cols, rows);
      if (previewing) preview();
    }
  }

  //tallest it can be with the whole page still in the window
  function heightLeft() {
    const s = screen.getBoundingClientRect();
    const below = section.getBoundingClientRect().bottom - s.bottom;
    return window.innerHeight - (s.top + window.scrollY) - below;
  }

  function sizeScreen(cols, rows) {
    const dpr = window.devicePixelRatio || 1;
    const w = cols * m.cw;
    const h = rows * m.ch;
    screen.style.width = w + "px";
    screen.style.height = h + "px";
    const W = Math.round(w * dpr);
    const H = Math.round(h * dpr);
    if (screen.width !== W || screen.height !== H) {
      screen.width = W;
      screen.height = H;
    }
    return dpr;
  }

  function paint() {
    call((t) => draw(read(t, t.tiny_frame_ptr(), t.tiny_frame_len())));
  }

  //first frame, build_tiny.py makes these ahead of time
  function preview() {
    if (ex) return;
    const { cols, rows } = want;
    let frames = startFiles.get(rows);
    if (!frames) {
      frames = manifest
        .then((man) => {
          const f = man && man.start && man.start[rows];
          return f ? fetch(new URL(f.file + "?v=" + f.hash, APP)).then((r) => (r.ok ? r.json() : null)) : null;
        })
        .then((data) => (data && data.frames) || null)
        .catch(() => null);
      startFiles.set(rows, frames);
    }
    Promise.all([
      frames,
      document.fonts.load("400 " + m.fs + "px " + FAMILY),
      document.fonts.load("700 " + m.fs + "px " + FAMILY),
    ])
      .then(([found]) => {
        const raw = found && found[cols + "x" + rows];
        //skip it if the size changed while it was loading
        if (raw && !ex && want.cols === cols && want.rows === rows) draw(raw);
      })
      .catch(() => {});
  }

  //draws one frame
  function draw(raw) {
    const nl = raw.indexOf(LF);
    const [cols, rows, cx, cy, shown, win] = raw.slice(0, nl).split(" ").map(Number);
    const lines = raw.slice(nl + 1).split(GS);
    const dpr = sizeScreen(cols, rows);
    const ctx = screen.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, cols * m.cw, rows * m.ch);
    ctx.textBaseline = "alphabetic";
    //centers the text
    const baseline = Math.round(m.ch / 2 + m.fs * 0.36);
    //middle of the > in paper mono
    const axis = baseline - m.fs * 0.3135;
    let font = "";
    let adv = m.cw;
    let under = "";

    for (let y = 0; y < rows; y++) {
      const line = lines[y];
      if (!line) continue;
      let x = 0;
      for (const run of line.split(RS)) {
        if (!run) continue;
        const a = run.indexOf(US);
        const b = run.indexOf(US, a + 1);
        const c = run.indexOf(US, b + 1);
        const mods = Number(run.slice(b + 1, c));
        const cells = run.slice(c + 1).split(FS);
        let fg = color(Number(run.slice(0, a)), FG);
        let bg = color(Number(run.slice(a + 1, b)), BG);
        if (mods & REVERSED) [fg, bg] = [bg, fg];
        const px = x * m.cw;
        const py = y * m.ch;
        const n = cells.length;
        if (y === cy && cx >= x && cx < x + n) under = cells[cx - x];
        if (bg !== BG) {
          ctx.fillStyle = bg;
          ctx.fillRect(px, py, n * m.cw, m.ch);
        }
        if (!(mods & HIDDEN)) {
          const f = (mods & ITALIC ? "italic " : "") + (mods & BOLD ? 700 : 400) + " " + m.fs + "px " + FAMILY;
          if (f !== font) {
            ctx.font = font = f;
            adv = advance(ctx, f);
          }
          ctx.globalAlpha = mods & DIM ? 0.55 : 1;
          ctx.fillStyle = fg;
          drawCells(ctx, cells, x, py, py + baseline, py + axis, fg, adv);
          ctx.globalAlpha = 1;
        }
        if (mods & UNDERLINED) {
          ctx.fillStyle = fg;
          ctx.fillRect(px, py + m.ch - 2, n * m.cw, 1);
        }
        if (mods & CROSSED_OUT) {
          ctx.fillStyle = fg;
          ctx.fillRect(px, py + Math.round(m.ch / 2), n * m.cw, 1);
        }
        x += n;
      }
    }

    if (shown && cx < cols && cy < rows) {
      const px = cx * m.cw;
      const py = cy * m.ch;
      if (focused) {
        ctx.fillStyle = CURSOR;
        ctx.fillRect(px, py, m.cw, m.ch);
        if (under && under !== " ") {
          ctx.font = "400 " + m.fs + "px " + FAMILY;
          ctx.fillStyle = "#ffffff";
          const shape = SHAPES[under.codePointAt(0)];
          if (shape) drawShape(ctx, shape, px, py + axis, m.cw);
          else ctx.fillText(under, px, py + baseline);
        }
      } else {
        ctx.strokeStyle = CURSOR;
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, m.cw - 1, m.ch - 1);
      }
    }

    buttons.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.window) === win)));
  }

  //normal text gets drawn all at once, one letter at a time is slow
  function drawCells(ctx, cells, x0, py, base, axis, fg, adv) {
    const stretch = m.cw / adv;
    let from = -1;
    let text = "";
    const flush = () => {
      if (!text) return;
      if (Math.abs(stretch - 1) < 1e-4) {
        ctx.fillText(text, from * m.cw, base);
      } else {
        ctx.save();
        ctx.translate(from * m.cw, base);
        ctx.scale(stretch, 1);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
      text = "";
      from = -1;
    };
    for (let i = 0; i < cells.length; i++) {
      const s = cells[i];
      const col = x0 + i;
      if (s.length === 1 && s.charCodeAt(0) < 128) {
        if (from < 0) {
          if (s === " ") continue;
          from = col;
        }
        text += s;
        continue;
      }
      flush();
      if (!s) continue; //covered by the wide letter before it
      const cp = s.codePointAt(0);
      if (SHAPES[cp]) {
        drawShape(ctx, SHAPES[cp], col * m.cw, axis, m.cw);
        continue;
      }
      if (BOX[cp] || ARC[cp]) {
        drawBox(ctx, cp, col * m.cw, py, m.cw, m.ch, fg);
        continue;
      }
      const span = cells[i + 1] === "" || wide(cp) ? 2 : 1;
      const room = span * m.cw;
      const w = ctx.measureText(s).width;
      if (w > room + 0.5) {
        ctx.save();
        ctx.translate(col * m.cw, base);
        ctx.scale(room / w, 1);
        ctx.fillText(s, 0, 0);
        ctx.restore();
      } else {
        ctx.fillText(s, col * m.cw + (room - w) / 2, base);
      }
    }
    flush();
  }
}

//14.4px and 9.6px make every column exactly 9px and 6px
function metrics() {
  const small = window.matchMedia("(max-width: 560px)").matches;
  return small ? { small, fs: 9.6, cw: 6, ch: 14, pad: 6 } : { small, fs: 14.4, cw: 9, ch: 20, pad: 12 };
}

//keeps n in range and on a step
function snap(n, [min, max, step]) {
  return Math.max(min, Math.min(max, min + Math.floor((n - min) / step) * step));
}

//how wide the font really is, canvas is off by a tiny bit
const advances = new Map();
function advance(ctx, font) {
  let a = advances.get(font);
  if (a === undefined) {
    a = ctx.measureText("M".repeat(64)).width / 64;
    advances.set(font, a);
  }
  return a;
}

//three marks paper mono doesn't have
const SHAPES = { 0x25b8: "right", 0x25be: "down", 0x25aa: "square" };

function drawShape(ctx, kind, x, axis, w) {
  const cx = x + w / 2;
  if (kind === "square") {
    const s = Math.max(2, Math.round(w * 0.44));
    ctx.fillRect(Math.round(cx - s / 2), Math.round(axis - s / 2), s, s);
    return;
  }
  //s is the base, h is how far the point goes
  const s = w * 0.62;
  const h = s * 0.85;
  ctx.beginPath();
  if (kind === "right") {
    ctx.moveTo(cx - h / 2, axis - s / 2);
    ctx.lineTo(cx + h / 2, axis);
    ctx.lineTo(cx - h / 2, axis + s / 2);
  } else {
    ctx.moveTo(cx - s / 2, axis - h / 2);
    ctx.lineTo(cx + s / 2, axis - h / 2);
    ctx.lineTo(cx, axis + h / 2);
  }
  ctx.closePath();
  ctx.fill();
}

//keys the browser keeps, like tabs, reload and dev tools
//ctrl+r is tiny's so reload is only f5 or ctrl+shift+r
function reserved(e) {
  if (e.metaKey) return true;
  if (/^F(5|11|12)$/.test(e.key)) return true;
  if (!e.ctrlKey) return false;
  return /^(Tab|[1-9]|[lnqtw])$/i.test(e.key) || (e.shiftKey && /^[cijr]$/i.test(e.key));
}

function drawBox(ctx, cp, x, y, w, h, fg) {
  const t = Math.max(1, Math.round(w / 9));
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  const arc = ARC[cp];
  if (arc) {
    const lx = cx - Math.floor(t / 2) + t / 2;
    const ly = cy - Math.floor(t / 2) + t / 2;
    const r = Math.min(w, h) / 2;
    const down = arc[0] === "d";
    const right = arc[1] === "r";
    ctx.strokeStyle = fg;
    ctx.lineWidth = t;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.moveTo(lx, down ? y + h : y);
    ctx.lineTo(lx, ly + (down ? r : -r));
    ctx.arcTo(lx, ly, lx + (right ? r : -r), ly, r);
    ctx.lineTo(right ? x + w : x, ly);
    ctx.stroke();
    return;
  }
  const [up, right, down, left] = BOX[cp];
  ctx.fillStyle = fg;
  const reach = t; //goes a little past the middle so both halves touch
  const vert = (k, y0, y1) => {
    if (!k) return;
    if (k === 3) {
      ctx.fillRect(cx - t - 1, y0, t, y1 - y0);
      ctx.fillRect(cx + 1, y0, t, y1 - y0);
      return;
    }
    const s = k === 2 ? 2 * t : t;
    ctx.fillRect(cx - Math.floor(s / 2), y0, s, y1 - y0);
  };
  const horiz = (k, x0, x1) => {
    if (!k) return;
    if (k === 3) {
      ctx.fillRect(x0, cy - t - 1, x1 - x0, t);
      ctx.fillRect(x0, cy + 1, x1 - x0, t);
      return;
    }
    const s = k === 2 ? 2 * t : t;
    ctx.fillRect(x0, cy - Math.floor(s / 2), x1 - x0, s);
  };
  vert(up, y, cy + reach);
  vert(down, cy - reach, y + h);
  horiz(left, x, cx + reach);
  horiz(right, cx - reach, x + w);
}

//letters that take up two columns, like emoji
function wide(cp) {
  return (
    (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe4f) || (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1f64f) || (cp >= 0x1f900 && cp <= 0x1f9ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

const colors = new Map();
function color(n, fallback) {
  if (n < 0) return fallback;
  let c = colors.get(n);
  if (c) return c;
  if (n < 16) {
    c = ANSI[n];
  } else if (n < 232) {
    const v = [0, 95, 135, 175, 215, 255];
    const i = n - 16;
    c = hex(v[Math.floor(i / 36)], v[Math.floor(i / 6) % 6], v[i % 6]);
  } else if (n < 256) {
    const g = 8 + (n - 232) * 10;
    c = hex(g, g, g);
  } else {
    const rgb = n - 16777216;
    c = hex((rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255);
  }
  colors.set(n, c);
  return c;
}

function hex(r, g, b) {
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function read(exports, ptr, len) {
  return decoder.decode(new Uint8Array(exports.memory.buffer, ptr, len));
}

//files tiny gets. its own code, saved git answers and a home folder
function filesystem(project) {
  const tree = {};
  for (const [path, text] of Object.entries(project.files)) {
    const parts = path.split("/");
    let node = tree;
    for (const part of parts.slice(0, -1)) node = node[part] || (node[part] = {});
    node[parts[parts.length - 1]] = text;
  }
  const entries = (node, options) =>
    new Map(
      Object.entries(node).map(([name, v]) => [
        name,
        typeof v === "string" ? new File(encoder.encode(v), options) : new Directory(entries(v, options)),
      ]),
    );
  //the copy you edit. the empty .git makes tiny think it's a repo
  const own = entries(tree);
  own.set(".git", new Directory(new Map()));
  return new Map([
    [project.dir, new Directory(own)],
    //saved git answers, and the last commit so it can show what changed
    [
      ".tiny-web",
      new Directory(
        new Map([
          ...Object.entries(project.git).map(([name, text]) => [name, new File(encoder.encode(text))]),
          ["committed", new Directory(entries(tree, { readonly: true }))],
        ]),
      ),
    ],
    ["home", new Directory(new Map([[".config", new Directory(new Map())]]))],
    ["tmp", new Directory(new Map())],
  ]);
}
