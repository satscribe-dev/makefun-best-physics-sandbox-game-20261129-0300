# Tumbleworks — Physics Sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/satscribe-dev/makefun-best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/satscribe-dev/makefun-best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)


A browser physics sandbox game, built from scratch: a custom verlet
rigid-body engine (balls, boxes, ropes) plus a falling-sand particle layer
(sand, water, fire, smoke) on the same canvas. No libraries, no network,
no build step — plain static files under `game/`.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). Pick a tool, then click or drag on the canvas.

- **Tools (keys 1–8):** Ball, Box, Rope, Sand, Water, Fire, Bomb, Eraser.
  - Ball: click to drop a ball; drag to make it bigger and throw it.
  - Box: drag out a crate. Rope: drag from an anchor point to hang a rope.
  - Sand / Water / Fire: paint while dragging. Bomb: click to detonate.
  - Eraser: drag to wipe bodies and particles away.
- **Gravity:** strength slider (0–2x) plus direction buttons (down, up,
  left, right). The whole simulation — bodies and particles — follows it.
- **Pause (Space)** freezes the sim; **Step** advances one frame while
  paused. **Clear (C)** wipes the scene.
- **Presets:** Domino Run, Tower Siege, and Bridge — one click builds a
  scene that plays itself. A preset also loads automatically, so the game
  is alive the moment it opens.

## Determinism

The simulation runs on a fixed 1/60 s timestep with a seeded RNG
(mulberry32, seed `20261129` unless `?seed=` says otherwise), so the same
inputs always give the same scene. `?scene=domino|tower|bridge` picks the
opening preset for screenshots.

## Layout

- `main.ts` — the entry program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` (Node 22, stdlib only).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/index.html`, `game/style.css` — page and toolbar.
- `game/src/` — one job per file: `config`, `random`, `verlet`,
  `materials`, `world`, `tools`, `presets`, `render`, `input`, `main`.
- `screenshots/` — real renders of the game running in a browser.

## Entry

`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
