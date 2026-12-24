//hooks the controls up to the planet and the code panes
(function () {
  'use strict';

  //measures how wide the font really is so the planet comes out round
  //has to be the font the planet is drawn in
  var FONT = '"Paper Mono", monospace';
  function measureAspect() {
    var probe = document.createElement('pre');
    probe.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;top:0;' +
                          'font:100px/1 ' + FONT + ';white-space:pre;margin:0';
    probe.textContent = new Array(41).join('M'); //40 letters
    document.body.appendChild(probe);
    var w = probe.getBoundingClientRect().width / 40;
    document.body.removeChild(probe);
    return w > 0 ? w / 100 : 0;
  }
  Cosmos.setAspect(measureAspect());

  var cfg = Cosmos.defaults();
  var body = null; //the planet Cosmos.build made from cfg

  //every control in order. to add one put it here and in Cosmos.defaults()
  //real shows the real number instead of 0 to 100, invert runs it backwards
  //keepBody means it doesn't need a new planet, when hides it unless that setting is on
  var SPEC = [
    { key: 'texture', name: 'texture', type: 'select', options: [
        ['rock', 'rock'], ['ice', 'ice'],
        ['gas', 'gas giant'], ['lava', 'lava'], ['desert', 'desert']
      ] },
    //letter size, smaller means more of them
    { key: 'size', name: 'font size', type: 'range', min: 4, max: 40, real: true,
      fmt: function (v) { return Math.round(v) + ' px'; } },
    //stops at 1 so the planet never gets cut off
    { key: 'zoom', name: 'zoom', type: 'range', min: 0.08, max: 1 },
    //goes high enough to blow it out on purpose
    { key: 'brightness', name: 'brightness', type: 'range', min: 0.35, max: 3 },
    //backwards, more shadow is less ambient
    { key: 'ambient', name: 'shadow', type: 'range', min: 0, max: 0.6, invert: true },
    { key: 'craters', name: 'crater count', type: 'range', min: 0, max: 45, real: true },
    { key: 'lumpiness', name: 'lumpiness', type: 'range', min: 0, max: 1.4 },
    { key: 'tilt', name: 'tilt', type: 'range', min: -1.3, max: 1.3 },
    { key: 'roll', name: 'roll', type: 'range', min: -1.6, max: 1.6 },
    { key: 'rings', name: 'rings', type: 'check' },
    { key: 'ringInner', name: 'ring inner', type: 'range', min: 1.05, max: 2.4, when: 'rings' },
    { key: 'ringOuter', name: 'ring outer', type: 'range', min: 1.1, max: 3.2, when: 'rings' },
    //only stops the preview, the code you copy always spins
    { key: 'spin', name: 'spin', type: 'check', keepBody: true },
    { key: 'direction', name: 'direction', type: 'seg', when: 'spin', keepBody: true,
      options: [[-1, 'clockwise'], [1, 'counterclockwise']] },
    { key: 'speed', name: 'rotation speed', type: 'range', min: 0, max: 0.6, when: 'spin',
      keepBody: true },
    { key: 'color', name: 'color', type: 'color', keepBody: true },
    //number box, the max is as high as the random function goes
    { key: 'seed', name: 'seed', type: 'number', min: 0, max: 4294967295, step: 1,
      fmt: function (v) { return String(Math.round(v)); } }
  ];

  //every slider shows 0 to 100, these two switch between that and the real value
  var SLIDER_MAX = 100;

  function toSlider(c, v) {
    if (c.real) return Math.round(v); //already the real value
    var t = (v - c.min) / (c.max - c.min); //0 to 1
    if (c.invert) t = 1 - t;
    return Math.round(clamp01(t) * SLIDER_MAX);
  }

  function fromSlider(c, p) {
    if (c.real) return p;
    var t = clamp01(p / SLIDER_MAX);
    if (c.invert) t = 1 - t;
    return tidy(c.min + t * (c.max - c.min));
  }

  function clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }

  //six places so the code doesn't say 0.18200000000000016
  function tidy(v) { return Math.round(v * 1e6) / 1e6; }

  var host = document.getElementById('controls');
  var out = document.getElementById('out');
  var stage = document.querySelector('.stage');
  var dims = document.getElementById('dims');
  //parts of each row so sync() can find them
  var nodes = {};

  //builds the controls
  SPEC.forEach(function (c) {
    var wrap = document.createElement('div');
    wrap.className = 'ctl';
    wrap.dataset.key = c.key;

    var inline = c.type === 'check' || c.type === 'color';

    //name on the left, value on the right
    var val = null;
    if (!inline) {
      var top = document.createElement('div');
      top.className = 'ctl__top';
      var name = document.createElement('span');
      name.className = 'ctl__name';
      name.textContent = c.name;
      val = document.createElement('span');
      val.className = 'ctl__val';
      top.appendChild(name);
      top.appendChild(val);
      wrap.appendChild(top);
    }

    var input;
    if (c.type === 'range') {
      input = document.createElement('input');
      input.type = 'range';
      //0 to 100 unless it's real
      input.min = c.real ? c.min : 0;
      input.max = c.real ? c.max : SLIDER_MAX;
      input.step = 1;
    } else if (c.type === 'select') {
      input = document.createElement('select');
      c.options.forEach(function (o) {
        var op = document.createElement('option');
        op.value = o[0]; op.textContent = o[1];
        input.appendChild(op);
      });
    } else if (c.type === 'check') {
      input = document.createElement('input');
      input.type = 'checkbox';
    } else if (c.type === 'color') {
      input = document.createElement('input');
      input.type = 'color';
    } else if (c.type === 'number') {
      input = document.createElement('input');
      input.type = 'number';
      input.min = c.min; input.max = c.max; input.step = c.step;
    } else if (c.type === 'seg') {
      input = document.createElement('div');
      input.className = 'seg';
      c.options.forEach(function (o) {
        var b = document.createElement('button');
        b.type = 'button';
        b.dataset.value = o[0];
        b.textContent = o[1];
        b.addEventListener('click', function () {
          cfg[c.key] = Number(o[0]);
          changed(c);
        });
        input.appendChild(b);
      });
    }

    //goes inside the label so clicking the name works too
    if (inline) {
      var lab = document.createElement('label');
      lab.className = 'ctl__inline';
      lab.appendChild(input);
      lab.appendChild(document.createTextNode(c.name));
      wrap.appendChild(lab);
    } else {
      wrap.appendChild(input);
    }
    nodes[c.key] = { input: input, val: val, wrap: wrap, spec: c };

    if (c.type === 'range' || c.type === 'number') {
      input.addEventListener('input', function () {
        var raw = Number(input.value);
        //skip it if the box is empty or half typed
        if (input.value === '' || !isFinite(raw)) return;
        //sliders get converted, number boxes just stay in range
        cfg[c.key] = c.type === 'range'
          ? fromSlider(c, raw)
          : Math.min(c.max, Math.max(c.min, Math.floor(raw)));
        changed(c);
      });
    } else if (c.type === 'select') {
      input.addEventListener('change', function () { cfg[c.key] = input.value; changed(c); });
    } else if (c.type === 'check') {
      input.addEventListener('change', function () { cfg[c.key] = input.checked; changed(c); });
    } else if (c.type === 'color') {
      input.addEventListener('input', function () { cfg[c.key] = input.value; changed(c); });
    }

    host.appendChild(wrap);
  });

  //runs after any control changes
  function changed(c) {
    sync();
    if (c.keepBody) { gap = paceOf(); dress(); code(); }
    else rebuild();
  }

  //makes the controls match cfg
  function sync() {
    //outer ring has to stay bigger than the inner one
    if (cfg.ringOuter < cfg.ringInner + 0.15) {
      cfg.ringOuter = tidy(Math.min(nodes.ringOuter.spec.max, cfg.ringInner + 0.15));
    }

    SPEC.forEach(function (c) {
      var nd = nodes[c.key], v = cfg[c.key];
      if (c.type === 'seg') {
        Array.prototype.forEach.call(nd.input.children, function (b) {
          b.classList.toggle('is-on', Number(b.dataset.value) === v);
        });
      } else if (c.type === 'check') {
        nd.input.checked = !!v;
      } else if (c.type === 'range') {
        //only sliders show something different from cfg
        nd.input.value = toSlider(c, v);
      } else {
        nd.input.value = v;
      }

      //these don't have a value to show
      if (nd.val) {
        if (c.type === 'select' || c.type === 'seg') nd.val.textContent = '';
        //shows the slider number, not the real value
        else if (c.type === 'number') nd.val.textContent = c.fmt ? c.fmt(v) : String(v);
        else nd.val.textContent = c.fmt ? c.fmt(toSlider(c, v))
                                        : String(toSlider(c, v));
      }

      //hide it if it doesn't do anything right now
      if (c.when) nd.wrap.style.display = cfg[c.when] ? '' : 'none';
    });

    wake(); //spin might have just turned on
  }

  //drawing
  var angle = 0; //how far it's turned in radians
  var last = 0; //time of the last tick, 0 when it's stopped
  var painted = 0; //time of the last redraw
  var gap = 0; //ms between redraws, see paceOf()
  var cost = 0; //ms a redraw takes, see tick()
  var drawPx = 8; //font size it's drawn at
  var shown = ''; //what's on screen right now
  var looping = false; //is tick() running

  //makes a new planet from cfg. slow, so some settings skip it
  function rebuild() {
    var box = stageBox();
    //sized to fit the panel
    body = Cosmos.build(cfg, { rows: rowsFor(box, cfg.size), wide: shapeOf(box) });
    drawPx = fitIn(box);
    gap = paceOf();
    dress();
    paint();
    settle(box);
    code();
    //counts as a frame so it doesn't get drawn twice
    painted = performance.now();
  }

  //size of the panel in px
  function stageBox() {
    return { w: stage.clientWidth, h: stage.clientHeight };
  }

  //width / height of the panel
  function shapeOf(box) {
    return (box.w > 0 && box.h > 0) ? box.w / box.h : 1;
  }

  //how many rows fit at this letter size
  //capped because tiny letters get really slow
  var GLYPH_BUDGET = 180000;

  function rowsFor(box, px) {
    if (!(box.w > 0 && box.h > 0)) return 24; //nothing to measure yet
    var cap = Math.sqrt(GLYPH_BUDGET * Cosmos.aspect() * box.h / box.w);
    return Math.max(6, Math.round(Math.min(box.h / px, cap)));
  }

  //letter size that fills the panel
  function fitIn(box) {
    if (!(box.w > 0 && box.h > 0)) return 8; //nothing to measure yet
    return Math.max(2, Math.min(box.w / (body.cols * Cosmos.aspect()), box.h / body.rows));
  }

  //firefox makes letters a tiny bit wider, so check the real size and shrink it to fit
  function settle(box) {
    if (!(box.w > 0 && box.h > 0)) return; //nothing to fit yet
    for (var k = 0; k < 3; k++) {
      var r = out.getBoundingClientRect();
      if (!(r.width > box.w || r.height > box.h)) return;
      drawPx *= Math.min(box.w / r.width, box.h / r.height);
      out.style.fontSize = drawPx.toFixed(3) + 'px';
    }
  }

  //how often it needs to redraw, no point going faster than one letter at a time
  function paceOf() {
    var spin = Math.abs(cfg.speed); //radians per second
    var glyph = 2 * body.extX / body.cols; //one letter
    var reach = Math.max(body.max, body.rings ? 1.7 : 1);
    var crossings = spin * reach / glyph; //letters crossed per second
    if (!(crossings > 0)) return 250;
    return Math.min(250, Math.max(1000 / 60, 1000 / (2 * crossings)));
  }

  //font size, color and the grid size on top
  function dress() {
    out.style.fontSize = drawPx.toFixed(3) + 'px';
    out.style.color = cfg.color;
    dims.textContent = body.cols + ' x ' + body.rows + ' glyphs';
  }

  //draws it, but only if something changed
  function paint() {
    var art = Cosmos.render(body, angle);
    if (art === shown) return;
    if (out.firstChild) out.firstChild.nodeValue = art;
    else out.textContent = art;
    shown = art;
  }

  //keeps drawing under about a third of the cpu
  var DUTY = 3;

  //spins it. goes by real time so slow frames don't slow the planet down
  function tick(now) {
    if (!cfg.spin) { looping = false; last = 0; return; }
    requestAnimationFrame(tick);
    if (last) angle += (now - last) / 1000 * cfg.speed * cfg.direction;
    last = now;
    //a little early is fine, otherwise it skips frames at 60hz
    if (now - painted < Math.max(gap, cost * DUTY) - 8) return;
    painted = now;

    var t0 = performance.now();
    paint();
    //makes the browser lay it out now so it counts in the time below
    void out.offsetHeight;
    var ms = performance.now() - t0;
    //averaged so one slow frame doesn't matter
    cost = cost ? cost * 0.75 + ms * 0.25 : ms;
  }

  //starts it if it should be spinning and isn't
  function wake() {
    if (looping || !cfg.spin) return;
    looping = true;
    requestAnimationFrame(tick);
  }

  //colors the code panes, a library would be way too much for this

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  //first match wins so strings go before comments
  //groups in here have to be (?:) or the numbering breaks
  var RULES = {
    py: [
      ['str', /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/],
      ['com', /#[^\n]*/],
      ['kw',  /\b(?:and|as|assert|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield)\b/],
      ['fn',  /\b(?:abs|any|enumerate|float|int|KeyboardInterrupt|len|list|max|min|print|range|round|str|sum|tuple|zip)\b/],
      ['num', /\b(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/]
    ],
    js: [
      ['str', /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/],
      ['com', /\/\*[\s\S]*?\*\/|\/\/[^\n]*/],
      ['kw',  /\b(?:break|case|catch|const|continue|default|delete|do|else|false|finally|for|function|if|in|instanceof|let|new|null|of|return|switch|this|throw|true|try|typeof|undefined|var|void|while)\b/],
      ['fn',  /\b(?:Array|JSON|Math|Number|Object|String|console|document|parseFloat|parseInt|performance|requestAnimationFrame|setTimeout|window)\b/],
      ['num', /\b(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/]
    ]
  };

  //made once, every slider move would be slow
  var SCANNER = {};
  Object.keys(RULES).forEach(function (lang) {
    SCANNER[lang] = new RegExp(RULES[lang].map(function (r) {
      return '(' + r[1].source + ')';
    }).join('|'), 'g');
  });

  //src as html with colors
  function highlight(src, lang) {
    var rules = RULES[lang], re = SCANNER[lang];
    var out = '', last = 0, m, i;
    re.lastIndex = 0;
    while ((m = re.exec(src)) !== null) {
      for (i = 1; i <= rules.length; i++) if (m[i] !== undefined) break;
      out += esc(src.slice(last, m.index)) +
             '<span class="t-' + rules[i - 1][0] + '">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    return out + esc(src.slice(last));
  }

  //code panes
  var panes = { py: document.querySelector('#pane-py code'),
                js: document.querySelector('#pane-js code') };
  var current = 'py'; //tab that's open

  //does both so switching tabs is instant
  function code() {
    panes.py.innerHTML = highlight(Emit.python(cfg, body), 'py');
    panes.js.innerHTML = highlight(Emit.javascript(cfg, body), 'js');
  }

  //tabs
  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
    t.addEventListener('click', function () {
      current = t.dataset.pane;
      Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (o) {
        o.classList.toggle('is-on', o === t);
        o.setAttribute('aria-selected', String(o === t));
      });
      document.getElementById('pane-py').classList.toggle('is-on', current === 'py');
      document.getElementById('pane-js').classList.toggle('is-on', current === 'js');
    });
  });

  //saves the button's name so it can go back to it
  function restingLabel(btn) {
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    return btn.dataset.label;
  }

  //shows a word on the button then puts the name back
  function flash(btn, word) {
    var label = restingLabel(btn);
    btn.textContent = word;
    clearTimeout(btn.flashTimer);
    btn.flashTimer = setTimeout(function () { btn.textContent = label; }, 1200);
  }

  //copies text, both copy buttons use this
  //the clipboard api doesn't work when you open the file directly so there's a backup
  function copyToClipboard(text, btn) {
    var done = function () { flash(btn, 'Copied'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /*nothing to do*/ }
      document.body.removeChild(ta);
    }
  }

  var copyBtn = document.getElementById('copy');
  copyBtn.addEventListener('click', function () {
    copyToClipboard(panes[current].textContent, copyBtn);
  });

  //copies the planet exactly how it is on screen
  var artBtn = document.getElementById('copy-art');
  artBtn.addEventListener('click', function () {
    copyToClipboard(out.textContent, artBtn);
  });

  //saves what's on screen as a 4k png

  var SHOT_W = 3840, SHOT_H = 2160; //4k
  var SHOT_PAD = 0.04; //margin

  //finds the empty space around the art so it can be cut off
  function inkBox(lines) {
    var top = -1, bottom = -1, left = Infinity, right = -1, i, a, b;
    for (i = 0; i < lines.length; i++) {
      a = lines[i].search(/\S/);
      if (a < 0) continue; //empty row
      b = lines[i].replace(/\s+$/, '').length - 1;
      if (top < 0) top = i;
      bottom = i;
      if (a < left) left = a;
      if (b > right) right = b;
    }
    return top < 0 ? null : [top, bottom, left, right];
  }

  //draws it on a 4k canvas, null if there's nothing there
  function shotCanvas(text, color) {
    var all = text.split('\n');
    var box = inkBox(all);
    if (!box) return null; //nothing to save
    var lines = all.slice(box[0], box[1] + 1).map(function (l) {
      return l.slice(box[2], box[3] + 1);
    });
    var rows = lines.length, cols = box[3] - box[2] + 1, i;

    var cv = document.createElement('canvas');
    cv.width = SHOT_W;
    cv.height = SHOT_H;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, SHOT_W, SHOT_H);

    //measure once then scale it
    var REF = 100;
    ctx.font = REF + 'px ' + FONT;
    var perPx = (ctx.measureText('M').width || REF * Cosmos.aspect()) / REF;
    var size = Math.min(SHOT_W * (1 - SHOT_PAD) / (cols * perPx),
                        SHOT_H * (1 - SHOT_PAD) / rows);

    ctx.font = size + 'px ' + FONT;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    //line height 1, same as the page
    var x = (SHOT_W - cols * perPx * size) / 2;
    var y = (SHOT_H - rows * size) / 2;
    for (i = 0; i < rows; i++) ctx.fillText(lines[i], x, y + (i + 0.5) * size);
    return cv;
  }

  var shotBtn = document.getElementById('screenshot');
  shotBtn.addEventListener('click', function () {
    //read it now so you get the frame you clicked on
    var text = out.textContent, color = cfg.color;
    var file = 'cosmos-' + cfg.texture + '-' + Math.round(cfg.seed) + '.png';

    var save = function () {
      var cv = shotCanvas(text, color);
      if (!cv) return;
      cv.toBlob(function (blob) {
        if (!blob) return;
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = file;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        //wait a bit, some browsers cancel the download if this is too fast
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        flash(shotBtn, 'Saved');
      }, 'image/png');
    };

    //wait for the font or it saves with the wrong one
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(save, save);
    else save();
  });

  //random planet. these ranges always look good
  document.getElementById('randomize').addEventListener('click', function () {
    var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
    var r = function (lo, hi) { return lo + Math.random() * (hi - lo); };
    cfg.texture = pick(Object.keys(Cosmos.TEXTURES));
    cfg.seed = Math.floor(Math.random() * 1e9);
    slide('craters', r(4, 34));
    slide('lumpiness', cfg.texture === 'rock' ? r(0.5, 1.2) : (Math.random() < 0.25 ? r(0.1, 0.5) : 0));
    slide('tilt', r(-0.9, 0.9));
    slide('roll', r(-1.2, 1.2));
    slide('speed', r(0.03, 0.28));
    cfg.direction = Math.random() < 0.5 ? 1 : -1;
    slide('brightness', r(0.75, 1.35));
    slide('ambient', r(0.05, 0.3));
    cfg.color = hsl(Math.random() * 360, 55 + Math.random() * 35, 60 + Math.random() * 22);
    cfg.rings = Math.random() < 0.35;
    if (cfg.rings) {
      slide('ringInner', r(1.15, 1.5));
      slide('ringOuter', cfg.ringInner + r(0.5, 1.4));
      if (Math.abs(cfg.tilt) < 0.2) slide('tilt', 0.2 + Math.random() * 0.4); //or the rings are just a line
    }
    sync(); rebuild();
  });

  //picks the closest spot the slider can really be at
  function slide(key, v) {
    var c = nodes[key].spec;
    cfg[key] = fromSlider(c, toSlider(c, v));
  }

  //hsl to hex, random rgb looks like mud half the time
  function hsl(h, s, l) {
    h /= 360; s /= 100; l /= 100;
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    var f = function (t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    var hex = function (v) {
      var n = Math.round(v * 255).toString(16);
      return n.length < 2 ? '0' + n : n;
    };
    return '#' + hex(f(h + 1 / 3)) + hex(f(h)) + hex(f(h - 1 / 3));
  }

  //back to the first planet
  document.getElementById('reset').addEventListener('click', function () {
    cfg = Cosmos.defaults();
    sync(); rebuild();
  });

  //for messing with it in the console
  //__cosmos.set({ texture: 'lava', lumpiness: 0.8 })
  //__cosmos.frame(1.2) is one frame as text
  //__cosmos.body() is what build() made
  window.__cosmos = {
    get cfg() { return cfg; },
    set: function (patch) {
      Object.keys(patch).forEach(function (k) { cfg[k] = patch[k]; });
      sync(); rebuild();
      return Cosmos.render(body, 0);
    },
    frame: function (a) { return Cosmos.render(body, a || 0); },
    body: function () { return body; },
    emit: Emit,
    highlight: highlight //__cosmos.highlight(src, 'py' | 'js')
  };

  //cosmos.py closes when you close the tab, this is how it knows
  //asks once and gives up if nothing answers, like on a website
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    var ping = function () {
      return fetch('/__alive', { method: 'POST' })
        .then(function (r) { return r.ok; })
        .catch(function () { return false; });
    };
    try {
      ping().then(function (listening) {
        if (!listening) return;
        setInterval(ping, 2000);
        //beacons still send after the page is gone
        window.addEventListener('pagehide', function () {
          if (navigator.sendBeacon) navigator.sendBeacon('/__bye');
        });
      });
    } catch (e) { /*cosmos.py just times out*/ }
  }

  //new grid when the window changes, waits until you stop dragging
  var refit;
  window.addEventListener('resize', function () {
    clearTimeout(refit);
    refit = setTimeout(rebuild, 100);
  });

  //start
  sync(); //starts it spinning too
  rebuild();

  //the font can load late, measure again when it does
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      var a = measureAspect();
      if (a > 0 && Math.abs(a - Cosmos.aspect()) > 0.001) {
        Cosmos.setAspect(a);
        rebuild();
      }
    });
  }
})();
