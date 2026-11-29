// Pointer and keyboard input: canvas coordinates (scaled for CSS size),
// pointer capture so drags keep working off the canvas, and the hotkeys.
export function attachInput(canvas, handlers) {
  const toLocal = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * canvas.width) / r.width,
      y: ((e.clientY - r.top) * canvas.height) / r.height,
    };
  };
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p = toLocal(e);
    handlers.down(p.x, p.y);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = toLocal(e);
    handlers.move(p.x, p.y);
  });
  canvas.addEventListener('pointerup', (e) => {
    const p = toLocal(e);
    handlers.up(p.x, p.y);
  });
  canvas.addEventListener('pointercancel', () => {
    handlers.up(-100, -100);
  });
  canvas.addEventListener('pointerleave', () => {
    handlers.leave();
  });
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    handlers.key(e.key);
  });
}
