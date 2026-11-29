// Tumbleworks bootstrap: read the scene and seed from the URL, build the
// world, wire the toolbar, and run the fixed-timestep game loop.
// ?scene=domino|tower|bridge (or legacy ?shot=start|play|end) picks the
// opening preset; ?seed= picks the RNG seed. The game is alive on load:
// a preset scene is already playing, no click needed.
import { DEFAULT_SEED, SCENES, SHOT_TO_SCENE, TOOLS } from './config.js';
import { makeRng } from './random.js';
import { World } from './world.js';
import { ToolController } from './tools.js';
import { buildPreset, PRESETS } from './presets.js';
import { drawWorld, drawDragPreview, drawBrushPreview } from './render.js';
import { attachInput } from './input.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? DEFAULT_SEED) || DEFAULT_SEED;
const sceneParam = params.get('scene') ?? params.get('shot') ?? 'domino';
const scene = SCENES.includes(sceneParam)
  ? sceneParam
  : (SHOT_TO_SCENE[sceneParam] ?? 'domino');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const rng = makeRng(seed);
const world = new World(rng);
const tools = new ToolController(world);
let paused = false;

const $ = (id) => document.getElementById(id);

function setActiveTool(id) {
  tools.setTool(id);
  for (const t of TOOLS) {
    const btn = $(`tool-${t.id}`);
    if (btn) btn.classList.toggle('active', t.id === id);
  }
}

function setActiveScene(id) {
  for (const p of PRESETS) {
    const btn = $(`preset-${p.id}`);
    if (btn) btn.classList.toggle('active', p.id === id);
  }
}

function setGravityDir(id, x, y) {
  world.setGravityDir(x, y);
  for (const d of ['down', 'up', 'left', 'right']) {
    const btn = $(`grav-${d}`);
    if (btn) btn.classList.toggle('active', d === id);
  }
  updateStats();
}

function setPaused(v) {
  paused = v;
  const btn = $('btn-pause');
  if (btn) btn.textContent = paused ? 'Resume' : 'Pause';
}

function updateStats() {
  const bodies = $('stat-bodies');
  if (bodies) bodies.textContent = `${world.bodies.length} bodies`;
  const parts = $('stat-particles');
  if (parts) parts.textContent = `${world.grid.count()} particles`;
  const grav = $('stat-gravity');
  if (grav) {
    const dir = world.gravityDir.y === 1 ? '↓' : world.gravityDir.y === -1 ? '↑' : world.gravityDir.x === 1 ? '→' : '←';
    grav.textContent = `gravity ${dir} ${world.gravityStrength.toFixed(1)}×`;
  }
}

function loadScene(id) {
  buildPreset(world, id);
  setActiveScene(id);
  updateStats();
}

// ---- toolbar wiring ----
for (const t of TOOLS) {
  const btn = $(`tool-${t.id}`);
  if (btn) btn.addEventListener('click', () => setActiveTool(t.id));
}
for (const p of PRESETS) {
  const btn = $(`preset-${p.id}`);
  if (btn) btn.addEventListener('click', () => loadScene(p.id));
}
const gravDirs = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
for (const [id, [x, y]] of Object.entries(gravDirs)) {
  const btn = $(`grav-${id}`);
  if (btn) btn.addEventListener('click', () => setGravityDir(id, x, y));
}
const strength = $('gravity-strength');
if (strength) {
  strength.addEventListener('input', () => {
    world.setGravityStrength(parseFloat(strength.value));
    const label = $('gravity-value');
    if (label) label.textContent = `${world.gravityStrength.toFixed(1)}×`;
    updateStats();
  });
}
const pauseBtn = $('btn-pause');
if (pauseBtn) pauseBtn.addEventListener('click', () => setPaused(!paused));
const stepBtn = $('btn-step');
if (stepBtn) {
  stepBtn.addEventListener('click', () => {
    if (paused) {
      world.step();
      drawWorld(ctx, world);
      updateStats();
    }
  });
}
const clearBtn = $('btn-clear');
if (clearBtn) {
  clearBtn.addEventListener('click', () => {
    world.clear();
    updateStats();
  });
}

// ---- input ----
attachInput(canvas, {
  down: (x, y) => tools.pointerDown(x, y),
  move: (x, y) => tools.pointerMove(x, y),
  up: (x, y) => tools.pointerUp(x, y),
  leave: () => tools.pointerLeave(),
  key: (k) => {
    const tool = TOOLS.find((t) => t.key === k);
    if (tool) {
      setActiveTool(tool.id);
      return;
    }
    if (k === ' ') {
      setPaused(!paused);
    } else if (k === 'c' || k === 'C') {
      world.clear();
      updateStats();
    } else if (k === 's' || k === 'S') {
      if (paused) {
        world.step();
        drawWorld(ctx, world);
        updateStats();
      }
    }
  },
});

// ---- the loop: fixed 1/60 s steps, render every frame ----
loadScene(scene);
// ?ff=<steps> fast-forwards the simulation before the first paint, so a
// screenshot URL captures the scene mid-action deterministically.
const ff = Math.min(600, Math.max(0, Number(params.get('ff') ?? 0) || 0));
for (let i = 0; i < ff; i++) world.step();
setActiveTool('ball');
updateStats();

let last = performance.now();
let acc = 0;
let frames = 0;
let lastFpsAt = last;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (!paused) {
    acc += dt;
    let n = 0;
    while (acc >= 1 / 60 && n < 5) {
      world.step();
      acc -= 1 / 60;
      n++;
    }
    if (n === 5) acc = 0;
  }
  drawWorld(ctx, world);
  drawDragPreview(ctx, tools);
  drawBrushPreview(ctx, tools);
  frames++;
  if (now - lastFpsAt >= 500) {
    const fps = $('stat-fps');
    if (fps) fps.textContent = `${Math.round((frames * 1000) / (now - lastFpsAt))} fps`;
    frames = 0;
    lastFpsAt = now;
    updateStats();
  }
}

requestAnimationFrame(frame);
