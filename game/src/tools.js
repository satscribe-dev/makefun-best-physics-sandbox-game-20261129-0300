// The eight tools: what a pointer press, drag and release does on the
// canvas. Balls and boxes are thrown by dragging; ropes hang from the
// drag start; sand, water and fire paint while dragging; a bomb goes off
// on click; the eraser wipes bodies and particles.
import { makeBall, makeBox, makeRope } from './verlet.js';
import { BALL_COLORS, MATERIAL } from './config.js';

export { TOOLS } from './config.js';

export class ToolController {
  constructor(world) {
    this.world = world;
    this.tool = 'ball';
    this.down = false;
    this.sx = 0;
    this.sy = 0;
    this.x = 0;
    this.y = 0;
    this.hover = false; // pointer is over the canvas (for the brush ring)
    this.hasPointer = false; // pointer has moved over the canvas at least once
    this.ballColor = 0;
  }

  pointerLeave() {
    this.hover = false;
  }

  setTool(id) {
    this.tool = id;
  }

  pointerDown(x, y) {
    this.down = true;
    this.sx = x;
    this.sy = y;
    this.x = x;
    this.y = y;
    if (this.tool === 'bomb') {
      this.world.explode(x, y);
    } else if (this.tool === 'sand' || this.tool === 'water' || this.tool === 'fire') {
      this.paint(x, y);
    } else if (this.tool === 'eraser') {
      this.erase(x, y);
    }
  }

  pointerMove(x, y) {
    this.x = x;
    this.y = y;
    this.hover = true;
    this.hasPointer = true;
    if (!this.down) return;
    if (this.tool === 'sand' || this.tool === 'water' || this.tool === 'fire') {
      this.paint(x, y);
    } else if (this.tool === 'eraser') {
      this.erase(x, y);
    }
  }

  pointerUp(x, y) {
    this.down = false;
    this.x = x;
    this.y = y;
    if (this.tool === 'ball') {
      const dx = this.sx - x;
      const dy = this.sy - y;
      const drag = Math.hypot(dx, dy);
      const r = Math.min(28, Math.max(10, 10 + drag * 0.12));
      const ball = makeBall(this.sx, this.sy, r, this.nextBallColor());
      // Throw opposite the drag, like pulling back a slingshot.
      const v = Math.min(drag * 0.12, 12);
      if (drag > 4) ball.parts[0].kick((dx / drag) * v, (dy / drag) * v);
      this.world.addBody(ball);
    } else if (this.tool === 'box') {
      const w = Math.min(90, Math.max(18, Math.abs(x - this.sx)));
      const h = Math.min(90, Math.max(18, Math.abs(y - this.sy)));
      const cx = (x + this.sx) / 2;
      const cy = (y + this.sy) / 2;
      this.world.addBody(makeBox(cx, cy, w, h, 0, {}));
    } else if (this.tool === 'rope') {
      const dist = Math.hypot(x - this.sx, y - this.sy);
      if (dist < 12) return;
      const segments = Math.min(24, Math.max(4, Math.round(dist / 14)));
      this.world.addBody(makeRope(this.sx, this.sy, x, y, segments));
    }
  }

  nextBallColor() {
    const c = BALL_COLORS[this.ballColor % BALL_COLORS.length];
    this.ballColor++;
    return c;
  }

  paint(x, y) {
    const mat =
      this.tool === 'sand'
        ? MATERIAL.SAND
        : this.tool === 'water'
          ? MATERIAL.WATER
          : MATERIAL.FIRE;
    this.world.grid.paintCircle(x, y, 15, mat, this.world.rng);
  }

  erase(x, y) {
    for (const b of this.world.bodies) {
      if (b.kind === 'static') continue;
      for (const p of b.parts) {
        if (Math.hypot(p.x - x, p.y - y) < 26) {
          b.dead = true;
          break;
        }
      }
    }
    this.world.grid.clearCircle(x, y, 30);
  }
}
