// Swipe recognition does not consume touch events; photo zoom is handled separately.
export function bindPhotoSwipe(surface, navigate, viewport = () => globalThis.visualViewport) {
  let start = null;
  const reset = () => { start = null; };
  surface.addEventListener('touchstart', event => {
    start = event.touches.length === 1 && (viewport()?.scale ?? 1) <= 1
      ? {id: event.touches[0].identifier, x: event.touches[0].clientX, y: event.touches[0].clientY, time: event.timeStamp}
      : null;
  }, {passive: true});
  surface.addEventListener('touchmove', event => {
    if (event.touches.length !== 1 || (viewport()?.scale ?? 1) > 1) reset();
  }, {passive: true});
  surface.addEventListener('touchcancel', reset, {passive: true});
  surface.addEventListener('touchend', event => {
    const gesture = start;
    reset();
    if (!gesture || event.touches.length || (viewport()?.scale ?? 1) > 1) return;
    const end = [...event.changedTouches].find(touch => touch.identifier === gesture.id);
    if (!end || event.timeStamp - gesture.time > 1000) return;
    const dx = end.clientX - gesture.x;
    const dy = end.clientY - gesture.y;
    if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) navigate(dx < 0 ? 1 : -1);
  }, {passive: true});
  return reset;
}
