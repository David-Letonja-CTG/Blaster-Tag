// Which way the phone's rear camera faces, for showing where a hit came from
// (spec: blaster / where a hit came from). Headings are degrees clockwise from north.

/**
 * The compass heading of the rear camera from earth-relative device orientation (W3C Device
 * Orientation: alpha, beta, gamma in degrees). The camera looks along the device's −Z axis; this
 * is the spec's worked example, and it holds for a phone held upright as well as flat.
 */
export function cameraHeading(alpha, beta, gamma) {
  const rad = Math.PI / 180;
  const x = beta * rad;
  const y = gamma * rad;
  const z = alpha * rad;
  const cX = Math.cos(x);
  const cY = Math.cos(y);
  const cZ = Math.cos(z);
  const sX = Math.sin(x);
  const sY = Math.sin(y);
  const sZ = Math.sin(z);
  const vx = -cZ * sY - sZ * sX * cY;
  const vy = -sZ * sY + cZ * sX * cY;
  return wrap360((Math.atan2(vx, vy) * 180) / Math.PI);
}

/**
 * How far up the rear camera looks, in degrees: 0 for a phone held upright, positive when its top
 * tilts back (spec: practice). The camera's direction has z = −cos(beta)·cos(gamma).
 */
export function cameraPitch(beta, gamma) {
  const rad = Math.PI / 180;
  const z = -Math.cos(beta * rad) * Math.cos(gamma * rad);
  return (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI;
}

/**
 * Where the shooter is, seen from the hit player: degrees in (−180, 180], 0 = straight ahead,
 * 90 = right, ±180 = behind. The shooter faced the target, so the target looks back along
 * the shooter's heading.
 */
export function shooterDirection(shooterHeading, myHeading) {
  const d = wrap360(shooterHeading + 180 - myHeading);
  return d > 180 ? d - 360 : d;
}

export function wrap360(deg) {
  return ((deg % 360) + 360) % 360;
}

// ---- reading the phone (browser only) ----

let heading = null; // smoothed, or null without a compass
let vx = 0;
let vy = 0;
let lastAt = 0;
let started = false;

// The view for target practice: relative turn and tilt from the gyroscope, no north needed.
let view = null; // { yaw, pitch }, smoothed
let viewAt = 0;

/** Where the camera looks for practice, { yaw, pitch } in degrees, or null without sensors. */
export function currentView() {
  return view && performance.now() - viewAt < 1000 ? view : null;
}

function feedView(alpha, beta, gamma) {
  if (![alpha, beta, gamma].every(Number.isFinite)) return;
  const yaw = cameraHeading(alpha, beta, gamma);
  const pitch = cameraPitch(beta, gamma);
  if (!view) view = { yaw, pitch };
  else {
    // Light smoothing; the yaw step goes the short way round.
    let d = yaw - view.yaw;
    d -= 360 * Math.round(d / 360);
    view = { yaw: wrap360(view.yaw + d * 0.5), pitch: view.pitch + (pitch - view.pitch) * 0.5 };
  }
  viewAt = performance.now();
}

/** The current camera heading, or null when there is no fresh compass reading. */
export function currentHeading() {
  return heading !== null && performance.now() - lastAt < 2000 ? heading : null;
}

/** For the automated match: set a heading as if the compass gave it (null clears it). */
export function setHeadingForTest(h) {
  started = true;
  heading = h;
  lastAt = h === null ? 0 : Infinity;
}

function feed(h) {
  if (!Number.isFinite(h)) return;
  // Smooth on the circle, so 359° → 1° doesn't swing through 180°.
  const r = (h * Math.PI) / 180;
  const k = heading === null ? 1 : 0.25;
  vx += (Math.cos(r) - vx) * k;
  vy += (Math.sin(r) - vy) * k;
  heading = wrap360((Math.atan2(vy, vx) * 180) / Math.PI);
  lastAt = performance.now();
}

/**
 * Asks for motion access where the phone needs it (iPhone), then starts listening. Call it from a
 * tap: iPhone only asks during a user gesture. Refusal only means no direction arcs.
 */
export async function startCompass() {
  if (started) return;
  started = true;
  const DOE = window.DeviceOrientationEvent;
  if (!DOE) return;
  if (typeof DOE.requestPermission === 'function') {
    try {
      if ((await DOE.requestPermission()) !== 'granted') return;
    } catch {
      return;
    }
  }
  // Android: earth-relative angles. iPhone: its own compass heading.
  window.addEventListener('deviceorientationabsolute', (e) => {
    if (e.alpha !== null) feed(cameraHeading(e.alpha, e.beta, e.gamma));
  });
  window.addEventListener('deviceorientation', (e) => {
    if (typeof e.webkitCompassHeading === 'number') feed(e.webkitCompassHeading);
    // Relative angles (gyroscope): smooth, for practice drones.
    if (!e.absolute) feedView(e.alpha, e.beta, e.gamma);
  });
}
