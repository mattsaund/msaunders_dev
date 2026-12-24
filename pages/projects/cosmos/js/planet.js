//draws the planets. no images, every letter is a ray hitting the planet
//build() runs when a setting changes, render() runs every frame
//if the math changes here change emit.js too or the exports won't match
var Cosmos = (function () {
  'use strict';

  //letters from dim to bright
  var RAMP = ' .:-=+*#%@';

  //letter width / line height, app.js measures the real one
  var CHAR_ASPECT = 0.6;

  //skips numbers that can't be right, like before the font loads
  function setAspect(v) { if (v > 0.2 && v < 1.2) CHAR_ASPECT = v; }

  //math stuff
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  //|| 1 so a zero doesn't turn the whole frame into NaN
  function unit(x, y, z) {
    var m = Math.sqrt(x * x + y * y + z * z) || 1;
    return [x / m, y / m, z / m];
  }

  //random, but the same seed always gives the same planet
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  //round spots like craters
  //bigger dot is closer to the middle. over c is inside, over rim is the inner 70%
  function features(seed, n, rMin, rSpan) {
    var r = rng(seed), out = [], i;
    for (i = 0; i < n; i++) {
      var y = r() * 2 - 1;
      var ph = r() * Math.PI * 2;
      var s = Math.sqrt(Math.max(0, 1 - y * y));
      var rad = rMin + r() * rSpan;
      out.push({
        x: s * Math.cos(ph), y: y, z: s * Math.sin(ph),
        c: Math.cos(rad), rim: Math.cos(rad * 0.7)
      });
    }
    return out;
  }

  //lines that go all the way around, for cracks. on the line if |dot| is under w
  function circles(seed, n, wMin, wSpan) {
    var r = rng(seed), out = [], i;
    for (i = 0; i < n; i++) {
      var y = r() * 2 - 1;
      var ph = r() * Math.PI * 2;
      var s = Math.sqrt(Math.max(0, 1 - y * y));
      out.push({
        x: s * Math.cos(ph), y: y, z: s * Math.sin(ph),
        w: wMin + r() * wSpan
      });
    }
    return out;
  }

  //lumps, some go in and some go out
  function lobes(seed, n, aMin, aSpan, negChance) {
    var r = rng(seed), out = [], i;
    for (i = 0; i < n; i++) {
      var y = r() * 2 - 1;
      var ph = r() * Math.PI * 2;
      var c = Math.sqrt(Math.max(0, 1 - y * y));
      out.push({
        x: c * Math.cos(ph), y: y, z: c * Math.sin(ph),
        a: (aMin + r() * aSpan) * (r() < negChance ? -1 : 1)
      });
    }
    return out;
  }

  //textures. how bright the ground is before any light hits it

  var TEXTURES = {
    //ice moon
    ice: function (b, bx, by, bz, la, lo) {
      var a = 1.00, i, c, d;
      for (i = 0; i < b.maria.length; i++) { //dark patches
        c = b.maria[i];
        d = bx * c.x + by * c.y + bz * c.z;
        if (d > c.c) a -= 0.16 * (d - c.c) / (1 - c.c);
      }
      for (i = 0; i < b.cracks.length; i++) { //cracks
        c = b.cracks[i];
        d = Math.abs(bx * c.x + by * c.y + bz * c.z);
        if (d < c.w) a -= 0.60 * (1 - 0.45 * d / c.w);
        else if (d < c.w * 1.8) a += 0.14 * (1 - (d - c.w) / (c.w * 0.8));
      }
      for (i = 0; i < b.craters.length; i++) { //craters
        c = b.craters[i];
        d = bx * c.x + by * c.y + bz * c.z;
        if (d > c.c) a += 0.26 * (d - c.c) / (1 - c.c);
      }
      a += 0.03 * Math.sin(lo * 8.0 + la * 5.0);
      return clamp(a, 0.10, 1.22);
    },

    //gas giant with a storm
    gas: function (b, bx, by, bz, la, lo) {
      //just bands would look frozen, the lo parts show it spinning
      var a = 0.80 + 0.17 * Math.sin(la * 12.5)
                   + 0.10 * Math.sin(la * 5.5 + 0.8)
                   + 0.14 * Math.sin(lo * 4.0 + la * 14.0) //swirls
                   + 0.07 * Math.sin(lo * 7.0 - la * 9.0); //turbulence
      var dl = wrapPi(lo - 0.7) * 0.62, dla = (la + 0.33) * 1.9; //the storm
      var d = Math.sqrt(dl * dl + dla * dla);
      if (d < 0.42) a *= 0.50 + 0.36 * (d / 0.42);
      return clamp(a, 0.12, 1.15);
    },

    //desert, dunes and polar caps
    desert: function (b, bx, by, bz, la, lo) {
      var a = 0.78 + 0.09 * Math.sin(lo * 3.4 + la * 2.1)
                   + 0.06 * Math.sin(la * 6.3 - lo * 1.7);
      for (var i = 0; i < b.maria.length; i++) {
        var c = b.maria[i], d = bx * c.x + by * c.y + bz * c.z;
        if (d > c.c) a -= 0.24 * (d - c.c) / (1 - c.c);
      }
      var p = Math.abs(la); //polar caps
      if (p > 1.16) a = 1.20;
      else if (p > 0.99) a += 0.42 * (p - 0.99) / 0.17;
      return clamp(a, 0.15, 1.20);
    },

    //lava, dark with glowing cracks
    lava: function (b, bx, by, bz, la, lo) {
      var a = 0.26, i, c, d;
      for (i = 0; i < b.cracks.length; i++) { //glowing cracks
        c = b.cracks[i];
        d = Math.abs(bx * c.x + by * c.y + bz * c.z);
        if (d < c.w * 2.4) a += 0.90 * (1 - d / (c.w * 2.4));
      }
      for (i = 0; i < b.craters.length; i++) { //hot spots
        c = b.craters[i];
        d = bx * c.x + by * c.y + bz * c.z;
        if (d > c.c) a += 0.55 * (d - c.c) / (1 - c.c);
      }
      a += 0.05 * Math.sin(lo * 9.0 + la * 6.0);
      return clamp(a, 0.05, 1.30);
    },

    //plain rock, also the backup if the name is wrong
    rock: function (b, bx, by, bz, la, lo) {
      var a = 0.72 + 0.10 * Math.sin(lo * 6.0 + la * 4.0)
                   + 0.06 * Math.sin(lo * 13.0 - la * 7.0);
      for (var i = 0; i < b.craters.length; i++) {
        var c = b.craters[i], d = bx * c.x + by * c.y + bz * c.z;
        if (d > c.c) a += (d < c.rim) ? 0.16 : -0.20;
      }
      return clamp(a, 0.10, 1.10);
    }
  };

  //keeps an angle between -pi and pi
  function wrapPi(x) {
    while (x > Math.PI) x -= 2 * Math.PI;
    while (x < -Math.PI) x += 2 * Math.PI;
    return x;
  }

  //every setting and what it starts at, new ones go here
  function defaults() {
    return {
      texture:   'rock',
      size:      6, //letter height in px
      brightness: 1.00,
      ambient:   0.16, //light on the dark side
      craters:   15,
      spin:      true, //only for the preview
      speed:     0.09, //radians per second
      direction: 1, //1 or -1
      lumpiness: 0.00, //0 is a perfect ball
      tilt:      0.30,
      roll:      0.10,
      zoom:      0.70, //1 fills the frame
      rings:     false,
      ringInner: 1.30,
      ringOuter: 2.30,
      color:     '#ffffff',
      seed:      20260823
    };
  }

  //works everything out once when a setting changes
  //grid is how many rows and the shape of the panel
  function build(cfg, grid) {
    var c = cfg || defaults();
    var g = grid || {};
    var lump = c.lumpiness || 0;
    var b = {
      tex:     TEXTURES[c.texture] || TEXTURES.rock,
      rows:    Math.max(6, Math.round(g.rows > 0 ? g.rows : 24)),
      amb:     c.ambient,
      gain:    c.brightness,
      tilt:    c.tilt,
      roll:    c.roll,
      rock:    lump > 0.001,
      craters: features(c.seed, Math.max(0, Math.round(c.craters)), 0.15, 0.20),
      maria:   features(c.seed ^ 0x9E3779B9, 5, 0.40, 0.26),
      //same number as shape below so the first crack and the first lump line up
      //changing it changes every seed people saved
      cracks:  circles(c.seed ^ 0x51F0AA, 8, 0.046, 0.042),
      rings:   c.rings ? { inner: c.ringInner, outer: c.ringOuter,
                           gaps: [[1.68, 1.78], [2.04, 2.09]] } : null
    };

    //three sizes of lumps
    b.shape  = lobes(c.seed ^ 0x51F0AA, 5,  0.105 * lump, 0.075 * lump, 0.50);
    b.facets = lobes(c.seed ^ 0xA33C17, 14, 0.034 * lump, 0.042 * lump, 0.45);
    b.knobs  = lobes(c.seed ^ 0xB0C1D2, 24, 0.018 * lump, 0.036 * lump, 0.45);
    b.elong  = 0.24 * lump;

    //widest it gets, measured
    b.max = 1;
    if (b.rock) {
      var m = 0, i, ga = Math.PI * (3 - Math.sqrt(5));
      for (i = 0; i < 800; i++) {
        var y = 1 - 2 * (i + 0.5) / 800;
        var r = Math.sqrt(Math.max(0, 1 - y * y)), th = ga * i;
        var rr = radius(b, r * Math.cos(th), y, r * Math.sin(th));
        if (rr > m) m = rr;
      }
      b.max = m * 1.05;
    }
    //how far it reaches. ignores tilt so it doesn't grow and shrink when you turn it
    var reach = b.rings ? Math.max(b.max, c.ringOuter) : b.max;
    //small gap at the edge when zoom is 1
    var ROOM = 1.02;
    var zoom = c.zoom > 0 ? c.zoom : 1; //0 would break it

    //fits the shape of the panel, clamped so a weird window doesn't need a ton of letters
    var wide = clamp(g.wide > 0 ? g.wide : 1, 0.25, 4);
    b.cols = Math.max(8, Math.round(b.rows * wide / CHAR_ASPECT));

    //has to fit the shorter side or it gets cut off
    var shape = b.cols * CHAR_ASPECT / b.rows; //width / height
    var half = reach * ROOM / zoom; //half the shorter side
    if (shape >= 1) { b.extY = half; b.extX = half * shape; }
    else            { b.extX = half; b.extY = half / shape; }
    return b;
  }

  //how far out the surface is in that direction, 1 is a ball
  function radius(b, bx, by, bz) {
    if (!b.rock) return 1;
    var r = 1 + b.elong * (bx * bx - 0.34);
    var i, L, d, d2, d3;
    for (i = 0; i < b.shape.length; i++) { //overall shape
      L = b.shape[i]; d = bx * L.x + by * L.y + bz * L.z;
      r += L.a * d * d * d;
    }
    for (i = 0; i < b.facets.length; i++) { //flat spots
      L = b.facets[i]; d = bx * L.x + by * L.y + bz * L.z;
      if (d > 0) { d2 = d * d; r += L.a * d2 * d2 * d; }
    }
    for (i = 0; i < b.knobs.length; i++) { //bumps and pits
      L = b.knobs[i]; d = bx * L.x + by * L.y + bz * L.z;
      if (d > 0) { d3 = d * d * d; r += L.a * d3 * d3 * d3; }
    }
    return r;
  }

  //the light stays put while the planet turns, the exports use this too
  var LIGHT = unit(-0.60, 0.40, 0.69); //upper left

  //which way the planet points
  function axesOf(b) {
    var ct = Math.cos(b.tilt), st = Math.sin(b.tilt);
    var nx = -Math.sin(b.roll) * ct, ny = Math.cos(b.roll) * ct, nz = st;
    var hx = 0, hy = 0, hz = 1;
    if (Math.abs(nz) > 0.9) { hx = 1; hz = 0; }
    var ux = hy * nz - hz * ny, uy = hz * nx - hx * nz, uz = hx * ny - hy * nx;
    var um = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
    ux /= um; uy /= um; uz /= um;
    var vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    return { nx: nx, ny: ny, nz: nz, ux: ux, uy: uy, uz: uz, vx: vx, vy: vy, vz: vz };
  }

  //saves everything that stays the same when it spins
  var view = null;

  function see(b, old) {
    var W = b.cols, H = b.rows, N = W * H, extX = b.extX, extY = b.extY;
    var a = axesOf(b), lx = LIGHT[0], ly = LIGHT[1], lz = LIGHT[2];
    var rings = b.rings, gaps = rings ? rings.gaps : null;

    var c = old && old.size >= N ? old : {
      size: N,
      hit: new Uint8Array(N), //1 if it hits the planet
      zs: new Float64Array(N), //how deep it is
      b0: new Float64Array(N), //spot before it spins
      b1: new Float64Array(N),
      by: new Float64Array(N), //height along the axis
      la: new Float64Array(N), //latitude
      shade: new Float64Array(N), //light
      limb: new Float64Array(N), //darker at the edges
      ring: new Uint8Array(N), //1 if it hits the rings
      zr: new Float64Array(N), //how deep the ring is
      cov0: new Float64Array(N), //ring thickness
      ringAt: new Float64Array(N), //angle around the ring
      ringPow: new Float64Array(N), //inside goes faster
      shadow: new Uint8Array(N) //1 if the planet's shadow is on it
    };
    c.body = b;
    c.axes = a;
    c.ringsShown = !!rings && Math.abs(a.nz) > 0.05;

    for (var j = 0; j < H; j++) {
      var sy = (1 - 2 * (j + 0.5) / H) * extY;
      for (var i = 0; i < W; i++) {
        var sx = (2 * (i + 0.5) / W - 1) * extX;
        var d2 = sx * sx + sy * sy, k = j * W + i;

        //surface, just for smooth ones
        c.hit[k] = 0;
        c.zs[k] = -1e9;
        if (!b.rock && d2 <= 1) {
          var zs = Math.sqrt(1 - d2);
          var L = Math.sqrt(sx * sx + sy * sy + zs * zs) || 1;
          var ax = sx / L, ay = sy / L, az = zs / L;
          var nzv = zs / L;
          var lum = (sx / L) * lx + (sy / L) * ly + nzv * lz;
          if (lum < 0) lum = 0; //facing away from the light
          var by = clamp(ax * a.nx + ay * a.ny + az * a.nz, -1, 1);
          c.hit[k] = 1;
          c.zs[k] = zs;
          c.b0[k] = ax * a.ux + ay * a.uy + az * a.uz;
          c.b1[k] = ax * a.vx + ay * a.vy + az * a.vz;
          c.by[k] = by;
          c.la[k] = Math.asin(by);
          c.shade[k] = b.amb + (1 - b.amb) * lum * (0.45 + 0.55 * lum);
          c.limb[k] = (0.58 + 0.42 * nzv) * b.gain;
        }

        //rings
        c.ring[k] = 0;
        if (c.ringsShown) {
          var zr = -(a.nx * sx + a.ny * sy) / a.nz;
          var rr = Math.sqrt(d2 + zr * zr);
          if (rr >= rings.inner && rr <= rings.outer) {
            var open = true;
            for (var g = 0; g < gaps.length; g++) {
              if (rr > gaps[g][0] && rr < gaps[g][1]) { open = false; break; }
            }
            if (open) {
              var t = (rr - rings.inner) / (rings.outer - rings.inner);
              var au = sx * a.ux + sy * a.uy + zr * a.uz;
              var av = sx * a.vx + sy * a.vy + zr * a.vz;
              c.ring[k] = 1;
              c.zr[k] = zr;
              c.cov0[k] = (0.55 + 0.45 * Math.sin(t * 8.2)) * (1 - 0.45 * t);
              c.ringAt[k] = Math.atan2(av, au);
              c.ringPow[k] = Math.pow(rr, -1.5);
              //planet's shadow on the rings
              var qL = sx * lx + sy * ly + zr * lz, shaded = 0;
              if (qL < 0) {
                var px = sx - qL * lx, py = sy - qL * ly, pz = zr - qL * lz;
                if (px * px + py * py + pz * pz < 1) shaded = 1;
              }
              c.shadow[k] = shaded;
            }
          }
        }
      }
    }
    return c;
  }

  //draws one frame as text
  function render(b, angle) {
    if (!view || view.body !== b) view = see(b, view);
    var c = view;
    var W = b.cols, H = b.rows, extX = b.extX, extY = b.extY;
    var lastIdx = RAMP.length - 1;

    var a = c.axes;
    var nx = a.nx, ny = a.ny, nz = a.nz, ux = a.ux, uy = a.uy, uz = a.uz;
    var vx = a.vx, vy = a.vy, vz = a.vz;
    var ca = Math.cos(angle), sa = Math.sin(angle);
    var lx = LIGHT[0], ly = LIGHT[1], lz = LIGHT[2];
    //how see through and how bright the rings are
    var ringFade = 0.55 + 0.45 * (1 - Math.abs(nz));
    var ringBright = 0.88 * b.gain;

    //screen spot to planet spot, sets _bx _by _bz
    //returning an array every time is slow
    var _bx = 0, _by = 0, _bz = 0;
    function toBody(px, py, pz) {
      var L = Math.sqrt(px * px + py * py + pz * pz) || 1;
      var ax = px / L, ay = py / L, az = pz / L;
      _by = ax * nx + ay * ny + az * nz;
      var b0 = ax * ux + ay * uy + az * uz;
      var b1 = ax * vx + ay * vy + az * vz;
      _bx = b0 * ca + b1 * sa;
      _bz = b1 * ca - b0 * sa;
      return L;
    }

    //+ 0.5 is the middle of the letter
    var out = new Array(H), i, j;
    for (j = 0; j < H; j++) {
      var line = new Array(W);
      var sy = (1 - 2 * (j + 0.5) / H) * extY;

      for (i = 0; i < W; i++) {
        var k = j * W + i;

        //surface. zs is the depth, -1e9 means nothing's there
        var sphere = -1, zs = -1e9, hit = false;
        if (b.rock) {
          var sx = (2 * (i + 0.5) / W - 1) * extX;
          var d2 = sx * sx + sy * sy;
          //finds where it hits the rock
          var hi = b.max * b.max - d2;
          if (hi > 0) {
            hi = Math.sqrt(hi);
            var lo = 0;
            if (toBody(sx, sy, 0) < radius(b, _bx, _by, _bz)) {
              for (var q = 0; q < 9; q++) {
                var mid = (lo + hi) * 0.5;
                if (toBody(sx, sy, mid) < radius(b, _bx, _by, _bz)) lo = mid;
                else hi = mid;
              }
              zs = lo; hit = true;
            }
          }
          if (hit) {
            var Lp = toBody(sx, sy, zs);
            var nzv = zs / Lp;
            var lum = (sx / Lp) * lx + (sy / Lp) * ly + nzv * lz;
            if (lum < 0) lum = 0; //facing away from the light
            //rounding can go a hair past 1 and asin breaks
            var by = clamp(_by, -1, 1);
            var alb = b.tex(b, _bx, by, _bz, Math.asin(by), Math.atan2(_bz, _bx));
            //softer than real light or it goes dark in two letters
            sphere = alb * (b.amb + (1 - b.amb) * lum * (0.45 + 0.55 * lum));
            sphere *= (0.58 + 0.42 * nzv) * b.gain; //darker at the edges
          }
        } else if (c.hit[k]) {
          //smooth ones are mostly saved already
          hit = true;
          zs = c.zs[k];
          var p0 = c.b0[k], p1 = c.b1[k];
          var tx = p0 * ca + p1 * sa, tz = p1 * ca - p0 * sa;
          var albedo = b.tex(b, tx, c.by[k], tz, c.la[k], Math.atan2(tz, tx));
          sphere = albedo * c.shade[k];
          sphere *= c.limb[k];
        }

        //rings, see through
        var ringLum = 0, cov = 0, zr = -1e9;
        if (c.ringsShown && c.ring[k]) {
          zr = c.zr[k];
          //inside goes faster, without it the rings look frozen
          var phi = c.ringAt[k] - angle * c.ringPow[k] * 1.7;
          cov = c.cov0[k];
          cov *= 0.70 + 0.30 * (0.62 * Math.sin(phi * 2.0 + 0.4)
                              + 0.38 * Math.sin(phi * 5.0 - 1.1));
          cov = clamp(cov, 0, 1) * ringFade;
          ringLum = ringBright;
          if (c.shadow[k]) ringLum *= 0.16;
        }

        //ring goes on top unless it's behind the planet
        var back = sphere >= 0 ? sphere : 0;
        var v = (cov > 0 && zr > zs)
              ? ringLum * cov + back * (1 - cov)
              : back;
        //brightness to a letter. ground never uses the space or it looks like a hole
        var idx = Math.round(clamp(v, 0, 1) * lastIdx);
        if (idx === 0 && hit && v > 0) idx = 1;
        line[i] = RAMP.charAt(idx);
      }
      out[j] = line.join('');
    }
    return out.join('\n');
  }

  //stuff app.js and emit.js use
  return {
    RAMP: RAMP,
    LIGHT: LIGHT,
    setAspect: setAspect,
    aspect: function () { return CHAR_ASPECT; },
    TEXTURES: TEXTURES,
    defaults: defaults,
    build: build,
    render: render
  };
})();
