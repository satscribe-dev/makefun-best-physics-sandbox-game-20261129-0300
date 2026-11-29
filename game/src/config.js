// Tumbleworks configuration: world size, physics constants, palette, tools.
export const WORLD_W = 960;
export const WORLD_H = 540;
export const CELL = 6;
export const GRID_W = WORLD_W / CELL; // 160
export const GRID_H = WORLD_H / CELL; // 90
export const DT = 1 / 60;
export const BASE_GRAVITY = 0.5; // px per step squared at strength 1
export const DEFAULT_SEED = 20261129;
export const SOLVER_ITERATIONS = 8; // tall stacks need the convergence; still cheap at 60fps
export const MAX_PARTICLES = 700; // verlet particle cap (bodies stop spawning past it)

// Particle materials in the falling-sand grid.
export const MATERIAL = { EMPTY: 0, SAND: 1, WATER: 2, FIRE: 3, SMOKE: 4 };

export const BALL_COLORS = [
  '#e74c3c', '#3498db', '#2ecc71', '#f1c40f',
  '#9b59b6', '#e67e22', '#1abc9c', '#ec87bf',
];
export const BOX_COLOR = '#c98f4e';
export const BOX_COLOR_ALT = '#b07a3e';
export const STATIC_COLOR = '#5a6b84';
export const ROPE_COLOR = '#d8d3c3';

export const TOOLS = [
  { id: 'ball', key: '1', name: 'Ball' },
  { id: 'box', key: '2', name: 'Box' },
  { id: 'rope', key: '3', name: 'Rope' },
  { id: 'sand', key: '4', name: 'Sand' },
  { id: 'water', key: '5', name: 'Water' },
  { id: 'fire', key: '6', name: 'Fire' },
  { id: 'bomb', key: '7', name: 'Bomb' },
  { id: 'eraser', key: '8', name: 'Eraser' },
];

export const SCENES = ['domino', 'tower', 'bridge'];
export const SHOT_TO_SCENE = { start: 'domino', play: 'tower', end: 'bridge' };
