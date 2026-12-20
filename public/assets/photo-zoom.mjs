// Zoom only the photo, keeping gallery controls at their normal size.
export function bindPhotoZoom(surface, image, onChange = () => {}) {
  let scale = 1, x = 0, y = 0, gesture = null;
  const point = touch => ({x: touch.clientX, y: touch.clientY});
  const center = touches => {
    const rect = surface.getBoundingClientRect();
    return {x: (touches[0].clientX + touches[1].clientX) / 2 - rect.left - rect.width / 2,
      y: (touches[0].clientY + touches[1].clientY) / 2 - rect.top - rect.height / 2};
  };
  const distance = touches => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  function render() {
    const rect = surface.getBoundingClientRect();
    const fit = image.naturalWidth && image.naturalHeight ? Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight) : 1;
    const width = image.naturalWidth ? image.naturalWidth * fit : rect.width;
    const height = image.naturalHeight ? image.naturalHeight * fit : rect.height;
    const limitX = Math.max(0, (width * scale - rect.width) / 2);
    const limitY = Math.max(0, (height * scale - rect.height) / 2);
    x = Math.max(-limitX, Math.min(limitX, x));
    y = Math.max(-limitY, Math.min(limitY, y));
    image.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    onChange(scale);
  }
  function begin(touches) {
    if (touches.length === 2) gesture = {type: 'pinch', distance: Math.max(1, distance(touches)), center: center(touches), scale, x, y};
    else if (touches.length === 1 && scale > 1) gesture = {type: 'pan', point: point(touches[0]), x, y};
    else gesture = null;
  }
  surface.addEventListener('touchstart', event => begin(event.touches), {passive: true});
  surface.addEventListener('touchmove', event => {
    if (!gesture) return;
    if (gesture.type === 'pinch' && event.touches.length === 2) {
      const middle = center(event.touches);
      scale = Math.max(1, Math.min(5, gesture.scale * distance(event.touches) / gesture.distance));
      const ratio = scale / gesture.scale;
      x = middle.x - (gesture.center.x - gesture.x) * ratio;
      y = middle.y - (gesture.center.y - gesture.y) * ratio;
    } else if (gesture.type === 'pan' && event.touches.length === 1) {
      x = gesture.x + event.touches[0].clientX - gesture.point.x;
      y = gesture.y + event.touches[0].clientY - gesture.point.y;
    } else { gesture = null; return; }
    if (event.cancelable) event.preventDefault();
    render();
  }, {passive: false});
  surface.addEventListener('touchend', event => begin(event.touches), {passive: true});
  surface.addEventListener('touchcancel', () => { gesture = null; }, {passive: true});
  return {
    get scale() { return scale; },
    refresh() { render(); },
    zoomBy(factor) { if(!Number.isFinite(factor)||factor<=0)return;gesture=null;const next=Math.max(1,Math.min(5,scale*factor));x*=next/scale;y*=next/scale;scale=next;render(); },
    reset() { gesture = null; scale = 1; x = y = 0; render(); }
  };
}
