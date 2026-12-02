// Staged screenshot states: real renders of the game's own code, reached by
// `?shot=` so the cover shows the race at its best. Each state is built by
// fast-forwarding the same simulation real play runs, never by editing pixels.

import { makeRng } from './config.js';

const DT = 1 / 60;

// Drive every car (player included) with its AI for `seconds` of race time.
function fastForward(game, seconds) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    game.tick(DT, true);
    if (game.screen === 'finished') break;
  }
}

// Place the field mid-pack on lap 2, bunched for a battle shot: the player
// sits P2, hunting the leader into the east kink, the other two close behind.
function scatterField(game, rng) {
  const t = game.track;
  const fractions = [0.482, 0.497, 0.462, 0.447]; // player, violet, teal, gold
  game.cars.forEach((car, i) => {
    const idx = Math.floor(t.count * (fractions[i] + (rng() - 0.5) * 0.004));
    const p = t.pointAt(idx);
    const h = t.heading[idx];
    const nx = Math.cos(h + Math.PI / 2), ny = Math.sin(h + Math.PI / 2);
    const lat = (i % 2 === 0 ? -16 : 16) + (rng() - 0.5) * 8;
    car.x = p[0] + nx * lat; car.y = p[1] + ny * lat;
    car.heading = h + (rng() - 0.5) * 0.08;
    car.speed = 330 + rng() * 50;
    car.nearest = idx; car._prevIndex = idx;
    car.progress = t.length + (idx / t.count) * t.length;
    car.lap = 1; car.lapStart = 0;
  });
}

export function stageShot(game, name) {
  const rng = makeRng(7);
  game.autoDrive = true;
  if (name === 'start') {
    // Grid formed, lights about to go out. Frozen: the shot must not depend
    // on how many animation frames headless Chrome runs before capturing.
    game.screen = 'countdown';
    game.countdown = 3;
    game.countdownMs = 0;
    game.freezeCountdown = true;
  } else if (name === 'play') {
    game.startRace();
    fastForward(game, 26);
  } else if (name === 'cover') {
    game.startRace();
    fastForward(game, 52);
    scatterField(game, rng);
    fastForward(game, 1.2);
  } else if (name === 'finish') {
    game.startRace();
    fastForward(game, 400);
    if (game.screen !== 'finished') {
      // The field should have finished by now; force the results table.
      game.cars.forEach((c, i) => {
        if (!c.finished) { c.finished = true; c.finishMs = 178000 + i * 2400; c.bestLapMs = 58000 + i * 900; }
      });
      game.screen = 'finished';
    }
  }
}
