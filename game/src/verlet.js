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
// Returns the floor-impact speed (px/step into the floor, 0 if no floor
// contact): the caller turns a hard landing into a shake, so weight and
// impact read true instead of passing silently.
export function collideWalls(p, bounce = 0.3, friction = 0) {
  if (p.pinned) return 0;
  let impact = 0;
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
    if (vy > 0) impact = vy;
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
  return impact;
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
    // EXP4: snapshot all four edge endpoints ONCE, before any particle is
    // processed against this body. The two-sided push moves the shared
    // endpoints, so the second corner processed against the same edge used
    // to see a moved endpoint and get a smaller push (measured: in the
    // first collision pass the right bottom corner is pushed up 1.875px
    // while the left gets 1.406px — a 0.47px difference that seeds a
    // -0.82deg tilt, which the solver then amplifies until the stack tips
    // off). With the snapshot every particle is pushed from the same edge
    // geometry, so symmetric contacts stay symmetric. The live endpoints
    // still move (the edge still sags); only the push computation is frozen.
    const snaps = edges.map(([a, c]) => [a, c, a.x, a.y, c.x, c.y]);
    for (const other of bodies) {
      if (other === b) continue;
      for (const q of other.parts) {
        if (q.pinned) continue;
        for (const [a, c, sax, say, scx, scy] of snaps) {
          const ex = scx - sax;
          const ey = scy - say;
          const len2 = ex * ex + ey * ey;
          if (len2 === 0) continue;
          // Outward normal of this edge (winding p0->p1->p2->p3, so
          // (ey,-ex) always points out of the box). Used when a corner
          // sits exactly on the edge (d === 0, no closest-point
          // direction exists).
          const elen = Math.sqrt(len2);
          const onx = ey / elen;
          const ony = -ex / elen;
          let t = ((q.x - sax) * ex + (q.y - say) * ey) / len2;
          t = Math.max(0, Math.min(1, t));
          const cx = sax + ex * t;
          const cy = say + ey * t;
          const dx = q.x - cx;
          const dy = q.y - cy;
          const d = Math.hypot(dx, dy);
          // A ball is a real circle (its surface is q.r from its centre).
          // A box corner or rope bead is a point: a 3px skin catches a
          // falling corner before it tunnels through the edge, but stays
          // clear of the 4px gaps between neighbouring crates (box
          // corners carry r=5, so q.r+3 would blow every stack apart).
          const min = other.kind === 'ball' ? q.r + 3 : 3;
          // Separation direction + distance. One case the closest-point
          // push gets wrong: q exactly ON the edge (d === 0, no direction
          // at all — the old code skipped it, so a perfectly stacked
          // crate sank into the crate below and tipped off). Then push
          // it out along the edge's outward normal to the skin distance.
          // (Testing an "inside" branch here backfired: a point above
          // the box counts as inside against the side edges, so it got
          // shoved sideways and the pyramid exploded.)
          let nx;
          let ny;
          let pushDist;
          if (d >= min) continue;
          if (d === 0) {
            nx = onx;
            ny = ony;
            pushDist = min;
          } else {
            nx = dx / d;
            ny = dy / d;
            pushDist = min - d;
          }
          // Speed into the edge, before the push.
          const vn = (q.x - q.px) * nx + (q.y - q.py) * ny;
          // Two-sided positional push: the circle moves out, the edge in,
          // so a ball can shove a box instead of just stopping against
          // its face. A pinned edge takes the full push.
          const freeEnds = (a.pinned ? 0 : 1) + (c.pinned ? 0 : 1);
          const qShare = freeEnds === 0 ? 1 : 0.5;
          q.x += nx * pushDist * qShare;
          q.y += ny * pushDist * qShare;
          if (freeEnds > 0) {
            const ePush = pushDist * 0.5 / freeEnds;
            if (!a.pinned) { a.x -= nx * ePush; a.y -= ny * ePush; }
            if (!c.pinned) { c.x -= nx * ePush; c.y -= ny * ePush; }
          }
          // Velocity: the normal points from the edge to the circle, so a
          // circle driving INTO the edge has vn < 0. How a ball answers
          // depends on the face it hits:
          // - a mostly VERTICAL normal (landing on top of a box, rolling
          //   on a plank): the normal velocity is removed, so the ball
          //   lands and rests. Gravity adds speed every step, so
          //   preserving it here pumped energy into a resting ball
          //   until it launched itself off the box.
          // - a mostly HORIZONTAL normal (hitting a side face): the ball
          //   keeps driving (its speed is preserved, the positional
          //   push shoves the box), so a wrecking ball still demolishes
          //   the tower and a domino ball still tips the row instead of
          //   stopping dead. No extra kick: the kick fired once per
          //   solver iteration (8x/step) and pumped the ball to v=130.
          // Box corners and rope beads always land (soft branch).
          if (vn < 0) {
            const horizontal = Math.abs(nx) > Math.abs(ny);
            if (other.kind === 'ball' && horizontal && vn < -2) {
              q.px += nx * pushDist * qShare;
              q.py += ny * pushDist * qShare;
            } else {
              q.px += nx * pushDist * qShare + nx * vn;
              q.py += ny * pushDist * qShare + ny * vn;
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
      // Two box corners that are nearly vertically aligned (one almost
      // directly above the other) never collide with each other: that is
      // the stacked-crate geometry, where their repulsion is singular
      // as the distance goes to zero ((min-d)/d explodes) and any
      // microscopic asymmetry is amplified into a tip-over. The edge
      // contact in collideBoxEdges already carries box-on-box stacking
      // (a corner resting on the face below it). Side-by-side corners
      // (the pyramid's 4px gaps) keep their repulsion, which is what
      // holds neighbouring crates apart.
      if (a.body.kind === 'box' && b.body.kind === 'box') {
        const dx0 = b.p.x - a.p.x;
        const dy0 = b.p.y - a.p.y;
        if (Math.abs(dx0) < 2 && Math.abs(dy0) < 4) continue;
      }
      const dx = b.p.x - a.p.x;
      const dy = b.p.y - a.p.y;
      const min = a.p.r + b.p.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      // EXP8: a ball overlapping a box's bounding box is interacting with
      // the box's FACES (collideBoxEdges handles it). The corner contact
      // here is spurious: a fast ball tunnels ~19px/step into the face,
      // the two corner pushes fire in sequence and kick it sideways
      // (measured: a ball dropped dead-centre on a 32px box gains
      // vx=+2.54 and rolls off instead of settling). Skip the corner
      // contact when the ball overlaps the box's bbox; a ball hitting a
      // corner from outside the bbox still gets the corner contact.
      if (a.body.kind === 'ball' || b.body.kind === 'ball') {
        const ball = a.body.kind === 'ball' ? a : b;
        const box = a.body.kind === 'ball' ? b : a;
        if (box.body.kind === 'box' || box.body.kind === 'static') {
          let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
          for (const q of box.body.parts) {
            minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
            minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
          }
          const r = ball.p.r;
          if (ball.p.x > minX - r && ball.p.x < maxX + r &&
              ball.p.y > minY - r && ball.p.y < maxY + r) continue;
        }
      }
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
      // A ball resting on a corner used to keep its speed (its previous
      // position moved with the push), so gravity pumped energy into it
      // every step until it launched. A slow ball now settles (its normal
      // velocity is removed); a fast ball keeps driving past the corner
      // (wrecking ball, domino ball rolling off a ramp end). The split
      // is on the speed INTO the contact: resting contact is slow.
      const nx = dx / d;
      const ny = dy / d;
      if (a.body.kind === 'ball' && b.body.kind !== 'ball') {
        const vn = (a.p.x - a.p.px) * nx + (a.p.y - a.p.py) * ny;
        if (vn > 3) {
          a.p.px -= ox * (2 * wa / sum);
          a.p.py -= oy * (2 * wa / sum);
        } else if (vn > 0) {
          a.p.px += nx * vn;
          a.p.py += ny * vn;
        }
      }
      if (b.body.kind === 'ball' && a.body.kind !== 'ball') {
        const vn = (b.p.x - b.p.px) * nx + (b.p.y - b.p.py) * ny;
        if (vn < -3) {
          b.p.px += ox * (2 * wb / sum);
          b.p.py += oy * (2 * wb / sum);
        } else if (vn < 0) {
          b.p.px += nx * vn;
          b.p.py += ny * vn;
        }
      }
    }
  }
}
