/* SmaLLM page : the red rain behind it.

   Columns of glyphs falling down a canvas fixed behind the page, the way the
   code falls in The Matrix, in the page's red. Decorative: the canvas is
   hidden from screen readers and lets every click through (see .rain in
   css/smallm.css).

   Each frame darkens the whole canvas a little, then draws each falling
   head one cell lower and the cell it left in red. So a column leaves a
   trail that fades on its own, and nothing is drawn but the heads: two to a
   column, a few hundred glyphs a frame, 20 frames a second, and none at all
   behind a hidden tab, where requestAnimationFrame stops calling. Asked for
   less motion, it draws one frame of rain and leaves it there.

   Dense and dim: small cells, two heads to a column, long trails, and reds
   well under the page's own, so the rain is a texture behind the words
   rather than something to read. */
(function () {
  'use strict';

  var canvas = document.getElementById('rain');
  var ctx = canvas && canvas.getContext && canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  /* Half-width katakana and digits, as the film's code is. Paper Mono has the
     digits; the katakana come from whatever face the system has for them. */
  var GLYPHS = 'ｦｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789';
  /* The head a muted rose, the trail a dark red, both well under the page's
     grays and reds, and the trail fades from there. */
  var HEAD = '#b35a5a';
  var TRAIL = '#6e1717';
  /* How much of what is there each frame takes away: a glyph is at a tenth of
     its red in about 37 frames, nearly two seconds, so the trails run long. */
  var FADE = 'rgba(0, 0, 0, 0.06)';
  var PER_COLUMN = 2;
  var STEP = 50;   /* milliseconds a frame */
  /* A trail glyph is wiped this many frames after it is drawn, when the fade
     has taken it to a twentieth of its red. The fade alone does not finish
     the job everywhere: a graphics card rounds each step, the last few
     levels above black round back up and stay, and over a minute or two
     they would leave a faint gray haze of old glyphs. */
  var CLEAR_AFTER = 50;

  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cell, cols, rows, drops, w, h, sized = '', last = 0;
  /* For each cell, the frame its trail glyph was drawn in, or 0. */
  var drawn, now = 0;

  function glyph() { return GLYPHS.charAt(Math.random() * GLYPHS.length | 0); }

  /* A head starts a little above the top, so a column is soon falling again;
     at the start of the page, anywhere down it, so the rain is already
     falling. */
  function drop(col, anywhere) {
    return {
      col: col,
      y: anywhere ? Math.random() * rows : -Math.random() * rows * 0.25,
      v: 0.3 + Math.random() * 0.6,          /* cells a frame */
      row: -1,
      ch: ''
    };
  }

  function setup() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    /* The canvas's own size, which follows the largest the window gets
       rather than the window, so a phone's toolbars do not change it. */
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    sized = w + 'x' + h;
    cell = w < 560 ? 12 : 14;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.font = (cell - 2) + 'px "Paper Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    cols = Math.ceil(w / cell);
    rows = Math.ceil(h / cell);
    drops = [];
    for (var i = 0; i < cols * PER_COLUMN; i++) drops.push(drop(i % cols, true));
    drawn = new Uint32Array(cols * rows);
    now = 0;
  }

  function frame() {
    now++;
    ctx.fillStyle = FADE;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#000000';
    for (var c = 0; c < drawn.length; c++) {
      if (drawn[c] && now - drawn[c] >= CLEAR_AFTER) {
        drawn[c] = 0;
        ctx.fillRect(Math.floor(c / rows) * cell, (c % rows) * cell, cell, cell);
      }
    }
    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      d.y += d.v;
      var row = Math.floor(d.y);
      if (row === d.row) continue;
      var x = d.col * cell + cell / 2;
      /* The cell the head left keeps its glyph, in the trail's red. Cleared
         first, or the head's lighter edges would show around it. */
      if (d.row >= 0) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(d.col * cell, d.row * cell, cell, cell);
        ctx.fillStyle = TRAIL;
        ctx.fillText(d.ch, x, d.row * cell + cell / 2);
        drawn[d.col * rows + d.row] = now;
      }
      if (row >= rows) {
        drops[i] = drop(d.col, false);
        continue;
      }
      if (row >= 0) {
        d.ch = glyph();
        ctx.fillStyle = HEAD;
        ctx.fillText(d.ch, x, row * cell + cell / 2);
        /* The head's cell is the head's until it moves on and clears it. */
        drawn[d.col * rows + row] = 0;
      }
      d.row = row;
    }
  }

  function tick(t) {
    if (t - last >= STEP) {
      last = t;
      frame();
    }
    requestAnimationFrame(tick);
  }

  /* One frame, standing still: the rain run for a couple of seconds at once,
     so the trails are there. */
  function settle() {
    for (var i = 0; i < 40; i++) frame();
  }

  function begin() {
    setup();
    if (still) settle();
    else requestAnimationFrame(tick);
  }

  /* Started over only when the canvas's size has really changed: a phone
     fires resize as its toolbars move, and the canvas does not move with
     them. */
  var wait = 0;
  window.addEventListener('resize', function () {
    clearTimeout(wait);
    wait = setTimeout(function () {
      if (canvas.clientWidth + 'x' + canvas.clientHeight === sized) return;
      setup();
      if (still) settle();
    }, 150);
  });

  /* The digits are drawn in the page's face, so it is waited for. */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(begin);
  else begin();
})();
