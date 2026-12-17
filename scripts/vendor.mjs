// Copies the two QR libraries into public/vendor/ as ES modules (runs after npm install).
// public/vendor/ is not committed; `npm run build` and `npm run dev` both use it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'vendor');
fs.mkdirSync(out, { recursive: true });

// qrcode-generator (MIT) already ships an ES module.
fs.copyFileSync(
  path.join(root, 'node_modules/qrcode-generator/dist/qrcode.mjs'),
  path.join(out, 'qrcode.mjs'),
);

// jsQR (Apache-2.0) ships UMD: give it a CommonJS `module` and export what it sets.
const jsqr = fs.readFileSync(path.join(root, 'node_modules/jsqr/dist/jsQR.js'), 'utf8');
fs.writeFileSync(
  path.join(out, 'jsqr.mjs'),
  `// jsQR ${version('jsqr')} — Apache-2.0 — https://github.com/cozmo/jsQR\n` +
    'const module = { exports: {} };\nconst exports = module.exports;\n' +
    jsqr +
    '\nexport default module.exports;\n',
);

function version(pkg) {
  return JSON.parse(fs.readFileSync(path.join(root, 'node_modules', pkg, 'package.json'), 'utf8'))
    .version;
}
console.log('vendor: qrcode.mjs, jsqr.mjs');
