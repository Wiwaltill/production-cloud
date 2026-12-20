import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindPhotoZoom} from '../public/assets/photo-zoom.mjs';
import {bindPhotoSwipe} from '../public/assets/photo-swipe.mjs';

function fixture() {
  const surface = new EventTarget();
  surface.getBoundingClientRect = () => ({left: 0, top: 0, width: 300, height: 300});
  const image = {naturalWidth: 600, naturalHeight: 600, style: {}};
  const changes = [], moves = [];
  const zoom = bindPhotoZoom(surface, image, scale => changes.push(scale));
  bindPhotoSwipe(surface, direction => moves.push(direction), () => ({scale: zoom.scale}));
  const touch = (x, y = 150, identifier = 1) => ({clientX: x, clientY: y, identifier});
  function emit(type, touches, changedTouches = []) {
    const event = new Event(type, {cancelable: true});
    Object.defineProperties(event, {touches: {value: touches}, changedTouches: {value: changedTouches}});
    surface.dispatchEvent(event);
    return event;
  }
  function pinch(a, b) {
    emit('touchstart', [touch(100), touch(200, 150, 2)]);
    emit('touchmove', [touch(a), touch(b, 150, 2)]);
  }
  return {surface, image, changes, moves, zoom, touch, emit, pinch};
}

test('Two fingers zoom the image while one-finger swipes still navigate at normal size', () => {
  const {image, zoom, touch, emit, pinch, moves} = fixture();
  emit('touchstart', [touch(250)]);
  emit('touchend', [], [touch(100)]);
  assert.deepEqual(moves, [1]);
  pinch(50, 250);
  assert.equal(zoom.scale, 2);
  assert.match(image.style.transform, /scale\(2\)/);
  emit('touchend', [], [touch(50), touch(250, 150, 2)]);
  assert.deepEqual(moves, [1]);
});

test('A zoomed photo pans with one finger without changing photos, bounded at its edges', () => {
  const {image, touch, emit, pinch, moves} = fixture();
  pinch(50, 250);
  emit('touchend', [], [touch(50), touch(250, 150, 2)]);
  emit('touchstart', [touch(100)]);
  assert.equal(emit('touchmove', [touch(180, 190)]).defaultPrevented, true);
  assert.equal(image.style.transform, 'translate(80px, 40px) scale(2)');
  emit('touchmove', [touch(1000, 1000)]);
  assert.equal(image.style.transform, 'translate(150px, 150px) scale(2)');
  emit('touchend', [], [touch(1000, 1000)]);
  assert.deepEqual(moves, []);
});

test('Zoom is limited and resetting restores the full photo and swipe navigation', () => {
  const {image, zoom, touch, emit, pinch, changes, moves} = fixture();
  pinch(-1000, 1000);
  assert.equal(zoom.scale, 5);
  zoom.reset();
  assert.equal(image.style.transform, 'translate(0px, 0px) scale(1)');
  assert.equal(changes.at(-1), 1);
  emit('touchmove', [touch(-200)]);
  assert.equal(zoom.scale, 1);
  emit('touchstart', [touch(100)]);
  emit('touchend', [], [touch(200)]);
  assert.deepEqual(moves, [-1]);
  pinch(140, 160);
  assert.equal(zoom.scale, 1);
});

test('Cancelled gestures stop panning and portrait images cannot pan into blank horizontal space', () => {
  const {image, touch, emit, pinch} = fixture();
  image.naturalWidth = 300;
  image.naturalHeight = 900;
  pinch(50, 250);
  emit('touchend', [touch(100)], [touch(250, 150, 2)]);
  emit('touchmove', [touch(200, 200)]);
  assert.equal(image.style.transform, 'translate(0px, 50px) scale(2)');
  emit('touchcancel', []);
  emit('touchmove', [touch(100, 100)]);
  assert.equal(image.style.transform, 'translate(0px, 50px) scale(2)');
});

test('Floating zoom buttons share pinch limits and preserve zoom across layout refreshes',()=>{
 const {zoom,image}=fixture();zoom.zoomBy(1.25);assert.equal(zoom.scale,1.25);zoom.refresh();assert.equal(zoom.scale,1.25);assert.match(image.style.transform,/scale\(1.25\)/);
 zoom.zoomBy(100);assert.equal(zoom.scale,5);zoom.zoomBy(.001);assert.equal(zoom.scale,1);zoom.zoomBy(NaN);assert.equal(zoom.scale,1);
});
