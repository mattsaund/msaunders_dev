//red rain behind the page
(function () {
  'use strict';

  var canvas = document.getElementById('rain');
  var ctx = canvas && canvas.getContext && canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  //katakana like in the movie, and numbers
  var GLYPHS = 'ｦｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789';
  //kept dim so you can still read the page
  var HEAD = '#b35a5a';
  var TRAIL = '#6e1717';
  //how fast the trails fade
  var FADE = 'rgba(0, 0, 0, 0.06)';
  var PER_COLUMN = 2;
  var STEP = 50; //ms per frame
  //wipes old letters, they never fade all the way and leave a gray haze
  var CLEAR_AFTER = 50;

  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cell, cols, rows, drops, w, h, sized = '', last = 0;
  //when each letter was drawn
  var drawn, now = 0;

  function glyph() { return GLYPHS.charAt(Math.random() * GLYPHS.length | 0); }

  //starts above the top, or anywhere when the page first loads
  function drop(col, anywhere) {
    return {
      col: col,
      y: anywhere ? Math.random() * rows : -Math.random() * rows * 0.25,
      v: 0.3 + Math.random() * 0.6, //speed
      row: -1,
      ch: ''
    };
  }

  function setup() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    //uses the biggest the window gets so phone toolbars don't mess with it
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
      //the letter it just left turns red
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

  //one still frame for reduced motion
  function settle() {
    for (var i = 0; i < 40; i++) frame();
  }

  function begin() {
    setup();
    if (still) settle();
    else requestAnimationFrame(tick);
  }

  //only starts over if the size really changed
  var wait = 0;
  window.addEventListener('resize', function () {
    clearTimeout(wait);
    wait = setTimeout(function () {
      if (canvas.clientWidth + 'x' + canvas.clientHeight === sized) return;
      setup();
      if (still) settle();
    }, 150);
  });

  //wait for the font
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(begin);
  else begin();
})();
