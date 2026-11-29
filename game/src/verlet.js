// Verlet rigid bodies: particles, distance constraints, collisions.
// A ball is one particle with a radius; a box is four corner particles
// held by six constraints; a rope is a chain of particles, pinned at one
// end. Everything moves by verlet integration at a fixed timestep.
import { WORLD_W, WORLD_H } from './config.js';

export class Particle {
  constructor(x, y, r = 4, pinned = false) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.r = r;
    this.pinned = pinned;
  }
  // Give the particle a velocity (px, py are the previous position).
  kick(vx, vy) {
    this.px = this.x - vx;
    this.py = this.y - vy;
  }
}

export class Constraint {
  constructor(a, b, rest = null) {
    this.a = a;
    this.b = b;
    this.rest = rest ?? Math.hypot(a.x - b.x, a.y - b.y);
  }
}

export class Body {
  constructor(kind, parts, cons, opts = {}) {
    this.kind = kind;
    this.parts = parts;
    this.cons = cons;
    this.color = opts.color ?? '#e0e0e0';
    this.w = opts.w ?? 0;
    this.h = opts.h ?? 0;
    this.dead = false;
  }
}

export function makeBall(x, y, r, color) {
  return new Body('ball', [new Particle(x, y, r)], [], { color });
}

export function makeAnchor(x, y) {
  return new Body('static', [new Particle(x, y, 3, true)], [], { color: '#5a6b84' });
}

export function makeBox(x, y, w, h, angle = 0, opts = {}) {
  const hw = w / 2;
  const hh = h / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pinned = !!opts.pinned;
  const corner = (lx, ly) =>
    new Particle(x + lx * cos - ly * sin, y + lx * sin + ly * cos, 2, pinned);
  const p = [corner(-hw, -hh), corner(hw, -hh), corner(hw, hh), corner(-hw, hh)];
  const cons = [
    new Constraint(p[0], p[1]),
    new Constraint(p[1], p[2]),
    new Constraint(p[2], p[3]),
    new Constraint(p[3], p[0]),
    new Constraint(p[0], p[2]),
    new Constraint(p[1], p[3]),
  ];
  return new Body(pinned ? 'static' : 'box', p, cons, {
    color: opts.color ?? '#c98f4e',
    w,
    h,
  });
}

export function makeRope(x1, y1, x2, y2, segments = 10) {
  const parts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    parts.push(
      new Particle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 3, i === 0),
    );
  }
  const cons = [];
  for (let i = 0; i < segments; i++) cons.push(new Constraint(parts[i], parts[i + 1]));
  return new Body('rope', parts, cons, { color: '#d8d3c3' });
}

// One verlet step for a particle under acceleration (gx, gy).
export function integrateParticle(p, gx, gy) {
  if (p.pinned) return;
  const vx = (p.x - p.px) * 0.999;
  const vy = (p.y - p.py) * 0.999;
  p.px = p.x;
  p.py = p.y;
  p.x += vx + gx;
  p.y += vy + gy;
}

// Pull two particles back toward their rest distance, weighted by pinned.
export function solveConstraint(c) {
  const dx = c.b.x - c.a.x;
  const dy = c.b.y - c.a.y;
  const d = Math.hypot(dx, dy) || 0.0001;
  const diff = (d - c.rest) / d;
  const wa = c.a.pinned ? 0 : 1;
  const wb = c.b.pinned ? 0 : 1;
  const sum = wa + wb;
  if (sum === 0) return;
  const ox = dx * diff * (wa / sum);
  const oy = dy * diff * (wa / sum);
  const qx = dx * diff * (wb / sum);
  const qy = dy * diff * (wb / sum);
  c.a.x += ox;
  c.a.y += oy;
  c.b.x -= qx;
  c.b.y -= qy;
}

// Keep a particle inside the world, bouncing softly off the walls.
// friction (0..1) damps horizontal speed while the particle rests on the
// floor: boxes grip the ground and topple when shoved, balls roll free.
export function collideWalls(p, bounce = 0.3, friction = 0) {
  if (p.pinned) return;
  if (p.x < p.r) {
    const vx = p.x - p.px;
    p.x = p.r;
    p.px = p.x + vx * bounce;
  } else if (p.x > WORLD_W - p.r) {
    const vx = p.x - p.px;
    p.x = WORLD_W - p.r;
    p.px = p.x + vx * bounce;
  }
  if (p.y < p.r) {
    const vy = p.y - p.py;
    p.y = p.r;
    p.py = p.y + vy * bounce;
  } else if (p.y > WORLD_H - p.r) {
    const vy = p.y - p.py;
    p.y = WORLD_H - p.r;
    p.py = p.y + vy * bounce;
    if (friction > 0) {
      // Pull the position back toward where it was: the corner's travel
      // (and speed) shrink, so a shoved box pivots on its bottom edge
      // and topples instead of sliding. Damping px alone would not stop
      // the solver moving the position.
      const vx = p.x - p.px;
      p.x -= vx * friction;
    }
  }
}

