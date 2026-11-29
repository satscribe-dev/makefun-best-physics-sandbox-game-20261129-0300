// The three one-click preset scenes. Each builds a structure that plays
// itself: a domino run, a tower under a wrecking ball, and a plank bridge
// over water. A preset also loads automatically when the game opens.
import { makeBall, makeBox, makeRope, makeAnchor, Constraint } from './verlet.js';
import { WORLD_W, WORLD_H, MATERIAL, BOX_COLOR, BOX_COLOR_ALT, STATIC_COLOR } from './config.js';

export const PRESETS = [
  { id: 'domino', name: 'Domino Run' },
  { id: 'tower', name: 'Tower Siege' },
  { id: 'bridge', name: 'Bridge' },
];

export function buildPreset(world, id) {
  world.clear();
  if (id === 'tower') buildTower(world);
  else if (id === 'bridge') buildBridge(world);
  else buildDomino(world);
}

function buildDomino(world) {
  const floor = WORLD_H;
  // A ramp sloping down to the right, and a ball rolling down it into the row.
  world.addBody(makeBox(130, floor - 66, 170, 14, 0.32, { pinned: true, color: STATIC_COLOR }));
  // The ball starts resting on the ramp's high end and rolls down the full
  // slope, picking up speed before it meets the dominoes.
  const ball = makeBall(70, floor - 112, 16, '#e74c3c');
  ball.parts[0].kick(2.0, 0);
  world.addBody(ball);
  // Ten tall, thin standing dominoes, 32px apart: at 28px the cascade
  // ran out of energy (last two only leaned 15deg / 4deg); at 32px each
  // falling domino builds enough speed to topple the next, and all ten
  // fall to a uniform ~57deg. Closer spacing is worse (22px: 4/10).
  for (let i = 0; i < 10; i++) {
    const x = 310 + i * 32;
    world.addBody(makeBox(x, floor - 32, 12, 64, 0, { color: i % 2 ? BOX_COLOR_ALT : BOX_COLOR }));
  }
  // Sand mounds for colour, kept clear of the ball's run-up, and a small
  // water pool at the far right.
  world.grid.paintCircle(48, floor - 8, 36, MATERIAL.SAND, world.rng);
  world.grid.paintCircle(830, floor - 8, 44, MATERIAL.SAND, world.rng);
  world.grid.paintCircle(890, floor - 12, 24, MATERIAL.WATER, world.rng);
}

function buildTower(world) {
  const floor = WORLD_H;
  const cx = 480;
  // A pyramid of crates, five rows, with a 4px gap between neighbours so
  // their corners never coincide and repel each other. Each upper crate's
  // corners rest squarely on the row below: the stack stands on its own
  // until the wrecking ball arrives. (Seven rows collapse under their own
  // weight even with 8 solver iterations; five is the stable height.)
  const s = 36;
  for (let row = 0; row < 5; row++) {
    const n = 5 - row;
    const y = floor - s / 2 - row * s;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * s;
      world.addBody(makeBox(x, y, 32, 32, 0, { color: row % 2 ? BOX_COLOR_ALT : BOX_COLOR }));
    }
  }
  // A crane arm from the left wall with a wrecking ball on a single rigid
  // cable (one segment: a chained rope bleeds the swing away in the
  // solver). The cable hangs from (250,280) so the ball's arc meets the
  // tower's left face at mid-height with speed, instead of sailing over
  // the top. Cable end and ball are 27 apart (ball r 24 + bead r 3):
  // any shorter and their collision radii would fight the attachment
  // and kill the swing.
  world.addBody(makeBox(170, 274, 340, 12, 0, { pinned: true, color: STATIC_COLOR }));
  const rope = makeRope(250, 280, 250, 480, 1);
  world.addBody(rope);
  const ball = makeBall(250, 510, 24, '#e74c3c');
  rope.cons.push(new Constraint(rope.parts[rope.parts.length - 1], ball.parts[0], 27));
  world.addBody(ball);
  ball.parts[0].kick(21, 0); // half the kick is spent dragging the cable bead along
  // A low sand strip under the tower, not a pyramid: the crates sit on it.
  for (let x = 380; x <= 580; x += 22) {
    world.grid.paintCircle(x, floor - 4, 13, MATERIAL.SAND, world.rng);
  }
}

function buildBridge(world) {
  const floor = WORLD_H;
  // Two platforms with a gap between them.
  world.addBody(makeBox(150, floor - 40, 260, 24, 0, { pinned: true, color: STATIC_COLOR }));
  world.addBody(makeBox(810, floor - 40, 260, 24, 0, { pinned: true, color: STATIC_COLOR }));
  // Seven planks chained into a bridge across the gap.
  const planks = [];
  for (let i = 0; i < 7; i++) {
    const x = 330 + i * 46;
    const plank = makeBox(x, floor - 52, 44, 10, 0, { color: i % 2 ? BOX_COLOR_ALT : BOX_COLOR });
    planks.push(plank);
    world.addBody(plank);
  }
  for (let i = 0; i < planks.length - 1; i++) {
    const a = planks[i];
    const b = planks[i + 1];
    a.cons.push(new Constraint(a.parts[1], b.parts[0], 8));
    a.cons.push(new Constraint(a.parts[2], b.parts[3], 8));
  }
  // Anchor both ends of the bridge to the platforms.
  const leftAnchor = makeAnchor(282, floor - 52);
  const rightAnchor = makeAnchor(678, floor - 52);
  world.addBody(leftAnchor);
  world.addBody(rightAnchor);
  planks[0].cons.push(new Constraint(planks[0].parts[0], leftAnchor.parts[0], 26));
  planks[0].cons.push(new Constraint(planks[0].parts[3], leftAnchor.parts[0], 26));
  planks[6].cons.push(new Constraint(planks[6].parts[1], rightAnchor.parts[0], 26));
  planks[6].cons.push(new Constraint(planks[6].parts[2], rightAnchor.parts[0], 26));
  // Three balls roll in from the left platform to test the bridge.
  for (let i = 0; i < 3; i++) {
    const b = makeBall(110 + i * 42, floor - 84, 14, '#e74c3c');
    b.parts[0].kick(1.6 + i * 0.5, 0);
    world.addBody(b);
  }
  // Water waits in the gap below.
  world.grid.paintCircle(480, floor - 6, 96, MATERIAL.WATER, world.rng);
}
