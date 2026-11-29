// Falling-sand particle layer: sand, water, fire and smoke on a cell grid.
// The grid follows the world's gravity direction, so flipping gravity
// flips which way the sand falls. Updates are deterministic: scan order
// and tie-breaks come from the step counter and the seeded RNG only.
import { CELL, GRID_W, GRID_H, MATERIAL } from './config.js';
import { rangeInt } from './random.js';

export class Grid {
  constructor(w = GRID_W, h = GRID_H) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h);
    this.life = new Uint8Array(w * h);
  }

  idx(x, y) {
    return y * this.w + x;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  // Out of bounds reads as solid, so particles stay inside the world.
  get(x, y) {
    return this.inBounds(x, y) ? this.data[this.idx(x, y)] : 255;
  }

  set(x, y, m, life = 0) {
    if (!this.inBounds(x, y)) return;
    const i = this.idx(x, y);
    this.data[i] = m;
    this.life[i] = life;
  }

  clear() {
    this.data.fill(0);
    this.life.fill(0);
  }

  count() {
    let n = 0;
    for (let i = 0; i < this.data.length; i++) if (this.data[i] !== 0) n++;
    return n;
  }

  // Erase every particle inside a pixel circle (bodies plow through sand).
  clearCircle(cx, cy, rPx) {
    const r = Math.ceil(rPx / CELL);
    const gx = Math.floor(cx / CELL);
    const gy = Math.floor(cy / CELL);
    for (let y = gy - r; y <= gy + r; y++) {
      for (let x = gx - r; x <= gx + r; x++) {
        if (!this.inBounds(x, y)) continue;
        const dx = (x + 0.5) * CELL - cx;
        const dy = (y + 0.5) * CELL - cy;
        if (dx * dx + dy * dy <= rPx * rPx) this.set(x, y, MATERIAL.EMPTY);
      }
    }
  }

  // Paint material into a pixel circle, only into empty cells.
  paintCircle(cx, cy, rPx, mat, rng) {
    const r = Math.ceil(rPx / CELL);
    const gx = Math.floor(cx / CELL);
    const gy = Math.floor(cy / CELL);
    for (let y = gy - r; y <= gy + r; y++) {
      for (let x = gx - r; x <= gx + r; x++) {
        if (!this.inBounds(x, y)) continue;
        const dx = (x + 0.5) * CELL - cx;
        const dy = (y + 0.5) * CELL - cy;
        if (dx * dx + dy * dy > rPx * rPx) continue;
        if (this.get(x, y) !== MATERIAL.EMPTY) continue;
        const life =
          mat === MATERIAL.FIRE ? rangeInt(rng, 30, 90) : mat === MATERIAL.SMOKE ? rangeInt(rng, 50, 140) : 0;
        this.set(x, y, mat, life);
      }
    }
  }
}