// Circle-vs-box-edge collisions: a particle resting on a box face must
// not fall through it (corner particles alone leave the faces hollow).
// Only the particle moves; the box answers through its own corners and
// constraints.
export function collideBoxEdges(bodies) {
  for (const b of bodies) {
    if (b.kind !== 'box' && b.kind !== 'static') continue;
    const p = b.parts;
    if (p.length < 4) continue; // anchors: a single pinned point, no faces
    const edges = [
      [p[0], p[1]],
      [p[1], p[2]],
      [p[2], p[3]],
      [p[3], p[0]],
    ];
    for (const other of bodies) {
      if (other === b) continue;
      for (const q of other.parts) {
        if (q.pinned) continue;
        for (const [a, c] of edges) {
          const ex = c.x - a.x;
          const ey = c.y - a.y;
          const len2 = ex * ex + ey * ey;
          if (len2 === 0) continue;
          let t = ((q.x - a.x) * ex + (q.y - a.y) * ey) / len2;
          t = Math.max(0, Math.min(1, t));
          const cx = a.x + ex * t;
          const cy = a.y + ey * t;
          const dx = q.x - cx;
          const dy = q.y - cy;
          const d = Math.hypot(dx, dy);
          // A ball is a real circle (its surface is q.r from its centre).
          // A box corner or rope bead is a point: a 3px skin catches a
          // falling corner before it tunnels through the edge, but stays
          // clear of the 4px gaps between neighbouring crates (box
          // corners carry r=5, so q.r+3 would blow every stack apart).
          const min = other.kind === 'ball' ? q.r + 3 : 3;
          if (d >= min || d === 0) continue;
          const nx = dx / d;
          const ny = dy / d;
          // Speed into the edge, before the push.
          const vn = (q.x - q.px) * nx + (q.y - q.py) * ny;
          // Two-sided positional push: the circle moves out, the edge in,
          // so a ball can shove a box instead of just stopping against
          // its face. A pinned edge takes the full push.
          const freeEnds = (a.pinned ? 0 : 1) + (c.pinned ? 0 : 1);
          const qShare = freeEnds === 0 ? 1 : 0.5;
          const push = (min - d) / d;
          q.x += dx * push * qShare;
          q.y += dy * push * qShare;
          if (freeEnds > 0) {
            const ePush = push * 0.5 / freeEnds;
            if (!a.pinned) { a.x -= dx * ePush; a.y -= dy * ePush; }
            if (!c.pinned) { c.x -= dx * ePush; c.y -= dy * ePush; }
          }
          // Velocity: the normal points from the edge to the circle, so a
          // circle driving INTO the edge has vn < 0. A hard ball hit keeps
          // driving (its speed is preserved, so it shoves the box instead
          // of stopping dead against the face). Anything softer lands:
          // its speed into the edge is removed, so a falling crate rests
          // on the edge below instead of tunnelling through it, and a ball
          // rolling on a face keeps rolling instead of sinking into it.
          if (vn < 0) {
            if (other.kind === 'ball' && vn < -2) {
              q.px += dx * push * qShare;
              q.py += dy * push * qShare;
            } else {
              q.px += dx * push * qShare + nx * vn;
              q.py += dy * push * qShare + ny * vn;
            }
          }
        }
      }
    }
  }
}

// Circle-circle collisions between particles of different bodies.
export function collideParticles(bodies) {
  const all = [];
  for (const b of bodies) {
    for (const p of b.parts) all.push({ p, body: b });
  }
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      if (a.body === b.body) continue;
      const dx = b.p.x - a.p.x;
      const dy = b.p.y - a.p.y;
      const min = a.p.r + b.p.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const overlap = (min - d) / d;
      const wa = a.p.pinned ? 0 : 1;
      const wb = b.p.pinned ? 0 : 1;
      const sum = wa + wb;
      if (sum === 0) continue;
      const ox = dx * overlap * 0.5;
      const oy = dy * overlap * 0.5;
      a.p.x -= ox * (2 * wa / sum);
      a.p.y -= oy * (2 * wa / sum);
      b.p.x += ox * (2 * wb / sum);
      b.p.y += oy * (2 * wb / sum);
      // A ball drives through light particles (a box corner, a rope bead)
      // without losing its speed: its previous position moves with the
      // push, so the ball keeps its velocity and the other particle takes
      // the shove. Ball-on-ball keeps the plain bounce.
      if (a.body.kind === 'ball' && b.body.kind !== 'ball') {
        a.p.px -= ox * (2 * wa / sum);
        a.p.py -= oy * (2 * wa / sum);
      }
      if (b.body.kind === 'ball' && a.body.kind !== 'ball') {
        b.p.px += ox * (2 * wb / sum);
        b.p.py += oy * (2 * wb / sum);
      }
    }
  }
}
