//flame next to the title
//heat starts at the bottom, goes up and cools off, then gets turned into letters
(function () {
  'use strict';

  var el = document.getElementById('flame');
  if (!el) return;

  //shape of the flame. # is flame and o is the yellow middle, change it and the flame changes
  //draw it wide, letters are taller than they are wide
  var MASK = [
    '         ###',
    '          ##',
    '          ###',
    '          #####',
    '         #######',
    '         ######',
    '        ##########',
    '       ####o######',
    '      #####oo######',
    '     ######oooo#####',
    '    ######oooo#######',
    '   ######ooooo#######',
    ' #######ooooo########',
    ' ######ooooooo#######',
    '#######oooooooo#####',
    ' #####oooooooooo####',
    ' ######ooooooooo####',
    '   ####ooooooooo###',
    '    ####oooooo###',
    '     ####ooooo###'
  ];

  //dim to bright, same letters as the planets
  var RAMP = ' .:-=+*#%@';

  //heat that makes it to the next row. higher fills it in solid, lower never gets to the top
  var COOL = 0.95;

  //flicker, and how far it leans
  var JITTER = 0.08;
  var SWAY = 0.22;

  //how far up the fuel goes
  var FUELED = 0.5;

  //makes the top brighter, without it it's just dots
  var WISP = 2;

  //puts out the edges so they flicker, lower does it more
  var DRAFT = 0.4;

  //anything under this isn't drawn
  var FLOOR = 0.08;

  //ms per frame. any faster and it just looks blurry
  var FRAME = 55;

  var H = MASK.length, W = 0, i;
  for (i = 0; i < H; i++) W = Math.max(W, MASK[i].length);

  //0 is outside the flame
  var FLAME = 1, CORE = 2;
  var kind = new Uint8Array(W * H);
  for (var y = 0; y < H; y++) {
    for (var x = 0; x < MASK[y].length; x++) {
      var c = MASK[y].charAt(x);
      if (c !== ' ') kind[y * W + x] = c === 'o' ? CORE : FLAME;
    }
  }

  //fuel goes all along the bottom edge, just the feet isn't enough
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var base = still ? 0 : Math.round(H * (1 - FUELED)); //top row with fuel
  var fuel = new Uint8Array(W * H);
  for (y = base; y < H; y++) {
    for (var fx = 0; fx < W; fx++) {
      var f = y * W + fx;
      if (kind[f] && (y === H - 1 || kind[f + W] !== kind[f])) fuel[f] = 1;
    }
  }

  //edges that can flicker
  var side = new Uint8Array(W * H);
  if (!still) {
    for (y = 0; y < H - 1; y++) {
      for (x = 0; x < W; x++) {
        var s = y * W + x;
        if (kind[s] && (x === 0 || !kind[s - 1] || x === W - 1 || !kind[s + 1] ||
                        y === 0 || !kind[s - W] || !kind[s + W])) side[s] = 1;
      }
    }
  }

  //WISP for each row
  var gain = new Float32Array(H);
  for (y = 0; y < H; y++) {
    gain[y] = y < base ? 1 + (WISP - 1) * Math.pow((base - y) / base, 1.5) : 1;
  }

  //one text node per run, frames only change the text
  var runs = [];
  el.textContent = '';
  for (y = 0; y < H; y++) {
    for (x = 0; x < W;) {
      var from = y * W + x, inCore = kind[from] === CORE;
      while (x < W && (kind[y * W + x] === CORE) === inCore) x++;
      var node = document.createTextNode('');
      if (inCore) {
        var span = document.createElement('span');
        span.className = 'flame__core';
        el.appendChild(span).appendChild(node);
      } else {
        el.appendChild(node);
      }
      runs.push({ node: node, from: from, to: y * W + x });
    }
    if (y < H - 1) el.appendChild(document.createTextNode('\n'));
  }

  var heat = new Float32Array(W * H);
  var glyph = new Array(W * H);
  var lastIdx = RAMP.length - 1;
  var clock = 0;

  //how much heat an edge gets to keep, 0 to 1
  function draft(x, y) {
    var n = (Math.sin(0.9 * x + 1.1 * y + clock * 5) +
             Math.sin(-0.8 * x + 0.9 * y + clock * 3.7 + 2.1)) / 2;
    var keep = (DRAFT - n) / 0.6;
    return keep < 0 ? 0 : keep > 1 ? 1 : keep;
  }

  //lights the bottom every frame, the sine keeps it from strobing
  function seed() {
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var f = y * W + x;
        if (!fuel[f]) continue;
        var depth = 0.6 + 0.4 * (y / (H - 1));
        heat[f] = depth * (0.9 + 0.1 * Math.sin(clock * 2.1 + x * 0.7))
                + 0.08 * Math.random();
        if (side[f]) heat[f] *= draft(x, y);
      }
    }
  }

  //heat goes from the core to the flame but not back
  function feeds(from, to) {
    return from === to || (from === CORE && to === FLAME);
  }

  //top to bottom so the row below is still from the last frame
  //mixes the three cells below, picking a random one is too noisy
  function step() {
    clock += 0.08;
    var wind = SWAY * Math.sin(clock * 0.9);
    var wl = 0.25 - wind * 0.5, wc = 0.5, wr = 0.25 + wind * 0.5;

    for (var y = 0; y < H - 1; y++) {
      var below = (y + 1) * W;
      for (var x = 0; x < W; x++) {
        var t = y * W + x, k = kind[t];
        if (!k) { heat[t] = 0; continue; }
        if (fuel[t]) continue; //seed() does these
        var v = 0;
        if (x > 0 && feeds(kind[below + x - 1], k)) v += wl * heat[below + x - 1];
        if (feeds(kind[below + x], k)) v += wc * heat[below + x];
        if (x + 1 < W && feeds(kind[below + x + 1], k)) v += wr * heat[below + x + 1];
        v *= COOL * (1 - JITTER + 2 * JITTER * Math.random());
        if (side[t]) v *= draft(x, y);
        heat[t] = v > 0 ? v : 0;
      }
    }
    seed();
  }

  function draw() {
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var t = y * W + x, v = heat[t];
        //min keeps it from going past the last letter, that shifts the whole row
        glyph[t] = (kind[t] && v > FLOOR) ? RAMP.charAt(Math.min(lastIdx, Math.round(v * gain[y] * lastIdx))) : ' ';
      }
    }
    for (var r = 0; r < runs.length; r++) {
      runs[r].node.data = glyph.slice(runs[r].from, runs[r].to).join('');
    }
  }

  //runs it for a bit first so it doesn't start empty
  seed();
  for (i = 0; i < H * 2; i++) step();

  if (still) {
    draw();
    return;
  }

  var raf = 0, prev = 0;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (now - prev < FRAME) return;
    prev = now;
    step();
    draw();
  }

  function start() { if (!raf) { prev = 0; raf = requestAnimationFrame(tick); } }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  //stops when the tab is hidden
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else start();
  });

  draw();
  start();
})();
