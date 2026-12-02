// Amber Coast Grand Prix — tuning constants, track shape and driver roster.
// One job: every number the game balances on lives here, so a tune is one edit.

export const GAME_NAME = 'Amber Coast Grand Prix';
export const LAPS = 3;
export const TRACK_WIDTH = 96;
export const WORLD = { w: 3000, h: 1900 };

// Closed-loop centreline, clockwise on screen (y down). The loop mixes a fast
// east kink, a long top straight, a tight west hairpin section and a flowing
// south straight, so corners reward braking early and the shape reads at a glance.
export const TRACK_POINTS = [
  [450, 1450], [1250, 1460], [1950, 1400], [2350, 1220], [2500, 900],
  [2380, 600], [2000, 430], [1500, 400], [1050, 430], [700, 600],
  [560, 850], [500, 1150],
];

// Seeded RNG (mulberry32) so staged screenshots and AI races are reproducible.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Four drivers, told apart by colour, silhouette and handling. The player is
// Ember #7: balanced. Rivals trade top speed for grip or acceleration.
export const DRIVERS = [
  { name: 'Ember',  number: 7,  color: '#e8492f', dark: '#8f1d0c', accent: '#ffb03a', topSpeed: 430, accel: 265, grip: 1.00, length: 44, width: 22, spoiler: 'wing' },
  { name: 'Violet', number: 12, color: '#8a5cf6', dark: '#4a2a9e', accent: '#d8c8ff', topSpeed: 445, accel: 240, grip: 0.94, length: 46, width: 21, spoiler: 'wing' },
  { name: 'Teal',   number: 23, color: '#12a5a0', dark: '#065f5c', accent: '#a7f3ef', topSpeed: 415, accel: 285, grip: 1.05, length: 42, width: 23, spoiler: 'duck' },
  { name: 'Gold',   number: 41, color: '#f2b705', dark: '#8a6400', accent: '#fff3c4', topSpeed: 438, accel: 255, grip: 0.97, length: 45, width: 22, spoiler: 'fin' },
];

export const PHYSICS = {
  brake: 540,        // px/s^2
  reverseTop: 130,   // px/s
  drag: 0.22,        // 1/s at full speed
  offTrackDrag: 1.6, // extra drag on grass
  offTrackTop: 0.55, // top-speed factor on grass
  steerMax: 0.085,   // rad per frame at standstill, scaled down with speed
  steerSpeed: 0.30,  // steering authority falloff with speed
  driftSpeed: 265,   // above this, hard steering slides the tail
  driftGrip: 0.86,   // lateral grip kept while drifting
  wallBounce: 0.35,  // speed kept after a car-to-car bump
};

export const VIEW = { width: 1280, height: 800 };
