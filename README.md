![Amber Coast Grand Prix](https://make.fun/badge/best-racing-game-20261202-2000.svg)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/h2tran/mf-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/h2tran/mf-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Amber Coast Grand Prix

A top-down 2D canvas racing game. You are **Ember #7**, racing three
rivals — Violet, Teal and Gold — for 3 laps around a sunset coast road:
a fast east kink, a long top straight, and tight west hairpins that
reward braking early.

- A track you can recognise from one screenshot, four cars told apart
  by colour, number and silhouette, a lap counter, a speed readout in
  km/h, a live position, and a checkered finish line that ends the race
- Corners with real braking zones, three rivals with different top
  speed / acceleration / grip, and rubber-banding that keeps the field
  close for a whole race
- Countdown lights, drift with skid marks, off-track slowdown and dust,
  speed lines at full throttle, a minimap, best-lap tracking and a
  results table with gaps
- WebAudio synth engine, skid and fanfare sounds (no audio files),
  original art, names and music-free design

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Drive with arrows / WASD (or touch-drag), P pauses, M mutes,
R restarts. No build step, no libraries, no network requests — plain
static files under `game/`, vanilla JavaScript on a 2D canvas.

## Layout

- `game/index.html` — canvas + script tags, nothing external
- `game/src/config.js` — tuning constants, track shape, driver roster
- `game/src/track.js` — track spline, geometry, static scenery layer
- `game/src/cars.js` — car physics, AI drivers, collisions, lap progress
- `game/src/render.js` — camera, cars, skid marks, HUD, results
- `game/src/audio.js` — WebAudio synth SFX
- `game/src/input.js` — keyboard + mouse + touch
- `game/src/shots.js` — staged screenshot states (`?shot=`)
- `game/src/main.js` — game loop and state machine
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`
- `screenshots/` — real renders of the game running in a browser

Entry for the [make.fun racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
MIT licensed.
