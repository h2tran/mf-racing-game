// Input: keyboard (arrows / WASD), mouse and touch.
// One job: turn physical input into a single control state the loop reads.

export class Input {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.hooks = hooks; // {onStart, onRestart, onPause, onMute}
    this.touch = { active: false, x: 0, steer: 0, throttle: 0 };
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Enter' || e.code === 'Space') this.hooks.onStart?.();
      if (e.code === 'KeyR') this.hooks.onRestart?.();
      if (e.code === 'KeyP') this.hooks.onPause?.();
      if (e.code === 'KeyM') this.hooks.onMute?.();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (e) => {
      this.hooks.onStart?.();
      this.touch.active = true;
      this.touch.x = e.clientX;
      this.touch.steer = 0; this.touch.throttle = 1;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.touch.active) return;
      this.touch.steer = Math.max(-1, Math.min(1, (e.clientX - this.touch.x) / 160));
    });
    const endTouch = () => { this.touch.active = false; this.touch.steer = 0; this.touch.throttle = 0; };
    canvas.addEventListener('pointerup', endTouch);
    canvas.addEventListener('pointercancel', endTouch);
  }

  // {throttle 0..1, brake 0..1, steer -1..1} for the player car.
  control() {
    const k = this.keys;
    const up = k.has('ArrowUp') || k.has('KeyW');
    const down = k.has('ArrowDown') || k.has('KeyS');
    const left = k.has('ArrowLeft') || k.has('KeyA');
    const right = k.has('ArrowRight') || k.has('KeyD');
    return {
      throttle: (up ? 1 : 0) + (this.touch.active ? this.touch.throttle : 0) > 0 ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0) + this.touch.steer,
    };
  }

  get anyKey() { return this.keys.size > 0; }
}
