// Track geometry: a smooth closed loop from the control points, plus the
// static scenery layer (grass, asphalt, kerbs, start line, trees, stands)
// pre-rendered once so the frame loop only draws cars, marks and the HUD.

import { TRACK_POINTS, TRACK_WIDTH, WORLD, makeRng } from './config.js';

// Catmull-Rom through the control points, sampled into a dense polyline.
function sampleLoop(points, samplesPerSeg = 48) {
  const pts = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i];
    const p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg, t2 = t * t, t3 = t2 * t;
      pts.push([
        0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  return pts;
}

export class Track {
  constructor() {
    this.points = sampleLoop(TRACK_POINTS);
    this.count = this.points.length;
    // Per-sample heading and cumulative length, for progress and AI lookahead.
    this.heading = new Float64Array(this.count);
    this.cum = new Float64Array(this.count + 1);
    for (let i = 0; i < this.count; i++) {
      const a = this.points[(i - 1 + this.count) % this.count];
      const b = this.points[(i + 1) % this.count];
      this.heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const p = this.points[i], q = this.points[(i + 1) % this.count];
      this.cum[i + 1] = this.cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    this.length = this.cum[this.count];
    this.halfWidth = TRACK_WIDTH / 2;
    this.startIndex = 0; // sample 0 sits on the start/finish straight
    this.staticLayer = this.renderStatic();
  }

  pointAt(i) {
    return this.points[((i % this.count) + this.count) % this.count];
  }

  // Nearest centreline sample to (x, y), searched around a hint index.
  nearest(x, y, hint = 0) {
    let best = hint, bestD = Infinity;
    const W = 48;
    for (let k = -W; k <= W; k++) {
      const i = ((hint + k) % this.count + this.count) % this.count;
      const p = this.points[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // Signed lateral offset from the centreline (positive = left of travel).
  lateral(x, y, index) {
    const p = this.points[index];
    const h = this.heading[index];
    return (x - p[0]) * -Math.sin(h) + (y - p[1]) * Math.cos(h);
  }

  // How sharply the road turns ahead of `index`, over `ahead` px: used by AI
  // braking and by the kerb painter to find the corners.
  turnAhead(index, aheadPx) {
    const ahead = this.cum[this.count] ? aheadPx : 0;
    let steps = 0, target = index;
    while (steps < this.count && this.cum[target] - this.cum[index] < ahead) { target = (target + 1) % this.count; steps++; }
    let d = this.heading[target] - this.heading[index];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  renderStatic() {
    const c = document.createElement('canvas');
    c.width = WORLD.w; c.height = WORLD.h;
    const g = c.getContext('2d');
    const rng = makeRng(20261202);

    // Grass with mown patches and a warm coastal tint.
    g.fillStyle = '#5d8a3c'; g.fillRect(0, 0, WORLD.w, WORLD.h);
    for (let i = 0; i < 260; i++) {
      const x = rng() * WORLD.w, y = rng() * WORLD.h, r = 20 + rng() * 70;
      g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      g.beginPath(); g.ellipse(x, y, r, r * 0.6, rng() * Math.PI, 0, Math.PI * 2); g.fill();
    }
    // Sandy coast strip along the east edge.
    g.fillStyle = '#d9c08a';
    g.beginPath();
    g.moveTo(2720, 0); g.lineTo(3000, 0); g.lineTo(3000, 1900); g.lineTo(2700, 1900);
    g.quadraticCurveTo(2800, 950, 2720, 0); g.fill();
    g.fillStyle = '#3f8fbf';
    g.beginPath();
    g.moveTo(2900, 0); g.lineTo(3000, 0); g.lineTo(3000, 1900); g.lineTo(2880, 1900);
    g.quadraticCurveTo(2950, 950, 2900, 0); g.fill();

    // Asphalt ribbon.
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = '#3a3f46'; g.lineWidth = TRACK_WIDTH;
    g.beginPath();
    this.points.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath(); g.stroke();
    // Centre dashes.
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4;
    g.setLineDash([26, 34]);
    g.beginPath();
    this.points.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath(); g.stroke(); g.setLineDash([]);

    // Red/white kerbs on the corners only, painted as a near-continuous band.
    for (let i = 0; i < this.count; i += 1) {
      const turn = this.turnAhead(i, 120);
      if (Math.abs(turn) < 0.22) continue;
      const p = this.points[i];
      const h = this.heading[i];
      const side = turn > 0 ? 1 : -1;
      const nx = Math.cos(h + (side * Math.PI) / 2), ny = Math.sin(h + (side * Math.PI) / 2);
      g.fillStyle = (Math.floor(i / 5) % 2 === 0) ? '#d23b2e' : '#f5f2e8';
      g.beginPath();
      g.arc(p[0] + nx * (this.halfWidth - 4), p[1] + ny * (this.halfWidth - 4), 10, 0, Math.PI * 2);
      g.fill();
    }

    // Checkered start/finish line across the straight at sample 0.
    const s = this.points[0], h0 = this.heading[0];
    const nx = Math.cos(h0 + Math.PI / 2), ny = Math.sin(h0 + Math.PI / 2);
    const cell = 8;
    for (let r = -3; r < 3; r++) {
      for (let col = -6; col < 6; col++) {
        g.fillStyle = (r + col) % 2 === 0 ? '#111' : '#fff';
        const cx = s[0] + nx * col * cell + Math.cos(h0) * r * cell;
        const cy = s[1] + ny * col * cell + Math.sin(h0) * r * cell;
        g.save(); g.translate(cx, cy); g.rotate(h0); g.fillRect(-cell / 2, -cell / 2, cell, cell); g.restore();
      }
    }

    // Trees kept off the asphalt, and a grandstand by the start straight.
    for (let i = 0; i < 90; i++) {
      const x = 60 + rng() * (WORLD.w - 120), y = 60 + rng() * (WORLD.h - 120);
      if (this.nearest(x, y, 0).dist < TRACK_WIDTH) continue;
      if (x > 2660) continue;
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath(); g.ellipse(x + 5, y + 6, 13, 9, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = rng() > 0.4 ? '#2f6b2a' : '#3d7d33';
      g.beginPath(); g.arc(x, y, 12 + rng() * 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.15)';
      g.beginPath(); g.arc(x - 4, y - 4, 5, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#7a4a2b';
    g.fillRect(430, 1560, 420, 46);
    g.fillStyle = '#e8e0c8';
    for (let i = 0; i < 10; i++) g.fillRect(445 + i * 40, 1572, 26, 22);
    g.fillStyle = '#20242a';
    g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
    g.fillText('AMBER COAST', 640, 1552);

    return c;
  }
}
