// Canvas drawing: the particle grid, the verlet bodies, the drag preview
// and the explosion flash. Nothing here touches the simulation state
// except reading it; shake is a pure function of the step counter, so
// rendering never disturbs determinism.
import { CELL, WORLD_W, WORLD_H, MATERIAL, STATIC_COLOR } from './config.js';

function materialColor(m, x, y, step) {
  switch (m) {
    case MATERIAL.SAND:
      return (x + y) % 2 ? '#d9a441' : '#c99434';
    case MATERIAL.WATER:
      return 'rgba(64, 140, 255, 0.78)';
    case MATERIAL.FIRE:
      return (x * 7 + y * 13 + step) % 3 === 0 ? '#ffc21a' : '#ff7a1a';
    case MATERIAL.SMOKE:
      return 'rgba(150, 150, 160, 0.45)';
    default:
      return '#000000';
  }
}

function drawBall(ctx, p, color) {
  const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.1, p.x, p.y, p.r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.25, color);
  g.addColorStop(1, '#222222');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawBox(ctx, body) {
  const p = body.parts;
  if (p.length < 4) {
    // A lone anchor point: draw it as a bolt.
    ctx.fillStyle = '#8b96a8';
    ctx.beginPath();
    ctx.arc(p[0].x, p[0].y, 4, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(p[0].x, p[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(p[i].x, p[i].y);
  ctx.closePath();
  ctx.fillStyle = body.color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Plank lines across the face, for a wooden look.
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo((p[0].x + p[3].x) / 2, (p[0].y + p[3].y) / 2);
  ctx.lineTo((p[1].x + p[2].x) / 2, (p[1].y + p[2].y) / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo((p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
  ctx.lineTo((p[3].x + p[2].x) / 2, (p[3].y + p[2].y) / 2);
  ctx.stroke();
}

function drawRope(ctx, body) {
  ctx.strokeStyle = body.color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(body.parts[0].x, body.parts[0].y);
  for (let i = 1; i < body.parts.length; i++) ctx.lineTo(body.parts[i].x, body.parts[i].y);
  ctx.stroke();
  ctx.fillStyle = '#8f8a7a';
  for (const p of body.parts) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawWorld(ctx, world) {
  ctx.save();
  if (world.shake > 0.2) {
    const s = world.shake;
    const ox = Math.sin(world.stepCount * 12.9898) * s * 0.5;
    const oy = Math.cos(world.stepCount * 7.233) * s * 0.5;
    ctx.translate(ox, oy);
  }
  // Backdrop.
  ctx.fillStyle = '#161c28';
  ctx.fillRect(-20, -20, WORLD_W + 40, WORLD_H + 40);
  // Faint dot grid, for a sense of scale.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (let x = 30; x < WORLD_W; x += 60) {
    for (let y = 30; y < WORLD_H; y += 60) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // The particle grid.
  const g = world.grid;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const m = g.data[y * g.w + x];
      if (m === 0) continue;
      ctx.fillStyle = materialColor(m, x, y, world.stepCount);
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  }
  // The bodies: ropes under boxes under balls.
  for (const b of world.bodies) {
    if (b.kind === 'rope') drawRope(ctx, b);
  }
  for (const b of world.bodies) {
    if (b.kind === 'box' || b.kind === 'static') drawBox(ctx, b);
  }
  for (const b of world.bodies) {
    if (b.kind === 'ball') drawBall(ctx, b.parts[0], b.color);
  }
  // Floor line.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, WORLD_H - 1);
  ctx.lineTo(WORLD_W, WORLD_H - 1);
  ctx.stroke();
  // Explosion flash.
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255, 220, 150, ${world.flash * 0.45})`;
    ctx.fillRect(-20, -20, WORLD_W + 40, WORLD_H + 40);
  }
  ctx.restore();
}

// The brush ring for the paint/erase tools: sand, water and fire paint a
// 15px circle, the eraser wipes a 30px circle — until now the player could
// not see either size or the exact spot before painting. The ring follows
// the pointer while hovering and while dragging, so placement is precise.
export function drawBrushPreview(ctx, tools) {
  if (!tools.hasPointer || !tools.hover) return;
  const radius =
    tools.tool === 'sand' || tools.tool === 'water' || tools.tool === 'fire'
      ? 15
      : tools.tool === 'eraser'
        ? 30
        : 0;
  if (radius === 0) return; // ball/box/rope already have the drag preview
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(tools.x, tools.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// The ghost of the body the player is about to drop.
export function drawDragPreview(ctx, tools) {
  if (!tools.down) return;
  const { tool, sx, sy, x, y } = tools;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  if (tool === 'ball') {
    const r = Math.min(28, Math.max(10, 10 + Math.hypot(x - sx, y - sy) * 0.12));
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(x, y);
    ctx.stroke();
  } else if (tool === 'box') {
    const w = Math.min(90, Math.max(18, Math.abs(x - sx)));
    const h = Math.min(90, Math.max(18, Math.abs(y - sy)));
    ctx.strokeRect((x + sx) / 2 - w / 2, (y + sy) / 2 - h / 2, w, h);
  } else if (tool === 'rope') {
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.restore();
}
