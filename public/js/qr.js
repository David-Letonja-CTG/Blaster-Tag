// Showing a signal code as a QR, and reading QR codes from the camera (spec: phone-hosting).
import qrcode from '../vendor/qrcode.mjs';
import jsQR from '../vendor/jsqr.mjs';

/** Draws `text` as a QR code on a canvas, crisp at the canvas's on-screen size. */
export function drawQr(canvas, text) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 4;
  const css = canvas.getBoundingClientRect().width || 300;
  const cell = Math.max(2, Math.floor((css * (window.devicePixelRatio || 1)) / (n + quiet * 2)));
  const size = cell * (n + quiet * 2);
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  g.fillStyle = '#000';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (qr.isDark(y, x)) g.fillRect((x + quiet) * cell, (y + quiet) * cell, cell, cell);
}

/**
 * Reads QR codes from a playing video until `onText` returns true (accepted) or `stop()` is called.
 * @param {HTMLVideoElement} video
 * @param {(text: string) => boolean} onText
 */
export function scanQr(video, onText) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d', { willReadFrequently: true });
  let stopped = false;
  let last = 0;
  const loop = (t) => {
    if (stopped) return;
    requestAnimationFrame(loop);
    if (t - last < 120 || !video.videoWidth) return;
    last = t;
    // Scanning at most 640 px wide keeps it quick on phones.
    const scale = Math.min(1, 640 / video.videoWidth);
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    g.drawImage(video, 0, 0, w, h);
    const found = jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
    if (found?.data && onText(found.data)) stopped = true;
  };
  requestAnimationFrame(loop);
  return { stop: () => (stopped = true) };
}
