// The quiet simulations behind the verse of the day. Each is a handful of
// points that follow a local rule and nothing else; what the eye reads as a
// swarm keeping time, a flock or a shaft of dust is only that rule, many times.
//
// They are written for a slow device that is always running: a few hundred
// points at most, plain arithmetic, no pixels. A simulation only says where
// its points are (x, y), how bright (alpha), how lit (glow, the halo of a
// flash), how big (size), and which way they face (angle, with a length for
// the ones drawn as a stroke); the canvas in splash.js moves one item per point.
//
// Lengths are in `unit`s, the canvas's own scaled pixel, so a simulation looks
// the same at any interface scale.

var SIMS = [
  { key: "fireflies", name: "Fireflies", line: "Each keeps its own time, until they keep it together." },
  { key: "flock", name: "Flocking", line: "No bird leads. Each one watches only its neighbours." },
  { key: "motes", name: "Motes", line: "Dust in a shaft of light, going nowhere in particular." }
];

// A small seeded generator (mulberry32), so a day's still frame is the same
// frame every time it is drawn.
function rng(seed) {
  var s = seed >>> 0;
  return function() {
    s = (s + 0x6D2B79F5) | 0;
    var t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(text) {
  var h = 2166136261;
  for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

// Plain arrays, which the JavaScript engine reads about twice as
// fast as typed ones.
function zeros(count) {
  var list = new Array(count);
  for (var i = 0; i < count; i++) list[i] = 0;
  return list;
}

function simIndex(index) {
  var n = SIMS.length;
  return ((Math.round(index) % n) + n) % n;
}

// How many points a field of this size gets: one for every `area` square
// units, kept between `low` and `high` whatever the screen.
function countFor(width, height, unit, area, low, high) {
  return clamp(Math.round((width * height) / (unit * unit * area)), low, high);
}

function base(count) {
  return {
    count: count,
    x: zeros(count),
    y: zeros(count),
    alpha: zeros(count),
    glow: zeros(count),
    size: zeros(count),
    angle: zeros(count),
    length: zeros(count),
    // 1 where a point takes the accent, 0 where it takes the ink.
    tint: zeros(count),
    turns: false,
    // Milliseconds between steps: no quicker than the eye needs for the
    // pace of the thing, and never under 33.
    interval: 33,
    warm: 0
  };
}

// Fireflies: pulse-coupled oscillators, after Mirollo and Strogatz (1990).
// Each one has its own clock and flashes when it runs out; a flash it sees
// pushes its clock a little forward. Nobody keeps time for the swarm, yet
// neighbours fall into step and light rolls across it.
function fireflies(width, height, unit, random) {
  var PERIOD = 2600;
  var REACH = 112 * unit;
  var NUDGE = 0.085;
  var DRIFT = 0.2 * unit;
  var sim = base(countFor(width, height, unit, 5400, 70, 260));
  var count = sim.count;
  var vx = zeros(count), vy = zeros(count);
  var phase = zeros(count), light = zeros(count);
  var flashed = [];
  var i;
  for (i = 0; i < count; i++) {
    sim.x[i] = random() * width;
    sim.y[i] = random() * height;
    var a = random() * Math.PI * 2;
    vx[i] = Math.cos(a) * DRIFT * 0.5;
    vy[i] = Math.sin(a) * DRIFT * 0.5;
    phase[i] = random();
    sim.size[i] = (1.4 + random() * 0.8) * unit;
    sim.alpha[i] = 0.4;
    sim.tint[i] = 1;
  }

  function flash(index) {
    phase[index] = 0;
    light[index] = 1;
    flashed.push(index);
  }

  // They barely move, so twenty steps a second is as smooth as sixty.
  sim.interval = 50;
  sim.warm = 420;
  sim.step = function(dt) {
    dt = Math.min(dt, 100);
    var k = dt / 16.7;
    var fade = Math.pow(0.93, k);
    for (var i = 0; i < count; i++) {
      vx[i] += (random() - 0.5) * 0.02 * unit * k;
      vy[i] += (random() - 0.5) * 0.02 * unit * k;
      var speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
      if (speed > DRIFT) { vx[i] *= DRIFT / speed; vy[i] *= DRIFT / speed; }
      sim.x[i] = (sim.x[i] + vx[i] * k + width) % width;
      sim.y[i] = (sim.y[i] + vy[i] * k + height) % height;
      light[i] *= fade;
      phase[i] += dt / PERIOD;
      if (phase[i] >= 1) flash(i);
    }
    // Each flash nudges the clocks around it, which can set off more in turn.
    var reach = REACH * REACH;
    while (flashed.length) {
      var from = flashed.pop();
      var fx = sim.x[from], fy = sim.y[from];
      for (var j = 0; j < count; j++) {
        if (j === from || light[j] > 0.5) continue;
        var dx = sim.x[j] - fx, dy = sim.y[j] - fy;
        if (dx * dx + dy * dy > reach) continue;
        phase[j] += NUDGE;
        if (phase[j] >= 1) flash(j);
      }
    }
    for (var n = 0; n < count; n++) {
      var l = light[n] > 0.03 ? light[n] : 0;
      sim.glow[n] = l;
      sim.alpha[n] = 0.4 + 0.55 * l;
    }
  };
  return sim;
}

// Flocking, after Craig Reynolds's "boids" (1986). Each bird sees only its
// near neighbours and does three things: keeps its distance, matches their
// heading, and drifts toward their centre. Slowed here to the pace of
// starlings a long way off.
function flock(width, height, unit, random) {
  var SIGHT = 130 * unit;
  var NEAR = 34 * unit;
  var MAX = 0.95 * unit;
  var MIN = 0.55 * unit;
  var sim = base(countFor(width, height, unit, 7000, 60, 150));
  var count = sim.count;
  var vx = zeros(count), vy = zeros(count);
  var i;
  for (i = 0; i < count; i++) {
    sim.x[i] = random() * width;
    sim.y[i] = random() * height;
    var a = random() * Math.PI * 2;
    vx[i] = Math.cos(a) * MIN * 1.3;
    vy[i] = Math.sin(a) * MIN * 1.3;
    sim.size[i] = (i % 2 ? 0.8 : 0.65) * unit;
    sim.length[i] = (i % 2 ? 8 : 6.5) * unit;
    sim.alpha[i] = i % 2 ? 0.72 : 0.38;
    sim.tint[i] = 1;
  }

  // Birds are sorted into a coarse grid so each one only checks nearby cells.
  var gc = Math.max(1, Math.ceil(width / SIGHT));
  var gr = Math.max(1, Math.ceil(height / SIGHT));
  var start = zeros(gc * gr + 1);
  var fill = zeros(gc * gr);
  var order = zeros(count);
  var cellOf = zeros(count);

  sim.turns = true;
  sim.warm = 260;
  sim.step = function(dt) {
    var k = Math.min(2, dt / 16.7);
    var x = sim.x, y = sim.y;
    var i, c;
    for (c = 0; c <= gc * gr; c++) start[c] = 0;
    for (i = 0; i < count; i++) {
      c = Math.min(gc - 1, Math.floor(x[i] / SIGHT)) + Math.min(gr - 1, Math.floor(y[i] / SIGHT)) * gc;
      cellOf[i] = c;
      start[c + 1]++;
    }
    for (c = 0; c < gc * gr; c++) { start[c + 1] += start[c]; fill[c] = start[c]; }
    for (i = 0; i < count; i++) order[fill[cellOf[i]]++] = i;

    for (i = 0; i < count; i++) {
      var cx = cellOf[i] % gc, cy = Math.floor(cellOf[i] / gc);
      var n = 0, mx = 0, my = 0, ax = 0, ay = 0, sx = 0, sy = 0;
      for (var oy = -1; oy <= 1; oy++) {
        var ry = cy + oy;
        if (ry < 0 || ry >= gr) continue;
        for (var ox = -1; ox <= 1; ox++) {
          var rx = cx + ox;
          if (rx < 0 || rx >= gc) continue;
          var cell = rx + ry * gc;
          for (var p = start[cell]; p < start[cell + 1]; p++) {
            var j = order[p];
            if (j === i) continue;
            var dx = x[j] - x[i], dy = y[j] - y[i];
            var d2 = dx * dx + dy * dy;
            if (d2 > SIGHT * SIGHT || d2 === 0) continue;
            n++;
            mx += dx; my += dy;
            ax += vx[j]; ay += vy[j];
            if (d2 < NEAR * NEAR) {
              var d = Math.sqrt(d2);
              var push = (NEAR - d) / NEAR / d;
              sx -= dx * push; sy -= dy * push;
            }
          }
        }
      }
      if (n) {
        vx[i] += ((mx / n) * 0.00022 + (ax / n - vx[i]) * 0.045 + sx * 0.07 * unit) * k;
        vy[i] += ((my / n) * 0.00022 + (ay / n - vy[i]) * 0.045 + sy * 0.07 * unit) * k;
      }
      // A little restlessness keeps flocks from settling into a fixed shape.
      vx[i] += (random() - 0.5) * 0.028 * unit * k;
      vy[i] += (random() - 0.5) * 0.028 * unit * k;
      var speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]) || 1;
      if (speed > MAX) { vx[i] = vx[i] / speed * MAX; vy[i] = vy[i] / speed * MAX; }
      else if (speed < MIN) { vx[i] = vx[i] / speed * MIN; vy[i] = vy[i] / speed * MIN; }
    }
    for (i = 0; i < count; i++) {
      x[i] += vx[i] * k;
      y[i] += vy[i] * k;
      if (x[i] < 0) x[i] += width; else if (x[i] >= width) x[i] -= width;
      if (y[i] < 0) y[i] += height; else if (y[i] >= height) y[i] -= height;
      sim.angle[i] = Math.atan2(vy[i], vx[i]) * 57.29578;
    }
  };
  return sim;
}

// Motes: dust in a shaft of light. Not a model of anything living; each mote
// wanders on a heading of its own that turns a little at a time, and rises
// slightly, the near ones larger, brighter and quicker than the far ones.
function motes(width, height, unit, random) {
  var sim = base(countFor(width, height, unit, 6000, 80, 200));
  var count = sim.count;
  var depth = zeros(count), beat = zeros(count), rate = zeros(count);
  var heading = zeros(count);
  var clock = 0;
  for (var i = 0; i < count; i++) {
    sim.x[i] = random() * width;
    sim.y[i] = random() * height;
    var z = 0.25 + 0.75 * random() * random();
    depth[i] = z;
    heading[i] = random() * Math.PI * 2;
    beat[i] = random() * Math.PI * 2;
    rate[i] = 0.25 + random() * 0.5;
    sim.size[i] = (0.7 + 1.9 * z) * unit;
    sim.tint[i] = random() < 0.4 ? 1 : 0;
    sim.glow[i] = z > 0.9 ? 0.35 : 0;
  }

  sim.interval = 50;
  sim.warm = 2;
  sim.step = function(dt) {
    var seconds = Math.min(dt, 100) / 1000;
    clock += seconds;
    for (var i = 0; i < count; i++) {
      var z = depth[i];
      heading[i] += (random() - 0.5) * 1.6 * seconds;
      var pace = (4 + 12 * z) * unit * seconds;
      sim.x[i] += Math.cos(heading[i]) * pace;
      sim.y[i] += Math.sin(heading[i]) * pace - 3.5 * z * unit * seconds;
      if (sim.x[i] < 0) sim.x[i] += width; else if (sim.x[i] >= width) sim.x[i] -= width;
      if (sim.y[i] < 0) sim.y[i] += height; else if (sim.y[i] >= height) sim.y[i] -= height;
      sim.alpha[i] = (0.14 + 0.5 * z) * (0.72 + 0.28 * Math.sin(beat[i] + clock * rate[i]));
    }
  };
  return sim;
}

// A simulation for a field of this size, already some way into its life so
// the first frame shown is not the random scatter it started from.
function create(index, width, height, unit, seed) {
  var kind = SIMS[simIndex(index)].key;
  var random = rng(seed);
  var w = Math.max(1, width), h = Math.max(1, height), u = Math.max(0.5, unit || 1);
  var sim = kind === "flock" ? flock(w, h, u, random) : (kind === "motes" ? motes(w, h, u, random) : fireflies(w, h, u, random));
  sim.kind = kind;
  for (var i = 0; i < sim.warm; i++) sim.step(33);
  return sim;
}
