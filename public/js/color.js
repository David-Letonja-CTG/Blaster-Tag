// T-shirt colour detection. Pure functions over RGBA pixel arrays (ImageData.data), so the
// same code runs in the browser and in Node tests.

/** @typedef {{h:number, s:number, v:number}} Hsv  h in degrees 0–360, s and v 0–1 */

export const PRESETS = [
  { name: 'Red', h: 355, s: 0.8, v: 0.75 },
  { name: 'Orange', h: 25, s: 0.85, v: 0.9 },
  { name: 'Yellow', h: 55, s: 0.8, v: 0.9 },
  { name: 'Green', h: 125, s: 0.7, v: 0.6 },
  { name: 'Cyan', h: 185, s: 0.7, v: 0.75 },
  { name: 'Blue', h: 220, s: 0.75, v: 0.6 },
  { name: 'Purple', h: 275, s: 0.6, v: 0.5 },
  { name: 'Pink', h: 325, s: 0.6, v: 0.85 },
];

/** Hue tolerance either side of a shirt's hue (degrees). */
export const HUE_TOLERANCE = 20;
/** Two players' shirts closer than this can be confused. */
export const SIMILAR_HUE = 35;
/** Part of the crosshair circle that must be the shirt colour to count as aiming at it. */
export const AIM_FRACTION = 0.2;
/** A scanned colour needs at least this saturation (grey, black, white shirts can't be told apart). */
export const MIN_SHIRT_SAT = 0.3;

export function rgbToHsv(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToCss({ h, s, v }) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return `rgb(${f(5)}, ${f(3)}, ${f(1)})`;
}

export function hueDistance(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Two shirts this close in hue are the same colour: a game holds each colour once (spec: phone-hosting). */
export const SAME_HUE = HUE_TOLERANCE;

export function sameColour(a, b) {
  return !!a && !!b && hueDistance(a.h, b.h) < SAME_HUE;
}

export function tooSimilar(a, b) {
  return !!a && !!b && hueDistance(a.h, b.h) < SIMILAR_HUE;
}

/** Whether one pixel looks like a shirt of colour `target`. Shade and light vary, hue less. */
export function pixelMatches(h, s, v, target) {
  return (
    s >= Math.max(0.25, target.s * 0.5) &&
    v >= Math.max(0.12, target.v * 0.3) &&
    hueDistance(h, target.h) <= HUE_TOLERANCE
  );
}

/**
 * Average colour of the coloured pixels in a sample: the shirt when scanning.
 * Returns null when too little of the sample is coloured.
 * @param {Uint8ClampedArray} data RGBA
 * @returns {Hsv | null}
 */
export function sampleShirt(data) {
  let x = 0;
  let y = 0;
  let s = 0;
  let v = 0;
  let n = 0;
  const total = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    const p = rgbToHsv(data[i], data[i + 1], data[i + 2]);
    if (p.s < MIN_SHIRT_SAT || p.v < 0.15) continue;
    const rad = (p.h * Math.PI) / 180;
    x += Math.cos(rad);
    y += Math.sin(rad);
    s += p.s;
    v += p.v;
    n++;
  }
  if (n < total * 0.3) return null;
  let h = (Math.atan2(y, x) * 180) / Math.PI;
  if (h < 0) h += 360;
  // Hues spread all over the circle cancel out: not one shirt colour.
  if (Math.hypot(x, y) / n < 0.75) return null;
  return { h: Math.round(h), s: +(s / n).toFixed(2), v: +(v / n).toFixed(2) };
}

/**
 * Which player is under the crosshair. Only the pixels inside the circle inscribed in the
 * square sample count. Returns the best player id, or null below AIM_FRACTION.
 * @param {Uint8ClampedArray} data RGBA of a size×size sample
 * @param {number} size
 * @param {{id:string, color:Hsv}[]} targets
 */
export function aimAt(data, size, targets) {
  if (!targets.length) return null;
  const counts = new Array(targets.length).fill(0);
  const r = size / 2;
  let inside = 0;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = px + 0.5 - r;
      const dy = py + 0.5 - r;
      if (dx * dx + dy * dy > r * r) continue;
      inside++;
      const i = (py * size + px) * 4;
      const p = rgbToHsv(data[i], data[i + 1], data[i + 2]);
      for (let t = 0; t < targets.length; t++) {
        if (pixelMatches(p.h, p.s, p.v, targets[t].color)) counts[t]++;
      }
    }
  }
  let best = -1;
  for (let t = 0; t < targets.length; t++) if (best < 0 || counts[t] > counts[best]) best = t;
  return counts[best] / inside >= AIM_FRACTION ? targets[best].id : null;
}
