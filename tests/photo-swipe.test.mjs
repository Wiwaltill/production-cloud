import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindPhotoSwipe} from '../public/assets/photo-swipe.mjs';

function fixture() {
  const surface = new EventTarget();
  const moves = [];
  const viewport = {scale: 1};
  const reset = bindPhotoSwipe(surface, direction => moves.push(direction), () => viewport);
  const touch = (x, y = 0, identifier = 1) => ({clientX: x, clientY: y, identifier});
  const emit = (type, touches, changedTouches = [], timeStamp = 0) => {
    const event = new Event(type);
    Object.defineProperties(event, {touches: {value: touches}, changedTouches: {value: changedTouches}, timeStamp: {value: timeStamp}});
    surface.dispatchEvent(event);
  };
  return {moves, viewport, touch, emit, reset};
}

test('Left and right swipes navigate once in the expected direction', () => {
  const {moves, touch, emit} = fixture();
  emit('touchstart', [touch(200)]);
  emit('touchend', [], [touch(100)], 200);
  emit('touchend', [], [touch(100)], 201);
  emit('touchstart', [touch(100)]);
  emit('touchend', [], [touch(200)], 200);
  assert.deepEqual(moves, [1, -1]);
});

test('Taps, vertical gestures, diagonal scrolling and long holds do not navigate', () => {
  const {moves, touch, emit} = fixture();
  for (const [x, y, duration] of [[20, 0, 100], [10, 100, 100], [70, 60, 100], [100, 0, 1500]]) {
    emit('touchstart', [touch(0)]);
    emit('touchend', [], [touch(x, y)], duration);
  }
  assert.deepEqual(moves, []);
});

test('Pinch gestures and panning a zoomed image do not change photos', () => {
  const {moves, viewport, touch, emit} = fixture();
  emit('touchstart', [touch(0)]);
  emit('touchstart', [touch(0), touch(20, 0, 2)]);
  emit('touchend', [touch(0)], [touch(100, 0, 2)], 100);
  emit('touchend', [], [touch(100)], 200);
  viewport.scale = 2;
  emit('touchstart', [touch(0)]);
  emit('touchend', [], [touch(100)], 200);
  viewport.scale = 1;
  emit('touchstart', [touch(0)]);
  viewport.scale = 2;
  emit('touchmove', [touch(50)]);
  viewport.scale = 1;
  emit('touchend', [], [touch(100)], 200);
  assert.deepEqual(moves, []);
});

test('Cancelled gestures, closing the gallery and unrelated fingers cannot navigate', () => {
  const {moves, touch, emit, reset} = fixture();
  emit('touchstart', [touch(0)]);
  emit('touchcancel', []);
  emit('touchend', [], [touch(100)], 200);
  emit('touchstart', [touch(0)]);
  reset();
  emit('touchend', [], [touch(100)], 200);
  emit('touchstart', [touch(0)]);
  emit('touchend', [], [touch(100, 0, 2)], 200);
  assert.deepEqual(moves, []);
});
