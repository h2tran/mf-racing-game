// Amber Coast Grand Prix — game loop and state machine.
// One job: own the screens (title / countdown / race / finished), step the
// cars, and hand the renderer one frame at a time.

import { VIEW, LAPS, makeRng } from './config.js';
import { Track } from './track.js';
import { makeField, raceOrder } from './cars.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { stageShot } from './shots.js';

const DT = 1 / 60;

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.track = new Track();
    this.renderer = new Renderer(canvas, this.track);
    this.sound = new SoundBank();
    this.screen = 'title';
    this.cars = makeField(this.track);
    this.player = this.cars[0];
    this.raceMs = 0;
    this.countdown = 3;
    this.countdownMs = 0;
    this.message = null;
    this.messageUntil = 0;
    this.autoDrive = false;
    this.paused = false;
    this.rng = makeRng(20261202);
    this.input = new Input(canvas, {
      onStart: () => this.pressStart(),
      onRestart: () => { if (this.screen === 'finished' || this.screen === 'race') this.resetToTitle(); },
      onPause: () => { if (this.screen === 'race') this.paused = !this.paused; },
      onMute: () => this.sound.toggleMute(),
    });
    this.renderer.overview();
    const params = new URLSearchParams(location.search);
    const shot = params.get('shot');
    if (shot) {
      // Staged render for screenshots: same code, fast-forwarded.
      this.sound.muted = true;
      stageShot(this, shot);
      this.renderer.follow(this.player, 1);
    }
    window.Game = this; // play-test handle: read state, never required to play
  }

  pressStart() {
    this.sound.unlock();
    if (this.screen === 'title') this.startRace();
    else if (this.screen === 'finished') this.resetToTitle();
  }

  resetToTitle() {
    this.cars = makeField(this.track);
    this.player = this.cars[0];
    this.screen = 'title';
    this.raceMs = 0;
    this.message = null;
    this.renderer.overview();
    this.renderer.skids.getContext('2d').clearRect(0, 0, 3000, 1900);
  }

  startRace() {
    this.cars = makeField(this.track);
    this.player = this.cars[0];
    this.screen = 'countdown';
    this.countdown = 3;
    this.countdownMs = 0;
    this.raceMs = 0;
    this.autoDrive = this.autoDrive; // stays on for staged shots
    this.renderer.skids.getContext('2d').clearRect(0, 0, 3000, 1900);
    this.renderer.follow(this.player, 1);
  }

  showMessage(text, ms = 1600) {
    this.message = text;
    this.messageUntil = this.raceMs + ms;
  }

  // One fixed step. `auto` drives the player car with its AI (staged shots).
  tick(dt, auto = false) {
    if (this.screen === 'countdown') {
      if (!this.freezeCountdown) this.countdownMs += dt * 1000;
      const step = Math.floor(this.countdownMs / 900);
      const n = 3 - step;
      if (n !== this.countdown && n >= 0) {
        this.countdown = n;
        if (!this.sound.muted) this.sound.countdownTick(n);
      }
      if (this.countdownMs >= 2700) {
        this.screen = 'race';
        this.raceMs = 0;
        this.cars.forEach((c) => { c.lapStart = 0; });
        this.showMessage('GO!');
        if (!this.sound.muted) this.sound.countdownTick(0);
      }
      return;
    }
    if (this.screen !== 'race') return;
    this.raceMs += dt * 1000;
    if (this.message && this.raceMs > this.messageUntil) this.message = null;

    const playerCtl = auto || this.autoDrive
      ? this.player.aiControl(dt, this.player.progress)
      : this.input.control();
    const order = raceOrder(this.cars);
    for (const car of this.cars) {
      const ctl = car === this.player ? playerCtl : car.aiControl(dt, this.player.progress);
      car.step(dt, ctl, this.cars);
      if (car.drifting) this.renderer.addSkid(car);
      if (car.offTrack && Math.abs(car.speed) > 120) {
        this.renderer.addDust(car.x, car.y);
        if (car === this.player) this.renderer.shake = Math.max(this.renderer.shake, 3);
      }
      // Lap bookkeeping off accumulated progress.
      const lapNow = Math.floor(car.progress / this.track.length);
      if (lapNow > car.lap) {
        car.lap = lapNow;
        const lapMs = this.raceMs - car.lapStart;
        car.lastLapMs = lapMs;
        if (car.bestLapMs == null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lapStart = this.raceMs;
        if (car === this.player) {
          if (lapNow === LAPS - 1) this.showMessage('FINAL LAP');
          else if (lapNow < LAPS) this.showMessage(`LAP ${lapNow + 1}`);
        }
      }
      if (!car.finished && car.progress >= LAPS * this.track.length) {
        car.finished = true;
        car.finishMs = this.raceMs;
        if (car === this.player) {
          this.showMessage(order.indexOf(car) === 0 ? 'YOU WIN!' : `P${order.indexOf(car) + 1} — FINISH`, 2600);
          this.sound.fanfare();
        }
      }
    }
    if (this.cars.every((c) => c.finished)) {
      this.screen = 'finished';
      this.sound.setEngine(0, false);
      this.sound.setSkid(false);
      return;
    }
    this.renderer.updateParticles(dt);
    this.renderer.follow(this.player, dt);
    const frac = Math.abs(this.player.speed) / this.player.driver.topSpeed;
    this.sound.setEngine(frac, true);
    this.sound.setSkid(this.player.drifting);
  }

  loop = () => {
    if (!this.paused) this.tick(DT);
    this.renderer.frame(this);
    requestAnimationFrame(this.loop);
  };
}

const canvas = document.getElementById('game');
function fit() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', fit);
fit();
const game = new Game(canvas);
game.loop();