// One grid step. `down` is the gravity direction as an axis unit vector
// (one of (0,1), (0,-1), (1,0), (-1,0)). `fall` is false at zero gravity,
// which freezes sand and water while fire and smoke still rise.
export function stepGrid(grid, down, rng, stepCount, fall) {
  const px = -down.y;
  const py = down.x;
  const horizontal = down.x !== 0;
  const uMax = horizontal ? grid.w - 1 : grid.h - 1;
  const vMax = horizontal ? grid.h - 1 : grid.w - 1;

  // Map (u along down, v across) to grid coordinates.
  const toXY = (u, v) => {
    if (down.x === 1) return [u, v];
    if (down.x === -1) return [grid.w - 1 - u, v];
    if (down.y === 1) return [v, u];
    return [v, grid.h - 1 - u];
  };

  const move = (x, y, nx, ny) => {
    if (!grid.inBounds(nx, ny)) return false;
    if (grid.get(nx, ny) !== MATERIAL.EMPTY) return false;
    const i = grid.idx(x, y);
    const j = grid.idx(nx, ny);
    grid.data[j] = grid.data[i];
    grid.life[j] = grid.life[i];
    grid.data[i] = MATERIAL.EMPTY;
    grid.life[i] = 0;
    return true;
  };

  const swapWithWater = (x, y, nx, ny) => {
    if (!grid.inBounds(nx, ny)) return false;
    if (grid.get(nx, ny) !== MATERIAL.WATER) return false;
    const i = grid.idx(x, y);
    const j = grid.idx(nx, ny);
    grid.data[j] = MATERIAL.SAND;
    grid.life[j] = 0;
    grid.data[i] = MATERIAL.WATER;
    grid.life[i] = 0;
    return true;
  };

  // Scan from the far end of the fall direction back, so a particle
  // never moves twice in one step. Alternate the cross direction each row.
  for (let u = uMax; u >= 0; u--) {
    const flip = (u + stepCount) % 2 === 0;
    for (let vi = 0; vi <= vMax; vi++) {
      const v = flip ? vi : vMax - vi;
      const [x, y] = toXY(u, v);
      const m = grid.get(x, y);
      if (m === MATERIAL.EMPTY || m === 255) continue;
      const i = grid.idx(x, y);
      const first = rng() < 0.5 ? 1 : -1; // seeded tie-break

      if (m === MATERIAL.SAND) {
        if (!fall) continue;
        const nx = x + down.x;
        const ny = y + down.y;
        if (move(x, y, nx, ny) || swapWithWater(x, y, nx, ny)) continue;
        const lx = x + down.x + first * px;
        const ly = y + down.y + first * py;
        const rx = x + down.x - first * px;
        const ry = y + down.y - first * py;
        if (move(x, y, lx, ly) || move(x, y, rx, ry)) continue;
      } else if (m === MATERIAL.WATER) {
        if (!fall) continue;
        const nx = x + down.x;
        const ny = y + down.y;
        if (move(x, y, nx, ny)) continue;
        const lx = x + down.x + first * px;
        const ly = y + down.y + first * py;
        const rx = x + down.x - first * px;
        const ry = y + down.y - first * py;
        if (move(x, y, lx, ly) || move(x, y, rx, ry)) continue;
        if (move(x, y, x + first * px, y + first * py)) continue;
        move(x, y, x - first * px, y - first * py);
      } else if (m === MATERIAL.FIRE) {
        // Water next to fire puts it out.
        if (
          grid.get(x + 1, y) === MATERIAL.WATER ||
          grid.get(x - 1, y) === MATERIAL.WATER ||
          grid.get(x, y + 1) === MATERIAL.WATER ||
          grid.get(x, y - 1) === MATERIAL.WATER
        ) {
          grid.data[i] = MATERIAL.SMOKE;
          grid.life[i] = rangeInt(rng, 40, 100);
          continue;
        }
        grid.life[i] -= 1;
        if (grid.life[i] <= 0) {
          grid.data[i] = MATERIAL.SMOKE;
          grid.life[i] = rangeInt(rng, 50, 120);
          continue;
        }
        const ux = x - down.x;
        const uy = y - down.y;
        if (move(x, y, ux, uy)) continue;
        const lx = ux + first * px;
        const ly = uy + first * py;
        const rx = ux - first * px;
        const ry = uy - first * py;
        if (move(x, y, lx, ly) || move(x, y, rx, ry)) continue;
      } else if (m === MATERIAL.SMOKE) {
        grid.life[i] -= 1;
        if (grid.life[i] <= 0) {
          grid.data[i] = MATERIAL.EMPTY;
          continue;
        }
        const ux = x - down.x;
        const uy = y - down.y;
        if (move(x, y, ux, uy)) continue;
        const lx = ux + first * px;
        const ly = uy + first * py;
        const rx = ux - first * px;
        const ry = uy - first * py;
        if (move(x, y, lx, ly) || move(x, y, rx, ry)) continue;
        if (move(x, y, x + first * px, y + first * py)) continue;
        move(x, y, x - first * px, y - first * py);
      }
    }
  }
}
