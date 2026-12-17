import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimAt, hueDistance, rgbToHsv, sampleShirt, tooSimilar } from '../public/js/color.js';

const SIZE = 40;
/** A SIZE×SIZE RGBA image; `paint(x, y)` returns [r,g,b]. */
function image(paint) {
  const d = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const [r, g, b] = paint(x, y);
      d.set([r, g, b, 255], (y * SIZE + x) * 4);
    }
  return d;
}
const RED = { h: 0, s: 0.85, v: 0.8 };
const BLUE = { h: 220, s: 0.8, v: 0.6 };
const targets = [
  { id: 'red', color: RED },
  { id: 'blue', color: BLUE },
];

test('hsv conversion and hue wrap-around', () => {
  assert.deepEqual(rgbToHsv(255, 0, 0), { h: 0, s: 1, v: 1 });
  assert.equal(Math.round(rgbToHsv(0, 0, 255).h), 240);
  assert.equal(hueDistance(355, 5), 10);
  assert.ok(tooSimilar({ h: 350 }, { h: 10 }));
  assert.ok(!tooSimilar(RED, BLUE));
});

test('a red shirt under the crosshair is the red player, even in shade', () => {
  const shaded = image((x) => (x < 20 ? [200, 25, 30] : [120, 10, 20]));
  assert.equal(aimAt(shaded, SIZE, targets), 'red');
});

test('a blue shirt filling part of the crosshair counts', () => {
  // grey wall, a blue shirt across the middle third
  const img = image((x, y) => (y > 13 && y < 27 ? [30, 70, 160] : [128, 128, 128]));
  assert.equal(aimAt(img, SIZE, targets), 'blue');
});

test('grey, white and a sliver of colour are a miss', () => {
  assert.equal(aimAt(image(() => [128, 128, 128]), SIZE, targets), null);
  assert.equal(aimAt(image(() => [250, 250, 250]), SIZE, targets), null);
  const sliver = image((x) => (x < 3 ? [220, 20, 20] : [100, 100, 100]));
  assert.equal(aimAt(sliver, SIZE, targets), null);
});

test('a green shirt hits nobody when only red and blue play', () => {
  assert.equal(aimAt(image(() => [30, 180, 60]), SIZE, targets), null);
});

test('scanning a shirt averages its colour, also around the red wrap-around', () => {
  const c = sampleShirt(image((x) => (x % 2 ? [220, 20, 40] : [220, 40, 20])));
  assert.ok(c);
  assert.ok(hueDistance(c.h, 0) < 6, `hue ${c.h}`);
  assert.equal(sampleShirt(image(() => [120, 120, 120])), null, 'grey is not a shirt colour');
  const rainbow = image((x) => [[255, 0, 0], [0, 255, 0], [0, 0, 255]][x % 3]);
  assert.equal(sampleShirt(rainbow), null, 'many colours is not one shirt');
});
