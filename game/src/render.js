// Rendering: camera, cars, skid marks, dust, speed lines and the HUD.
// One job: draw one frame of the race from the game state, nothing else.

import { VIEW, LAPS } from './config.js';
import { raceOrder } from './cars.js';

function fmtMs(ms) {
  if (ms == null) return '--:--.---';
  const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
  const mm = Math.floor(ms % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.cam = { x: 0, y: 0, zoom: 1 };
    // Persistent skid-mark layer in world space.
    this.skids = document.createElement('canvas');
    this.skids.width = 3000; this.skids.height = 1900;
    this.particles = [];
    this.shake = 0;
  }

  addSkid(car) {
    const g = this.skids.getContext('2d');
    const dx = Math.cos(car.heading + Math.PI / 2), dy = Math.sin(car.heading + Math.PI / 2);
    g.fillStyle = 'rgba(20,20,20,0.35)';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(car.x + dx * s * 8 - Math.cos(car.heading) * 14, car.y + dy * s * 8 - Math.sin(car.heading) * 14, 3.2, 0, Math.PI * 2);
      g.fill();
    }
  }

  addDust(x, y) {
    if (this.particles.length > 220) return;
    this.particles.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.6, r: 5 + Math.random() * 7 });
  }

  updateParticles(dt) {
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // Follow the player, easing the camera; zoom out slightly at speed.
  // Clamped to the world so the frame never shows void past the map edge.
  follow(player, dt) {
    const targetZoom = 0.92 - Math.min(0.16, Math.abs(player.speed) / 2600);
    this.cam.zoom += (targetZoom - this.cam.zoom) * Math.min(1, dt * 2);
    const vw = VIEW.width / this.cam.zoom, vh = VIEW.height / this.cam.zoom;
    const tx = player.x - vw / 2;
    const ty = player.y - vh / 2;
    this.cam.x += (tx - this.cam.x) * Math.min(1, dt * 5);
    this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 5);
    this.cam.x = Math.max(0, Math.min(3000 - vw, this.cam.x));
    this.cam.y = Math.max(0, Math.min(1900 - vh, this.cam.y));
  }

  // Whole-track overview for the title screen.
  overview() {
    this.cam.zoom = 0.42;
    this.cam.x = 1500 - VIEW.width / 2 / 0.42;
    this.cam.y = 950 - VIEW.height / 2 / 0.42;
  }

  frame(state) {
    const { ctx } = this;
    const { cars, player, screen, raceMs, countdown, message } = state;
    ctx.save();
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    if (this.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.86;
    }
    ctx.scale(this.cam.zoom, this.cam.zoom);
    ctx.translate(-this.cam.x, -this.cam.y);

    ctx.drawImage(this.track.staticLayer, 0, 0);
    ctx.drawImage(this.skids, 0, 0);

    // Dust puffs.
    for (const p of this.particles) {
      ctx.fillStyle = `rgba(214,196,150,${Math.max(0, p.life)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.4 - p.life), 0, Math.PI * 2); ctx.fill();
    }

    // Cars, furthest first so overlaps read correctly.
    const order = [...cars].sort((a, b) => (a === player ? 1 : b === player ? -1 : 0));
    for (const car of order) this.drawCar(car);
    ctx.restore();

    if (screen === 'title') this.drawTitle(state);
    else if (screen === 'countdown') { this.drawHud(state); this.drawCountdown(countdown); }
    else if (screen === 'race') this.drawHud(state);
    else if (screen === 'finished') this.drawResults(state);
    if (message) this.drawMessage(message);
  }

  drawCar(car) {
    const { ctx } = this;
    const d = car.driver;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(2, 3, d.length / 2 + 2, d.width / 2 + 2, 0, 0, Math.PI * 2); ctx.fill();
    // Body: a wedge nose, cabin and tail, so each car reads by silhouette.
    ctx.fillStyle = d.dark;
    ctx.beginPath();
    ctx.moveTo(d.length / 2, 0);
    ctx.lineTo(d.length * 0.28, -d.width / 2);
    ctx.lineTo(-d.length / 2, -d.width / 2 + 2);
    ctx.lineTo(-d.length / 2, d.width / 2 - 2);
    ctx.lineTo(d.length * 0.28, d.width / 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.moveTo(d.length / 2 - 2, 0);
    ctx.lineTo(d.length * 0.26, -d.width / 2 + 2);
    ctx.lineTo(-d.length / 2 + 3, -d.width / 2 + 3);
    ctx.lineTo(-d.length / 2 + 3, d.width / 2 - 3);
    ctx.lineTo(d.length * 0.26, d.width / 2 - 2);
    ctx.closePath(); ctx.fill();
    // Cabin + windshield.
    ctx.fillStyle = '#1c2430';
    ctx.beginPath();
    ctx.roundRect(-d.length * 0.08, -d.width / 2 + 5, d.length * 0.3, d.width - 10, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,210,255,0.85)';
    ctx.beginPath();
    ctx.roundRect(d.length * 0.14, -d.width / 2 + 6, 6, d.width - 12, 3);
    ctx.fill();
    // Spoiler by type: wing, duck tail or fin.
    ctx.fillStyle = d.dark;
    if (d.spoiler === 'wing') ctx.fillRect(-d.length / 2 - 3, -d.width / 2 - 3, 5, d.width + 6);
    else if (d.spoiler === 'duck') { ctx.beginPath(); ctx.moveTo(-d.length / 2, -d.width / 2); ctx.lineTo(-d.length / 2 - 6, -d.width / 2 - 4); ctx.lineTo(-d.length / 2 - 6, d.width / 2 + 4); ctx.lineTo(-d.length / 2, d.width / 2); ctx.closePath(); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(-d.length * 0.1, 0); ctx.lineTo(-d.length / 2 - 2, -5); ctx.lineTo(-d.length / 2 - 2, 5); ctx.closePath(); ctx.fill(); }
    // Number roundel on the nose.
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(d.length * 0.3, 0, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(d.number), d.length * 0.3, 0.5);
    // Headlights.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(d.length / 2 - 4, -d.width / 2 + 3, 3, 4);
    ctx.fillRect(d.length / 2 - 4, d.width / 2 - 7, 3, 4);
    ctx.restore();
  }

  drawHud(state) {
    const { ctx } = this;
    const { player, cars, raceMs } = state;
    const order = raceOrder(cars);
    const pos = order.indexOf(player) + 1;
    ctx.textBaseline = 'alphabetic';
    // Top bar: lap, position, time — kept off the road.
    ctx.fillStyle = 'rgba(12,16,22,0.72)';
    ctx.beginPath(); ctx.roundRect(16, 14, 300, 64, 10); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(player.lapCount, LAPS)}/${LAPS}`, 30, 44);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = pos === 1 ? '#ffd34d' : '#fff';
    ctx.fillText(`P${pos}/4`, 150, 43);
    ctx.fillStyle = '#c8d2dc'; ctx.font = '16px sans-serif';
    ctx.fillText(fmtMs(raceMs), 30, 66);
    ctx.fillStyle = '#c8d2dc'; ctx.font = '14px sans-serif';
    ctx.fillText(`BEST ${fmtMs(player.bestLapMs)}`, 170, 66);

    // Speed readout, big, top right.
    const kmh = Math.round(Math.abs(player.speed) * 0.55);
    ctx.fillStyle = 'rgba(12,16,22,0.72)';
    ctx.beginPath(); ctx.roundRect(VIEW.width - 236, 14, 220, 64, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(String(kmh), VIEW.width - 66, 52);
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 15px sans-serif';
    ctx.fillText('km/h', VIEW.width - 30, 52);
    const frac = Math.abs(player.speed) / player.driver.topSpeed;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(VIEW.width - 220, 62, 188, 6);
    ctx.fillStyle = frac > 0.9 ? '#ff5a3c' : '#37d67a';
    ctx.fillRect(VIEW.width - 220, 62, 188 * Math.min(1, frac), 6);

    // Minimap, bottom right.
    const mw = 210, mh = 132, ox = VIEW.width - mw - 16, oy = VIEW.height - mh - 16;
    ctx.fillStyle = 'rgba(12,16,22,0.72)';
    ctx.beginPath(); ctx.roundRect(ox - 8, oy - 8, mw + 16, mh + 16, 10); ctx.fill();
    ctx.save();
    ctx.translate(ox, oy); ctx.scale(mw / 3000, mh / 1900);
    ctx.strokeStyle = '#8b939e'; ctx.lineWidth = 26; ctx.lineJoin = 'round';
    ctx.beginPath();
    this.track.points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath(); ctx.stroke();
    for (const car of cars) {
      ctx.fillStyle = car.driver.color;
      ctx.beginPath(); ctx.arc(car.x, car.y, car === player ? 34 : 24, 0, Math.PI * 2); ctx.fill();
      if (car === player) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 10; ctx.stroke(); }
    }
    ctx.restore();

    // Controls hint, bottom left, fades after the first lap.
    if (player.lapCount === 1 && raceMs < 20000) {
      ctx.fillStyle = 'rgba(12,16,22,0.6)';
      ctx.beginPath(); ctx.roundRect(16, VIEW.height - 44, 330, 28, 8); ctx.fill();
      ctx.fillStyle = '#dfe6ee'; ctx.font = '14px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('Arrows / WASD drive  •  P pause  •  M mute  •  R restart', 28, VIEW.height - 25);
    }
  }

  drawCountdown(n) {
    const { ctx } = this;
    const cx = VIEW.width / 2, cy = 300;
    for (let i = 0; i < 3; i++) {
      const lit = n >= 3 - i;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(cx - 90 + i * 90, cy, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 4; ctx.stroke();
    }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(n > 0 ? 'GET READY' : 'GO!', cx, cy + 90);
  }

  drawMessage(text) {
    const { ctx } = this;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 12;
    ctx.fillText(text, VIEW.width / 2, 210);
    ctx.shadowBlur = 0;
  }

  drawTitle(state) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(8,12,18,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('AMBER COAST', VIEW.width / 2, 250);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('GRAND PRIX', VIEW.width / 2, 322);
    ctx.fillStyle = '#dfe6ee'; ctx.font = '20px sans-serif';
    ctx.fillText('3 laps  •  4 drivers  •  one sunset coast road', VIEW.width / 2, 372);
    // Driver cards.
    const cards = state.cars;
    cards.forEach((car, i) => {
      const x = VIEW.width / 2 + (i - 1.5) * 210;
      ctx.fillStyle = 'rgba(12,16,22,0.8)';
      ctx.beginPath(); ctx.roundRect(x - 92, 420, 184, 96, 12); ctx.fill();
      ctx.fillStyle = car.driver.color;
      ctx.beginPath(); ctx.arc(x, 462, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`#${car.driver.number}`, x, 468);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 19px sans-serif';
      ctx.fillText(car.driver.name.toUpperCase(), x, 498);
      ctx.fillStyle = car === state.player ? '#ffd34d' : '#9fb0c0';
      ctx.font = '14px sans-serif';
      ctx.fillText(car === state.player ? 'YOU' : `${Math.round(car.driver.topSpeed * 0.55)} km/h top`, x, 520);
    });
    ctx.fillStyle = '#fff'; ctx.font = 'bold 24px sans-serif';
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) ctx.fillText('Press ENTER or click to race', VIEW.width / 2, 600);
    ctx.fillStyle = '#9fb0c0'; ctx.font = '16px sans-serif';
    ctx.fillText('Arrows / WASD to drive — brake early for the west hairpins', VIEW.width / 2, 640);
  }

  drawResults(state) {
    const { ctx } = this;
    const order = raceOrder(state.cars);
    ctx.fillStyle = 'rgba(8,12,18,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 46px sans-serif';
    ctx.fillText('RACE COMPLETE', VIEW.width / 2, 150);
    const w = 640, x0 = VIEW.width / 2 - w / 2;
    order.forEach((car, i) => {
      const y = 210 + i * 74;
      const isPlayer = car === state.player;
      ctx.fillStyle = isPlayer ? 'rgba(255,211,77,0.22)' : 'rgba(12,16,22,0.75)';
      ctx.beginPath(); ctx.roundRect(x0, y, w, 62, 10); ctx.fill();
      ctx.fillStyle = i === 0 ? '#ffd34d' : '#fff';
      ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}`, x0 + 22, y + 41);
      ctx.fillStyle = car.driver.color;
      ctx.beginPath(); ctx.arc(x0 + 90, y + 31, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif';
      ctx.fillText(`${car.driver.name}  #${car.driver.number}${isPlayer ? '  — YOU' : ''}`, x0 + 118, y + 39);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#dfe6ee'; ctx.font = '20px sans-serif';
      const gap = i === 0 ? fmtMs(car.finishMs) : `+${((car.finishMs - order[0].finishMs) / 1000).toFixed(1)}s`;
      ctx.fillText(gap, x0 + w - 24, y + 39);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9fb0c0'; ctx.font = '14px sans-serif';
      ctx.fillText(`best lap ${fmtMs(car.bestLapMs)}`, x0 + 118, y + 56);
    });
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) ctx.fillText('Press R to race again', VIEW.width / 2, 540);
  }
}
