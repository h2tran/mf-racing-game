// Cars: arcade physics, the AI drivers, collisions and lap progress.
// One job: move every car one step and say where it is in the race.

import { PHYSICS, DRIVERS } from './config.js';

const TAU = Math.PI * 2;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

export class Car {
  constructor(driver, track, gridSlot) {
    this.driver = driver;
    this.track = track;
    // Grid: two rows behind the line, staggered, player at the back of row 1.
    const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
    const back = 46 + row * 52;
    const p = track.pointAt(0);
    const h = track.heading[0];
    const nx = Math.cos(h + Math.PI / 2), ny = Math.sin(h + Math.PI / 2);
    const lat = (col === 0 ? -22 : 22);
    this.x = p[0] - Math.cos(h) * back + nx * lat;
    this.y = p[1] - Math.sin(h) * back + ny * lat;
    this.heading = h;
    this.speed = 0;
    this.steer = 0;
    this.slip = 0;          // lateral slide, 0 = gripped, 1 = full drift
    this.offTrack = false;
    this.drifting = false;
    this.nearest = 0;
    this.progress = -back;  // px along the loop; lap = floor(progress / length)
    this.lap = 0;
    this.lapStart = 0;
    this.lastLapMs = null;
    this.bestLapMs = null;
    this.totalMs = 0;
    this.finished = false;
    this.finishMs = null;
    this.aiOffset = (gridSlot - 1.5) * 14; // each AI hugs its own line
    this.aiTargetSpeed = driver.topSpeed;
  }

  get lapCount() { return Math.min(3, Math.max(1, Math.floor(this.progress / this.track.length) + 1)); }

  // Drive one fixed step. `ctl` is {throttle 0..1, brake 0..1, steer -1..1}.
  step(dt, ctl, others) {
    if (this.finished) { this.speed = Math.max(0, this.speed - 300 * dt); }
    const P = PHYSICS;
    const top = this.driver.topSpeed * (this.offTrack ? P.offTrackTop : 1);
    if (ctl.throttle > 0) this.speed += this.driver.accel * ctl.throttle * dt;
    if (ctl.brake > 0) this.speed -= P.brake * ctl.brake * dt;
    if (ctl.throttle <= 0 && ctl.brake <= 0) this.speed -= this.speed * 0.35 * dt;
    // Mild linear drag; the top-speed clamp below is what caps the car, so
    // full throttle on a straight really reaches the driver's top speed.
    this.speed -= this.speed * 0.12 * dt;
    if (this.offTrack) this.speed -= this.speed * P.offTrackDrag * dt;
    if (this.speed < -P.reverseTop) this.speed = -P.reverseTop;
    if (this.speed > top) this.speed = Math.max(top, this.speed - 500 * dt);

    // Steering: less authority at speed; hard steering at speed breaks grip.
    const steerAuthority = P.steerMax / (1 + Math.abs(this.speed) * P.steerSpeed / 100);
    const targetSteer = ctl.steer * steerAuthority * (this.speed >= 0 ? 1 : -1);
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * 14);
    const wantDrift = Math.abs(ctl.steer) > 0.72 && Math.abs(this.speed) > P.driftSpeed;
    this.drifting = wantDrift;
    this.slip += ((wantDrift ? 1 : 0) - this.slip) * Math.min(1, dt * (wantDrift ? 6 : 9));
    const grip = 1 - this.slip * (1 - P.driftGrip) * this.driver.grip;
    this.heading += this.steer * this.speed * dt * 0.14 * grip;
    if (this.slip > 0.25) this.speed -= this.speed * this.slip * 0.12 * dt;

    // Move, then resolve car-to-car bumps.
    this.x += Math.cos(this.heading) * this.speed * dt;
    this.y += Math.sin(this.heading) * this.speed * dt;
    for (const o of others) {
      if (o === this) continue;
      const dx = o.x - this.x, dy = o.y - this.y;
      const d = Math.hypot(dx, dy), min = 38;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2, ux = dx / d, uy = dy / d;
        this.x -= ux * push; this.y -= uy * push;
        o.x += ux * push; o.y += uy * push;
        const rel = (this.speed - o.speed) * 0.5;
        this.speed -= rel * P.wallBounce; o.speed += rel * P.wallBounce;
      }
    }

    // Progress along the loop, from the nearest centreline sample.
    const near = this.track.nearest(this.x, this.y, this.nearest);
    this.nearest = near.index;
    this.offTrack = near.dist > this.track.halfWidth + 4;
    let delta = near.index - this._prevIndex;
    if (this._prevIndex === undefined) delta = 0;
    if (delta > this.track.count / 2) delta -= this.track.count;
    if (delta < -this.track.count / 2) delta += this.track.count;
    this._prevIndex = near.index;
    const stepPx = (delta / this.track.count) * this.track.length;
    // Only count forward motion on the road; reversing across the line is not progress.
    if (stepPx > -20) this.progress += stepPx;
  }

  // AI: chase a point ahead on the racing line, braking for the corner after it.
  aiControl(dt, playerProgress) {
    const t = this.track;
    const look = 60 + Math.abs(this.speed) * 0.55;
    const aheadIdx = (this.nearest + Math.round(look / (t.length / t.count))) % t.count;
    const p = t.pointAt(aheadIdx);
    const h = t.heading[aheadIdx];
    const nx = Math.cos(h + Math.PI / 2), ny = Math.sin(h + Math.PI / 2);
    const tx = p[0] + nx * this.aiOffset, ty = p[1] + ny * this.aiOffset;
    const want = Math.atan2(ty - this.y, tx - this.x);
    const steer = Math.max(-1, Math.min(1, angleDiff(want, this.heading) * 2.4));

    // Corner speed: the sharper the turn ahead, the earlier the brake.
    const turn = Math.abs(t.turnAhead(this.nearest, 260));
    let cornerSpeed = this.driver.topSpeed;
    if (turn > 0.25) cornerSpeed = 205;
    else if (turn > 0.14) cornerSpeed = 280;
    else if (turn > 0.07) cornerSpeed = 350;
    // Rubber band: the field stays close for a whole race.
    const gap = playerProgress - this.progress;
    const band = 1 + Math.max(-0.06, Math.min(0.06, gap / 9000));
    cornerSpeed *= band;
    this.aiTargetSpeed = cornerSpeed;
    return {
      throttle: this.speed < cornerSpeed ? 1 : 0,
      brake: this.speed > cornerSpeed + 12 ? 1 : 0,
      steer,
    };
  }
}

export function makeField(track) {
  return DRIVERS.map((d, i) => new Car(d, track, i));
}

// Race order by progress, best first.
export function raceOrder(cars) {
  return [...cars].sort((a, b) => b.progress - a.progress);
}
