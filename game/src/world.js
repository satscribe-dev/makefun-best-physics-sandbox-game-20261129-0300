// The world: verlet bodies plus the particle grid, stepped together.
// Gravity is one vector for both layers; bodies plow through grid
// particles, so a ball dropped on a sand pile digs through it.
import {
  BASE_GRAVITY,
  WORLD_W,
  WORLD_H,
  SOLVER_ITERATIONS,
  MAX_PARTICLES,
  MATERIAL,
} from './config.js';
import {
  integrateParticle,
  solveConstraint,
  collideWalls,
  collideParticles,
  collideBoxEdges,
} from './verlet.js';
import { Grid, stepGrid } from './materials.js';
import { rangeInt } from './random.js';

export class World {
  constructor(rng) {
    this.rng = rng;
    this.bodies = [];
    this.grid = new Grid();
    this.gravityDir = { x: 0, y: 1 };
    this.gravityStrength = 1;
    this.stepCount = 0;
    this.shake = 0;
    this.flash = 0;
  }

  get gravity() {
    return {
      x: this.gravityDir.x * BASE_GRAVITY * this.gravityStrength,
      y: this.gravityDir.y * BASE_GRAVITY * this.gravityStrength,
    };
  }

  setGravityDir(x, y) {
    this.gravityDir = { x, y };
  }

  setGravityStrength(s) {
    this.gravityStrength = s;
  }

  particleCount() {
    let n = 0;
    for (const b of this.bodies) n += b.parts.length;
    return n;
  }

  addBody(body) {
    if (this.particleCount() + body.parts.length > MAX_PARTICLES) return false;
    this.bodies.push(body);
    return true;
  }

  clear() {
    this.bodies = [];
    this.grid.clear();
    this.shake = 0;
    this.flash = 0;
  }

  // A bomb: shove bodies away, blast the grid open, light a fire burst.
  explode(x, y) {
    const R = 150;
    for (const b of this.bodies) {
      for (const p of b.parts) {
        if (p.pinned) continue;
        const dx = p.x - x;
        const dy = p.y - y;
        const d = Math.hypot(dx, dy);
        if (d > R || d === 0) continue;
        const push = (1 - d / R) * 14;
        p.kick((dx / d) * push, (dy / d) * push);
      }
    }
    this.grid.clearCircle(x, y, 64);
    for (let k = 0; k < 14; k++) {
      const a = this.rng() * Math.PI * 2;
      const r = this.rng() * 42;
      this.grid.paintCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, 7, MATERIAL.FIRE, this.rng);
    }
    for (let k = 0; k < 8; k++) {
      const a = this.rng() * Math.PI * 2;
      const r = this.rng() * 50;
      this.grid.paintCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, 7, MATERIAL.SMOKE, this.rng);
    }
    this.shake = 14;
    this.flash = 1;
  }

  step() {
    const g = this.gravity;
    const all = [];
    for (const b of this.bodies) {
      for (const p of b.parts) all.push(p);
    }
    for (const p of all) integrateParticle(p, g.x, g.y);
    for (let it = 0; it < SOLVER_ITERATIONS; it++) {
      for (const b of this.bodies) {
        for (const c of b.cons) solveConstraint(c);
      }
      collideParticles(this.bodies);
      collideBoxEdges(this.bodies);
    }
    let maxImpact = 0;
    for (const b of this.bodies) {
      for (const p of b.parts) {
        // A hard landing jolts the view (shake), so weight and impact read
        // true. Threshold 8 px/step: a full-height drop lands at ~20.6, a
        // mid-height drop at ~14.3, a gentle placement at ~1.5, a resting
        // body at ~0.5 — only real landings shake, resting never does.
        const imp = collideWalls(p, 0.3, b.kind === 'box' ? 0.9 : 0);
        if (imp > maxImpact) maxImpact = imp;
      }
    }
    if (maxImpact > 8) this.shake = Math.min(6, this.shake + maxImpact * 0.25);
    // Balls plow through the grid: a ball dropped on sand digs through it.
    // Boxes rest on the grid instead of eating it (their corners would
    // otherwise erase every pile they stand on).
    for (const b of this.bodies) {
      if (b.kind !== 'ball') continue;
      for (const p of b.parts) this.grid.clearCircle(p.x, p.y, p.r + 2);
    }
    stepGrid(this.grid, this.gravityDir, this.rng, this.stepCount, this.gravityStrength > 0);
    this.bodies = this.bodies.filter((b) => !b.dead);
    this.stepCount++;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 0.6);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - 0.08);
  }
}
