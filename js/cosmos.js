//draws the ascii planets and stars behind the page
//BODIES has the settings for the planets, EARTH is the one at the bottom
(function () {
  'use strict';

  //letters from dim to bright
  var RAMP = " .:-=+*#%@";
  var CHAR_ASPECT = 0.625; //letter width / line height, gets measured later
  var SCALE = 1.15; //makes every planet bigger or smaller
  //smallest letter in real pixels, under this it's just haze
  var MIN_DEVICE_CELL = 3;
  function minCell() {
    return Math.max(1, Math.ceil(MIN_DEVICE_CELL / (window.devicePixelRatio || 1)));
  }
  //smallest letter unless it really has to
  var EASY_CELL = 3;
  //smallest and biggest letter size
  var BASE_MIN = 6, BASE_MAX = 13;
  //how far a planet can hang off the edge on phones
  var PHONE_SLACK = 0.15;

  //same query as the phone part of site.css
  var PHONE = window.matchMedia
    ? window.matchMedia('(max-width: 860px), (pointer: coarse) and (max-width: 900px)')
    : null;
  var BODY_GAIN = 1.13; //planet brightness
  var L = unit(-0.60, 0.40, 0.69); //where the light comes from

  //math stuff
  function unit(x, y, z) { var m = Math.sqrt(x * x + y * y + z * z); return [x / m, y / m, z / m]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function wrapPi(x) {
    while (x > Math.PI) x -= 2 * Math.PI;
    while (x < -Math.PI) x += 2 * Math.PI;
    return x;
  }

  //random but the same every time so craters don't move
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  //random spots on the surface
  function features(seed, n, rMin, rSpan) {
    var r = rng(seed), out = [], i;
    for (i = 0; i < n; i++) {
      var y = r() * 2 - 1, ph = r() * Math.PI * 2, s = Math.sqrt(1 - y * y);
      var rad = rMin + r() * rSpan;
      out.push({
        x: s * Math.cos(ph), y: y, z: s * Math.sin(ph),
        c: Math.cos(rad), rim: Math.cos(rad * 0.70)
      });
    }
    return out;
  }

  //lines that go all the way around, for the cracks in the ice
  function greatCircles(seed, n, wMin, wSpan) {
    var r = rng(seed), out = [], i;
    for (i = 0; i < n; i++) {
      var y = r() * 2 - 1, ph = r() * Math.PI * 2, s = Math.sqrt(1 - y * y);
      out.push({ x: s * Math.cos(ph), y: y, z: s * Math.sin(ph),
                 w: wMin + r() * wSpan });
    }
    return out;
  }

  //textures. takes a spot on the surface and returns how bright it is

  //ice moon
  //any thinner and the cracks look like noise
  var ICE_CRACKS = greatCircles(20260823, 8, 0.046, 0.042);
  var ICE_CHAOS  = features(51509, 8, 0.19, 0.24);
  var ICE_SPOTS  = features(99013, 12, 0.05, 0.07);

  function texIce(bx, by, bz, la, lo) {
    var a = 1.00, i, c, d;
    //darker patches
    for (i = 0; i < ICE_CHAOS.length; i++) {
      c = ICE_CHAOS[i];
      d = bx * c.x + by * c.y + bz * c.z;
      if (d > c.c) a -= 0.16 * (d - c.c) / (1 - c.c);
    }
    //cracks, dark with a bright edge on both sides
    for (i = 0; i < ICE_CRACKS.length; i++) {
      c = ICE_CRACKS[i];
      d = Math.abs(bx * c.x + by * c.y + bz * c.z);
      if (d < c.w) a -= 0.60 * (1 - 0.45 * d / c.w);
      else if (d < c.w * 1.8) a += 0.14 * (1 - (d - c.w) / (c.w * 0.8));
    }
    //small bright craters
    for (i = 0; i < ICE_SPOTS.length; i++) {
      c = ICE_SPOTS[i];
      d = bx * c.x + by * c.y + bz * c.z;
      if (d > c.c) a += 0.26 * (d - c.c) / (1 - c.c);
    }
    a += 0.03 * Math.sin(lo * 8.0 + la * 5.0); //grain
    return clamp(a, 0.10, 1.22);
  }

  function texSaturn(bx, by, bz, la, lo) {
    return 0.84 + 0.15 * Math.sin(la * 9.5)
                + 0.07 * Math.sin(la * 4.2 + 1.1)
                + 0.08 * Math.sin(lo * 3.0 + la * 7.0);
  }

  function texJupiter(bx, by, bz, la, lo) {
    var a = 0.80 + 0.17 * Math.sin(la * 12.5)
                 + 0.10 * Math.sin(la * 5.5 + 0.8)
                 + 0.14 * Math.sin(lo * 4.0 + la * 14.0) //swirls
                 + 0.07 * Math.sin(lo * 7.0 - la * 9.0); //turbulence
    var dl = wrapPi(lo - 0.7) * 0.62, dla = (la + 0.33) * 1.9; //great red spot
    var d = Math.sqrt(dl * dl + dla * dla);
    if (d < 0.42) a *= 0.50 + 0.36 * (d / 0.42);
    return clamp(a, 0.12, 1.15);
  }

  function texNeptune(bx, by, bz, la, lo) {
    var a = 0.76 + 0.09 * Math.sin(la * 6.5)
                 + 0.12 * Math.sin(lo * 2.5 + la * 4.0)
                 + 0.07 * Math.sin(lo * 4.5 - la * 3.0);
    var dl = wrapPi(lo + 1.1) * 0.70, dla = (la - 0.30) * 2.1; //great dark spot
    var d = Math.sqrt(dl * dl + dla * dla);
    if (d < 0.40) a *= 0.48 + 0.38 * (d / 0.40);
    return clamp(a, 0.12, 1.15);
  }

  function place(latDeg, lonDeg, radDeg) {
    var la = latDeg * Math.PI / 180, lo = lonDeg * Math.PI / 180, c = Math.cos(la);
    return { x: c * Math.cos(lo), y: Math.sin(la), z: c * Math.sin(lo),
             c: Math.cos(radDeg * Math.PI / 180) };
  }

  //keeps everything near the pole since that's the part you can see
  function polarField(seed, n, minDeg, spanDeg, radMin, radSpan) {
    var r = rng(seed), out = [];
    for (var i = 0; i < n; i++) {
      var lat = 90 - (minDeg + r() * r() * spanDeg);
      var lon = r() * 360;
      var rad = radMin + r() * r() * radSpan;
      var f = place(lat, lon, rad);
      f.rim = Math.cos(rad * 0.70 * Math.PI / 180);
      f.deep = 0.30 + r() * 0.55;
      out.push(f);
    }
    return out;
  }

  var CRATERS = polarField(48271, 44, 0, 32, 2.5, 13.0);
  var BASINS  = polarField(90210, 5, 3, 26, 10.0, 16.0);

  function texMoonscape(bx, by, bz, la, lo) {
    var a = 0.54, i, c, d;
    //dark areas first so the craters go on top
    for (i = 0; i < BASINS.length; i++) {
      c = BASINS[i]; d = bx * c.x + by * c.y + bz * c.z;
      if (d > c.c) a -= 0.22 * (d - c.c) / (1 - c.c);
    }
    for (i = 0; i < CRATERS.length; i++) {
      c = CRATERS[i]; d = bx * c.x + by * c.y + bz * c.z;
      if (d > c.c) a += (d < c.rim) ? 0.48 : -0.46 * c.deep;
    }
    //keep la low here or it turns into stripes
    a += 0.05 * Math.sin(lo * 5.0 + la * 6.0);
    a += 0.03 * Math.sin(lo * 11.0 - la * 3.0);
    return clamp(a, 0.10, 1.20);
  }

  //asteroid. lumps turn with it so the outline changes
  function lobeField(seed, n, aMin, aSpan, negChance) {
    var r = rng(seed), out = [], i, y, ph, c;
    for (i = 0; i < n; i++) {
      y = r() * 2 - 1;
      ph = r() * Math.PI * 2;
      c = Math.sqrt(Math.max(0, 1 - y * y));
      out.push({
        x: c * Math.cos(ph), y: y, z: c * Math.sin(ph),
        a: (aMin + r() * aSpan) * (r() < negChance ? -1 : 1)
      });
    }
    return out;
  }

  var ROCK   = lobeField(0x51F0AA, 5, 0.105, 0.075, 0.50); //overall shape
  var FACETS = lobeField(0xA33C17, 14, 0.034, 0.042, 0.45); //flat spots
  var KNOBS  = lobeField(0xB0C1D2, 24, 0.018, 0.036, 0.45); //bumps and craters

  function rockRadius(bx, by, bz) {
    //longer one way so it doesn't look like a ball
    var r = 0.78 + 0.24 * (bx * bx - 0.34);
    var i, L, d, d2, d3;
    for (i = 0; i < ROCK.length; i++) {
      L = ROCK[i]; d = bx * L.x + by * L.y + bz * L.z;
      r += L.a * d * d * d;
    }
    for (i = 0; i < FACETS.length; i++) {
      L = FACETS[i]; d = bx * L.x + by * L.y + bz * L.z;
      if (d > 0) { d2 = d * d; r += L.a * d2 * d2 * d; } //d^5
    }
    //multiplying is way faster than Math.pow
    for (i = 0; i < KNOBS.length; i++) {
      L = KNOBS[i]; d = bx * L.x + by * L.y + bz * L.z;
      if (d > 0) { d3 = d * d * d; r += L.a * d3 * d3 * d3; } //d^9
    }
    return r;
  }

  //biggest radius it can have
  var ROCK_MAX = (function () {
    var m = 0, i, y, ph, c, r;
    for (i = 0; i < 2400; i++) {
      y = (i / 2399) * 2 - 1;
      ph = i * 2.39996; //golden angle, spreads them out
      c = Math.sqrt(Math.max(0, 1 - y * y));
      r = rockRadius(c * Math.cos(ph), y, c * Math.sin(ph));
      if (r > m) m = r;
    }
    return m * 1.05;
  })();

  //saves the asteroid shape in a table so it isn't worked out every frame
  var CUBE = 48;
  var ROCK_TABLE = null;

  function rockTable() {
    var n = CUBE + 1, t = new Float64Array(6 * n * n);
    for (var f = 0; f < 6; f++) {
      var s = (f & 1) ? -1 : 1;
      for (var j = 0; j < n; j++) {
        for (var i = 0; i < n; i++) {
          var u = 2 * i / CUBE - 1, v = 2 * j / CUBE - 1, x, y, z;
          if (f < 2) { x = s; y = u; z = v; }
          else if (f < 4) { x = u; y = s; z = v; }
          else { x = u; y = v; z = s; }
          var m = Math.sqrt(x * x + y * y + z * z);
          t[(f * n + j) * n + i] = rockRadius(x / m, y / m, z / m);
        }
      }
    }
    return t;
  }

  function rockRadiusAt(bx, by, bz) {
    var ax = Math.abs(bx), ay = Math.abs(by), az = Math.abs(bz), f, u, v, m;
    if (ax >= ay && ax >= az) { m = ax; f = bx > 0 ? 0 : 1; u = by; v = bz; }
    else if (ay >= az) { m = ay; f = by > 0 ? 2 : 3; u = bx; v = bz; }
    else { m = az; f = bz > 0 ? 4 : 5; u = bx; v = by; }
    var gu = (u / m + 1) * 0.5 * CUBE, gv = (v / m + 1) * 0.5 * CUBE;
    var i0 = gu < CUBE ? gu | 0 : CUBE - 1, j0 = gv < CUBE ? gv | 0 : CUBE - 1;
    var fu = gu - i0, fv = gv - j0, n = CUBE + 1, o = (f * n + j0) * n + i0;
    var lo = ROCK_TABLE[o] + (ROCK_TABLE[o + 1] - ROCK_TABLE[o]) * fu;
    var hi = ROCK_TABLE[o + n] + (ROCK_TABLE[o + n + 1] - ROCK_TABLE[o + n]) * fu;
    return lo + (hi - lo) * fv;
  }

  var ROCK_CRATERS = features(770231, 22, 0.11, 0.20);

  function texRock(bx, by, bz, la, lo) {
    var a = 0.60, i, c, d;
    for (i = 0; i < ROCK_CRATERS.length; i++) {
      c = ROCK_CRATERS[i];
      d = bx * c.x + by * c.y + bz * c.z;
      if (d > c.c) a += (d < c.rim) ? 0.26 : -0.28;
    }
    a += 0.09 * Math.sin(lo * 7.0 + la * 5.0);
    a += 0.05 * Math.sin(lo * 15.0 - la * 11.0);
    return clamp(a, 0.12, 1.15);
  }

  function texUranus(bx, by, bz, la, lo) {
    return 0.86 + 0.05 * Math.sin(la * 5.0) + 0.025 * Math.sin(lo * 3.0);
  }

  //the planets
  //ext is the frame size, rows is the detail, sz is how big it is on screen
  var BODIES = [
    { name: 'saturn', tex: texSaturn, rows: 100, extX: 2.45, extY: 1.20, sz: 0.19,
      tilt: 0.46, roll: -0.16, rate: 0.105, amb: 0.17, phase: 0.4,
      rings: { inner: 1.28, outer: 2.30, gaps: [[1.68, 1.78], [2.04, 2.09]] },
      side: 'right' },

    //more rows needs a smaller sz or it just gets bigger
    { name: 'ice', tex: texIce, rows: 100, extX: 1.14, extY: 1.14, sz: 0.2106,
      tilt: 0.28, roll: 0.10, rate: -0.062, amb: 0.16, phase: 1.9,
      side: 'left' },

    { name: 'asteroid', tex: texRock, rock: true, rows: 100, extX: 1.20, extY: 1.20, sz: 0.336,
      tilt: 0.55, roll: 0.35, rate: 0.085, amb: 0.15, phase: 1.1,
      side: 'right' },

    //made in the cosmos.js tool, these are the numbers it gave me
    //solid means no holes in the dark side, whole keeps the ring on screen
    //it spins fast so per makes it redraw half as much
    { name: 'ringed', tex: texJupiter, rows: 150, extX: 1.10, extY: 2.586, sz: 0.268,
      tilt: -0.364, roll: -1.6, rate: 0.27, amb: 0.216, gain: 1.3305, phase: 0,
      rings: { inner: 2.4, outer: 2.55, gaps: [] },
      solid: true, whole: true, per: 60,
      side: 'left' },

    //uranus is on its side
    { name: 'uranus', tex: texUranus, rows: 100, extX: 1.10, extY: 2.10, sz: 0.247,
      tilt: 0.52, roll: 1.5708, rate: -0.085, amb: 0.20, phase: 3.4,
      rings: { inner: 1.44, outer: 2.02, gaps: [[1.63, 1.69]] },
      side: 'right' },

    { name: 'neptune', tex: texNeptune, rows: 100, extX: 1.14, extY: 1.14, sz: 0.18,
      tilt: -0.30, roll: 0.22, rate: 0.095, amb: 0.18, phase: 5.1,
      side: 'left' },

    { name: 'jupiter', tex: texJupiter, rows: 100, extX: 1.12, extY: 1.12, sz: 0.231,
      tilt: 0.10, roll: 0.06, rate: 0.140, amb: 0.19, phase: 2.7,
      side: 'right' }
  ];


  //planet at the bottom of the page
  //span is how wide it is, reveal is how much of it shows
  var EARTH = {
    name: 'gasgiant', tex: texJupiter, pin: true,
    span: 2.2, reveal: 200, sz: 1.00,
    tilt: 0.6, roll: 0, rate: 0.030, amb: 0.20, gain: 1.15, phase: 0.6
  };

  //drawing. see() does everything that stays the same, frame() does the spin

  //which way it points
  function axesOf(p) {
    var ct = Math.cos(p.tilt), st = Math.sin(p.tilt);
    var nx = -Math.sin(p.roll) * ct, ny = Math.cos(p.roll) * ct, nz = st;
    var hx = 0, hy = 0, hz = 1;
    if (Math.abs(nz) > 0.9) { hx = 1; hz = 0; }
    var ux = hy * nz - hz * ny, uy = hz * nx - hx * nz, uz = hx * ny - hy * nx;
    var um = Math.sqrt(ux * ux + uy * uy + uz * uz);
    ux /= um; uy /= um; uz /= um;
    var vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    return { nx: nx, ny: ny, nz: nz, ux: ux, uy: uy, uz: uz, vx: vx, vy: vy, vz: vz };
  }

  var RAMP_CODES = RAMP.split('').map(function (ch) { return ch.charCodeAt(0); });
  var TWO_PI = 2 * Math.PI;
  var ascii = new TextDecoder();

  //everything that doesn't change when it spins
  function see(p) {
    if (p.rock && !ROCK_TABLE) ROCK_TABLE = rockTable();
    var W = p.cols, H = p.rows, N = W * H, extX = p.extX, extY = p.extY, yc = p.yc || 0;
    var a = axesOf(p), lx = L[0], ly = L[1], lz = L[2];
    var gain = p.gain || BODY_GAIN;
    var rings = p.rings, gaps = rings ? rings.gaps : null;
    var ringsShown = !!rings && Math.abs(a.nz) > 0.05;
    //surface
    var s = { at: [], b0: [], b1: [], by: [], la: [], lo: [], shade: [], limb: [], sx: [], sy: [], hi: [] };
    //rings
    var r = { at: [], cov: [], phi: [], pw: [], lum: [], front: [] };

    for (var j = 0; j < H; j++) {
      //moves up to the part that shows
      var sy = (1 - 2 * (j + 0.5) / H) * extY + yc;
      for (var i = 0; i < W; i++) {
        var sx = (2 * (i + 0.5) / W - 1) * extX;
        var d2 = sx * sx + sy * sy, k = j * W + i, zs = -1e9;

        if (p.rock) {
          var hi = ROCK_MAX * ROCK_MAX - d2;
          if (hi > 0) { s.at.push(k); s.sx.push(sx); s.sy.push(sy); s.hi.push(Math.sqrt(hi)); }
        } else if (d2 <= 1) {
          zs = Math.sqrt(1 - d2);
          var Lp = Math.sqrt(sx * sx + sy * sy + zs * zs) || 1;
          var ax = sx / Lp, ay = sy / Lp, az = zs / Lp;
          var nzv = zs / Lp;
          var lum = (sx / Lp) * lx + (sy / Lp) * ly + nzv * lz;
          if (lum < 0) lum = 0;
          var by = clamp(ax * a.nx + ay * a.ny + az * a.nz, -1, 1);
          var b0 = ax * a.ux + ay * a.uy + az * a.uz, b1 = ax * a.vx + ay * a.vy + az * a.vz;
          s.at.push(k);
          s.b0.push(b0);
          s.b1.push(b1);
          s.by.push(by);
          s.la.push(Math.asin(by));
          //saved so frames only have to subtract
          s.lo.push(Math.atan2(b1, b0));
          s.shade.push(p.amb + (1 - p.amb) * lum * (0.45 + 0.55 * lum));
          s.limb.push((0.58 + 0.42 * nzv) * gain); //darker at the edges
        }

        //rings, see through
        if (ringsShown) {
          var zr = -(a.nx * sx + a.ny * sy) / a.nz;
          var rr = Math.sqrt(d2 + zr * zr);
          if (rr >= rings.inner && rr <= rings.outer) {
            var open = true;
            for (var g = 0; g < gaps.length; g++) {
              if (rr > gaps[g][0] && rr < gaps[g][1]) { open = false; break; }
            }
            if (open) {
              var t = (rr - rings.inner) / (rings.outer - rings.inner);
              //inside of the rings goes faster
              var au = sx * a.ux + sy * a.uy + zr * a.uz;
              var av = sx * a.vx + sy * a.vy + zr * a.vz;
              var ringLum = 0.88 * (p.gain || 1);
              //planet's shadow on the rings
              var qL = sx * lx + sy * ly + zr * lz;
              if (qL < 0) {
                var px = sx - qL * lx, py = sy - qL * ly, pz = zr - qL * lz;
                if (px * px + py * py + pz * pz < 1) ringLum *= 0.16;
              }
              r.at.push(k);
              r.cov.push((0.55 + 0.45 * Math.sin(t * 8.2)) * (1 - 0.45 * t));
              r.phi.push(Math.atan2(av, au));
              r.pw.push(Math.pow(rr, -1.5));
              r.lum.push(ringLum);
              r.front.push(d2 > 1 || zr > zs ? 1 : 0);
            }
          }
        }
      }
    }

    var text = new Uint8Array(H * (W + 1) - 1);
    for (j = 1; j < H; j++) text[j * (W + 1) - 1] = 10;

    var f64 = function (list) { return new Float64Array(list); };
    return {
      cols: W, rows: H, extX: extX, extY: extY, yc: yc, axes: a, gain: gain,
      tilt: p.tilt, roll: p.roll, amb: p.amb, rings: p.rings,
      surf: { n: s.at.length, at: new Int32Array(s.at), b0: f64(s.b0), b1: f64(s.b1),
              by: f64(s.by), la: f64(s.la), lo: f64(s.lo), shade: f64(s.shade), limb: f64(s.limb),
              sx: f64(s.sx), sy: f64(s.sy), hi: f64(s.hi) },
      ring: { n: r.at.length, at: new Int32Array(r.at), cov: f64(r.cov), phi: f64(r.phi),
              pw: f64(r.pw), lum: f64(r.lum), front: new Uint8Array(r.front) },
      //flatter rings look thicker
      fade: 0.55 + 0.45 * (1 - Math.abs(a.nz)),
      v: new Float64Array(N),
      text: text
    };
  }

  //one frame. reuses the same buffer every time
  function frame(p, angle) {
    var c = p.view;
    if (!c || c.cols !== p.cols || c.rows !== p.rows || c.extX !== p.extX ||
        c.extY !== p.extY || c.yc !== (p.yc || 0) || c.tilt !== p.tilt ||
        c.roll !== p.roll || c.amb !== p.amb || c.gain !== (p.gain || BODY_GAIN) ||
        c.rings !== p.rings) c = p.view = see(p);
    var W = c.cols, H = c.rows, v = c.v, s = c.surf, r = c.ring, tex = p.tex;
    var ca = Math.cos(angle), sa = Math.sin(angle), q, k;
    v.fill(0);

    //surface
    if (p.rock) {
      var a = c.axes, nx = a.nx, ny = a.ny, nz = a.nz, ux = a.ux, uy = a.uy, uz = a.uz;
      var vx = a.vx, vy = a.vy, vz = a.vz, lx = L[0], ly = L[1], lz = L[2];
      //not an array, making that many is slow
      var _bx = 0, _by = 0, _bz = 0;
      var toBody = function (px, py, pz) {
        var Lr = Math.sqrt(px * px + py * py + pz * pz) || 1;
        var ax = px / Lr, ay = py / Lr, az = pz / Lr;
        _by = ax * nx + ay * ny + az * nz;
        var b0 = ax * ux + ay * uy + az * uz;
        var b1 = ax * vx + ay * vy + az * vz;
        _bx = b0 * ca + b1 * sa;
        _bz = b1 * ca - b0 * sa;
        return Lr;
      };
      for (q = 0; q < s.n; q++) {
        var sx = s.sx[q], sy = s.sy[q];
        //finds where it hits the rock
        if (!(toBody(sx, sy, 0) < rockRadiusAt(_bx, _by, _bz))) continue;
        var lo = 0, hi = s.hi[q];
        for (var it = 0; it < 9; it++) {
          var mid = (lo + hi) * 0.5;
          if (toBody(sx, sy, mid) < rockRadiusAt(_bx, _by, _bz)) lo = mid;
          else hi = mid;
        }
        var Lp = toBody(sx, sy, lo); //this sets _bx _by _bz too
        var nzv = lo / Lp;
        var lum = (sx / Lp) * lx + (sy / Lp) * ly + nzv * lz;
        if (lum < 0) lum = 0;
        var by = clamp(_by, -1, 1);
        var rockAlb = tex(_bx, by, _bz, Math.asin(by), Math.atan2(_bz, _bx));
        var rockLit = rockAlb * (p.amb + (1 - p.amb) * lum * (0.45 + 0.55 * lum));
        rockLit *= (0.58 + 0.42 * nzv) * c.gain; //darker at the edges
        v[s.at[q]] = rockLit;
      }
    } else {
      for (q = 0; q < s.n; q++) {
        var p0 = s.b0[q], p1 = s.b1[q];
        var tx = p0 * ca + p1 * sa, tz = p1 * ca - p0 * sa;
        //keeps the seam on neptune in the same spot
        var lon = s.lo[q] - angle;
        lon -= TWO_PI * Math.round(lon / TWO_PI);
        var lit = tex(tx, s.by[q], tz, s.la[q], lon) * s.shade[q];
        lit *= s.limb[q];
        if (p.solid && lit < 0.06) lit = 0.06;
        v[s.at[q]] = lit;
      }
    }

    //rings go on top
    for (q = 0; q < r.n; q++) {
      var phi = r.phi[q] - angle * r.pw[q] * 1.7;
      var cov = r.cov[q];
      cov *= 0.70 + 0.30 * (0.62 * Math.sin(phi * 2.0 + 0.4)
                          + 0.38 * Math.sin(phi * 5.0 - 1.1));
      cov = clamp(cov, 0, 1) * c.fade;
      if (cov > 0 && r.front[q]) { k = r.at[q]; v[k] = r.lum[q] * cov + v[k] * (1 - cov); }
    }

    //brightness to letters
    var out = c.text, last = RAMP_CODES.length - 1, i = 0;
    for (var j = 0; j < H; j++, i++) {
      for (k = j * W; k < (j + 1) * W; k++, i++) {
        var x = v[k];
        out[i] = RAMP_CODES[Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * last)];
      }
    }
    return out;
  }

  //same thing as text, for the console
  function render(p, angle) {
    return ascii.decode(frame(p, angle));
  }

  //adds it all to the page
  var host = document.createElement('div');
  host.className = 'cosmos';
  host.setAttribute('aria-hidden', 'true');

  //stars have their own layer behind the planets
  var stars = document.createElement('div');
  stars.className = 'stars';
  host.appendChild(stars);

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  //each page starts on a different planet
  var offset = 0;
  var path = location.pathname;
  if (path !== '/' && path !== '/index.html') {
    for (var k = 0; k < path.length; k++) offset = (offset * 31 + path.charCodeAt(k)) >>> 0;
    offset %= BODIES.length;
  }

  var live = [];
  for (var b = 0; b < BODIES.length; b++) {
    var p = BODIES[(b + offset) % BODIES.length];
    var pre = document.createElement('pre');
    pre.className = 'cosmos__body';
    host.appendChild(pre);
    live.push({ p: p, el: pre, drawn: null, text: '', left: 0, top: 0, w: 0, h: 0 });
  }
  //the bottom one is always there
  var horizonEl = document.createElement('pre');
  horizonEl.className = 'cosmos__body cosmos__horizon';
  host.appendChild(horizonEl);
  var horizon = { p: EARTH, el: horizonEl, drawn: null, text: '', top: 0, h: 0 };

  //footer line
  var note = document.querySelector('.foot__note');

  //part of the planet the footer line covers
  var noteFrom = 0, noteTo = 0, noteRow0 = 0, noteRow1 = -1;

  //measures the footer line so it can be cut out of the planet
  function noteSpan(colPx, cols, rowPx, rows, topPx) {
    noteFrom = noteTo = 0;
    noteRow0 = 0; noteRow1 = -1;
    if (!note || !colPx || !rowPx) return;
    var rng = document.createRange();
    rng.selectNodeContents(note);
    var b = rng.getBoundingClientRect();
    if (!b.width) return;
    //round out so the gap is even on both sides
    var padX = b.height * NOTE_PAD;
    noteFrom = clamp(Math.floor((b.left - padX) / colPx), 0, cols);
    noteTo   = clamp(Math.ceil((b.right + padX) / colPx), 0, cols);

    var y0 = b.top + (window.scrollY || window.pageYOffset || 0) - topPx;
    noteRow0 = clamp(Math.floor(y0 / rowPx), 0, rows - 1);
    noteRow1 = clamp(Math.ceil((y0 + b.height) / rowPx) - 1, 0, rows - 1);
  }

  //blanks the letters behind the footer line
  function punch(bytes, cols) {
    if (noteTo <= noteFrom || noteRow1 < noteRow0) return;
    for (var j = noteRow0; j <= noteRow1; j++) {
      bytes.fill(32, j * (cols + 1) + noteFrom, j * (cols + 1) + noteTo);
    }
  }

  document.body.insertBefore(host, document.body.firstChild);

  //stars
  //mostly dots
  var STAR_GLYPHS = "....*+,'`x.*.:.";

  //checks if it's on the bottom planet
  function onHorizon(x, y, w, h, vw) {
    var E = horizon.p;
    if (!E.cols || !horizon.h) return false; //not ready yet
    var R = (E.span * vw) / 2;
    var ch = horizon.h / E.rows, cw = ch * CHAR_ASPECT;
    var pad = (Math.sqrt(w * w + h * h) + Math.sqrt(cw * cw + ch * ch)) / 2;
    var dx = x + w / 2 - vw / 2;
    var dy = y + h / 2 - (horizon.top + R);
    return dx * dx + dy * dy <= (R + pad) * (R + pad);
  }

  //checks if it's on a planet or its rings
  function onBody(x, y, w, h) {
    for (var i = 0; i < count; i++) {
      var s = live[i], p = s.p;
      if (!s.w || !s.h) continue;
      if (x + w < s.left || x > s.left + s.w) continue;
      if (y + h < s.top || y > s.top + s.h) continue;

      var cx = x + w / 2, cy = y + h / 2;
      var sx = (2 * (cx - s.left) / s.w - 1) * p.extX;
      var sy = (1 - 2 * (cy - s.top) / s.h) * p.extY;
      var d2 = sx * sx + sy * sy;

      //half a letter of extra room
      var unit = s.h / (2 * p.extY);
      var cw = s.w / p.cols, ch = s.h / p.rows;
      var pad = (Math.sqrt(w * w + h * h) + Math.sqrt(cw * cw + ch * ch)) / 2 / unit;
      var R = (p.rock ? ROCK_MAX : 1) + pad;
      if (d2 <= R * R) return true;

      if (p.rings) {
        var ct = Math.cos(p.tilt);
        var nx = -Math.sin(p.roll) * ct, ny = Math.cos(p.roll) * ct, nz = Math.sin(p.tilt);
        if (Math.abs(nz) > 0.05) {
          var zr = -(nx * sx + ny * sy) / nz;
          var rr = Math.sqrt(d2 + zr * zr);
          if (rr > 1e-6) {
            var gx = (sx - zr * nx / nz) / rr, gy = (sy - zr * ny / nz) / rr;
            var g = Math.max(1, Math.sqrt(gx * gx + gy * gy));
            if (rr >= p.rings.inner - pad * g && rr <= p.rings.outer + pad * g) return true;
          }
        }
      }
    }
    return false;
  }

  function buildStars(vw, docH) {
    //stars go on the whole page
    var r = rng(0x5EEDB0);
    var n = clamp(Math.round(vw * docH / 3200), 0, 1200);
    var buf = [];

    for (var i = 0; i < n; i++) {
      var x = 8 + r() * Math.max(0, vw - 16);
      var y = r() * docH;
      var g = STAR_GLYPHS.charAt((r() * STAR_GLYPHS.length) | 0);
      var fs = 9 + (r() * 5 | 0);
      //skip it if it's on a planet
      var gw = fs * CHAR_ASPECT, gh = fs;
      if (onHorizon(x, y, gw, gh, vw)) continue;
      if (onBody(x, y, gw, gh)) continue;
      //only a third twinkle, more gets slow
      var twinkle = r() < 0.32;
      var cls = 'star';
      if (twinkle) cls += (r() < 0.6) ? ' star--blink' : ' star--shimmer';
      if (r() < 0.13) cls += ' star--blue';

      var css = 'left:' + x.toFixed(0) + 'px;top:' + y.toFixed(0) + 'px;'
              + 'font-size:' + fs + 'px';
      var peak = (0.38 + r() * 0.62).toFixed(2);
      if (twinkle) {
        //random so they don't sync up
        var dur = 3.4 + r() * 8.0;
        css += ';--tw:' + peak
             + ';animation-duration:' + dur.toFixed(1) + 's'
             + ';animation-delay:-' + (r() * dur).toFixed(1) + 's';
      } else {
        css += ';opacity:' + peak;
      }
      buf.push('<i class="' + cls + '" style="' + css + '">' + g + '</i>');
    }
    stars.innerHTML = buf.join('');
  }

  //sizes and spots
  var count = 1;
  var pageH = 0; //page height
  //saved because asking the browser every time is slow
  var scrollTop = 0, viewH = 0;

  //measures how wide the font really is
  function measureAspect() {
    var probe = document.createElement('pre');
    probe.className = 'cosmos__body';
    //without contain none it measures as empty
    probe.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;top:0;font-size:100px;contain:none';
    probe.textContent = new Array(51).join('M'); //50 letters
    host.appendChild(probe);
    var w = probe.getBoundingClientRect().width;
    host.removeChild(probe);
    return (w > 0) ? (w / 50) / 100 : 0.625;
  }

  function sizeBodies() {
    CHAR_ASPECT = measureAspect();
    for (var i = 0; i < BODIES.length; i++) {
      var b = BODIES[i];
      //keeps them round
      b.cols = Math.round(b.rows * (b.extX / b.extY) / CHAR_ASPECT);
    }
  }

  //one at the top, then one at every other section
  var TOP_INSET = 40;
  var NOTE_SCALE = 0.74; //footer text size
  var HORIZON_DETAIL = 3; //planet rows per line of footer text
  var NOTE_PAD = 0.5; //gap around the footer text
  var BOTTOM_GAP = 40; //space between the bottom planet and the one above it

  function anchors() {
    var out = [TOP_INSET];
    var secs = document.querySelectorAll('main .section');
    var y = window.scrollY || window.pageYOffset || 0;
    for (var k = 1; k < secs.length; k += 2) {
      out.push(Math.round(secs[k].getBoundingClientRect().top + y));
    }
    return out;
  }

  //sides of the panels
  function rails(vw) {
    var el = document.querySelector('main .wrap');
    if (!el) return { left: 0, right: vw };
    var r = el.getBoundingClientRect();
    return { left: r.left, right: r.right };
  }

  function measure() {
    //doesn't count the scrollbar
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    viewH = vh;
    scrollTop = window.scrollY || window.pageYOffset || 0;
    //base is for the bottom planet, the others stay one size on desktop
    var base = clamp(Math.min(vw, vh * 1.7) / 108, BASE_MIN, BASE_MAX) * SCALE;
    var bodyBase = BASE_MAX * SCALE;
    var phone = !!(PHONE && PHONE.matches);
    var cell = minCell();

    //footer line height, has to divide evenly
    var notePx = Math.max(Math.round(base * horizon.p.sz / HORIZON_DETAIL) * HORIZON_DETAIL, 9);
    if (note) {
      note.style.fontSize = phone ? '' : Math.round(notePx * NOTE_SCALE) + 'px';
      note.style.lineHeight = phone ? '' : notePx + 'px';
    }

    //not scrollHeight, that counts this layer too
    var docH = Math.round(document.body.getBoundingClientRect().height);
    host.style.height = docH + 'px';
    pageH = docH;

    var spots = anchors();
    var rail = rails(vw);
    var E = horizon.p;
    var R = (E.span * vw) / 2; //radius of the bottom planet
    var revealPx = Math.min(E.reveal, vh * 0.30, R);
    count = Math.min(spots.length, live.length);
    for (var i = 0; i < live.length; i++) {
      var s = live[i], p = s.p;
      if (i >= count) { s.el.style.display = 'none'; continue; }
      s.el.style.display = '';

      var fs = bodyBase * p.sz;
      var w = p.cols * fs * CHAR_ASPECT;
      //never wider than the window
      if (w > vw) { fs *= vw / w; w = vw; }
      //whole pixels, too small gets dim
      fs = Math.max(EASY_CELL, Math.round(fs));
      w = p.cols * fs * CHAR_ASPECT;

      //centers it in the space next to the panels
      var x;
      if (phone) {
        //phones, centered and as big as fits
        var room = vw * (1 + PHONE_SLACK);
        var fits = Math.floor(room / (p.cols * CHAR_ASPECT));
        var wide = Math.max(EASY_CELL, Math.round(BASE_MAX * SCALE * p.sz));
        fs = Math.max(cell, Math.min(wide, fits));
        w = p.cols * fs * CHAR_ASPECT;
        x = (vw - w) / 2;
      } else {
        var gut = (p.side === 'right') ? (vw - rail.right) : rail.left;
        var hug = Math.min(gut, 32);
        var edge = (p.side === 'right') ? vw - w - hug : hug;
        var mid = (p.side === 'right') ? (rail.right + vw) / 2 : rail.left / 2;
        x = edge + (mid - w / 2 - edge) * clamp(gut / 120, 0, 1);
        if (p.whole) x = clamp(x, 0, vw - w);
      }

      s.el.style.fontSize = fs + 'px';
      s.left = Math.round(x);
      s.el.style.left = s.left + 'px';

      s.w = w;
      s.h = p.rows * fs;
      s.top = spots[i];
      //moves it up if it would run into the bottom planet
      if (!phone) {
        var dx = x + w / 2 - vw / 2;
        var edge = docH - revealPx + R - Math.sqrt(R * R - dx * dx);
        s.top = Math.min(s.top, Math.round(edge - s.h) - BOTTOM_GAP);
      }
      s.top = Math.max(0, s.top);
      //skip it if it goes past the bottom of the page
      if (i > 0 && s.top + s.h > docH) {
        count = i;
        s.el.style.display = 'none';
        continue;
      }
      s.el.style.top = s.top + 'px';
      //needs a set size because of contain in site.css
      s.el.style.width = w + 'px';
      s.el.style.height = s.h + 'px';
      s.drawn = null; //draw it again
    }

    //bottom planet, only draws the part that shows. not on phones
    horizon.drawn = null;
    if (phone) {
      horizon.h = 0;
      noteFrom = noteTo = 0;
      noteRow0 = 0; noteRow1 = -1;
      return;
    }
    var efs = notePx / HORIZON_DETAIL;

    E.cols = Math.max(8, Math.round(vw / (efs * CHAR_ASPECT)));
    E.rows = Math.max(4, Math.round(revealPx / efs));
    E.extX = (E.cols * efs * CHAR_ASPECT) / 2 / R;
    E.extY = (E.rows * efs) / 2 / R;
    E.yc = 1 - E.extY; //top edge

    horizon.h = E.rows * efs;
    horizon.top = Math.round(docH - horizon.h);
    horizonEl.style.fontSize = efs + 'px';
    horizonEl.style.left = '0px';
    horizonEl.style.top = horizon.top + 'px';
    horizonEl.style.height = horizon.h + 'px';

    //cuts out the footer line
    noteSpan(efs * CHAR_ASPECT, E.cols, efs, E.rows, horizon.top);
  }

  //spinning
  //only draws what's near the screen, and only when it changed
  //returns how long until the next one
  function draw(spun) {
    var y = scrollTop, vh = viewH;
    var near = y - vh * 0.5, far = y + vh * 1.5;
    var steps = 0, wait = Infinity;

    for (var i = 0; i < count; i++) {
      var s = live[i];
      if (s.top + s.h < near || s.top > far) continue;
      var per = s.p.per || 120; //redraws per radian
      var q = Math.round((s.p.phase + spun * s.p.rate) * per) / per;
      if (q !== s.drawn) {
        show(s, frame(s.p, q));
        s.drawn = q;
      }
      if (Math.abs(s.p.rate * per) > steps) {
        steps = Math.abs(s.p.rate * per);
        wait = untilStep(s.p, spun, per);
      }
    }

    if (horizon.h && horizon.top + horizon.h >= near && horizon.top <= far) {
      var qe = Math.round((horizon.p.phase + spun * horizon.p.rate) * 240) / 240;
      if (qe !== horizon.drawn) {
        var bytes = frame(horizon.p, qe);
        punch(bytes, horizon.p.cols);
        show(horizon, bytes);
        horizon.drawn = qe;
      }
      if (Math.abs(horizon.p.rate * 240) > steps) wait = untilStep(horizon.p, spun, 240);
    }
    return wait;
  }

  //skips it if nothing changed
  function show(s, bytes) {
    var text = ascii.decode(bytes);
    if (text === s.text) return;
    if (s.el.firstChild) s.el.firstChild.data = text;
    else s.el.textContent = text;
    s.text = text;
  }

  //seconds until it has to redraw
  function untilStep(p, spun, perRad) {
    if (!p.rate) return Infinity;
    var a = (p.phase + spun * p.rate) * perRad;
    var n = Math.floor(a + 0.5);
    return ((p.rate > 0 ? n + 0.5 : n - 0.5) - a) / perRad / p.rate;
  }

  //sleeps between frames, way less cpu than running at 60
  var DUTY = 3;
  var spun = 0, last = 0, timer = 0, cost = 0;

  function wake() {
    clearTimeout(timer);
    timer = 0;
    var now = performance.now();
    if (last) spun += (now - last) / 1000;
    last = now;
    var wait = draw(spun);
    //averaged so one slow frame doesn't matter
    var ms = performance.now() - now;
    cost = cost ? cost * 0.75 + ms * 0.25 : ms;
    //a few ms extra so it's not early
    if (wait < Infinity) timer = setTimeout(wake, Math.max(wait * 1000 + 4, cost * DUTY));
  }

  function stop() { clearTimeout(timer); timer = 0; last = 0; }

  //draws right now, for scrolling and resizing
  function redraw() {
    if (reduced || document.hidden) draw(spun);
    else wake();
  }

  //stops when the tab is hidden
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else redraw();
  });

  //once a frame at most
  var queued = false;
  addEventListener('scroll', function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      scrollTop = window.scrollY || window.pageYOffset || 0;
      redraw();
    });
  }, { passive: true });

  //for messing with it in the console
  window.__cosmos = { render: render, bodies: BODIES, live: live,
                     horizon: horizon, measure: measure, draw: draw };

  sizeBodies();
  measure();
  redraw(); //first one

  //stars go by the page height, redo them after a resize
  function restar() {
    buildStars(document.documentElement.clientWidth, pageH);
  }
  restar();

  var pending = 0;
  function reflow() {
    measure();
    redraw();
    clearTimeout(pending);
    pending = setTimeout(restar, 140);
  }
  addEventListener('resize', reflow);
  //page height changes when a list opens
  if (window.ResizeObserver) new ResizeObserver(reflow).observe(document.body);
  //or when images load
  addEventListener('load', function () { measure(); restar(); redraw(); });

  //or when the font loads, it's a different width
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      sizeBodies(); measure(); restar(); redraw();
    });
  }
})();
