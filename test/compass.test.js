import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraHeading, shooterDirection } from '../public/js/compass.js';

const near = (a, b, msg) => assert.ok(Math.abs(((a - b + 540) % 360) - 180) < 0.5, `${msg}: ${a} vs ${b}`);

test('an upright phone: the camera heading follows alpha (counter-clockwise from north)', () => {
  near(cameraHeading(0, 90, 0), 0, 'north');
  near(cameraHeading(90, 90, 0), 270, 'turned left a quarter: west');
  near(cameraHeading(270, 90, 0), 90, 'turned right a quarter: east');
  near(cameraHeading(180, 90, 0), 180, 'south');
});

test('tilting up or down does not change where the camera faces', () => {
  near(cameraHeading(0, 60, 0), 0, 'tilted down');
  near(cameraHeading(0, 120, 0), 0, 'tilted up');
  near(cameraHeading(270, 75, 0), 90, 'east, tilted');
});

test('the shooter direction, seen from the hit player', () => {
  // Bor faces north. Ana faces east at him, so she is to his west: on his left.
  assert.equal(shooterDirection(90, 0), -90);
  // Ana faces north at him: she is behind him.
  assert.equal(Math.abs(shooterDirection(0, 0)), 180);
  // Ana faces south at him: she is in front.
  assert.equal(shooterDirection(180, 0), 0);
  // Wrap-around: Bor faces 350, Ana faces 260 (west-ish) → she is to his right.
  assert.equal(shooterDirection(260, 350), 90);
});

test('the camera pitch: upright is level, tilting the top back looks up', async () => {
  const { cameraPitch } = await import('../public/js/compass.js');
  assert.ok(Math.abs(cameraPitch(90, 0)) < 1e-9, 'upright');
  assert.ok(Math.abs(cameraPitch(120, 0) - 30) < 1e-9, 'tilted back 30°: looks up 30°');
  assert.ok(Math.abs(cameraPitch(60, 0) + 30) < 1e-9, 'tilted forward: looks down');
  assert.ok(Math.abs(cameraPitch(0, 0) + 90) < 1e-9, 'flat on a table, screen up: looks at the floor');
});
