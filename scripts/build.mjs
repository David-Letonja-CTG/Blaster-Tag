// Builds dist/ for GitHub Pages: a copy of public/ with the build's version written into the
// service worker, so every release gets a fresh cache.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'public');
const dist = path.join(root, 'dist');

if (!fs.existsSync(path.join(src, 'vendor', 'jsqr.mjs'))) {
  throw new Error('public/vendor is missing: run npm install (or node scripts/vendor.mjs)');
}

fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(src, dist, { recursive: true });

let sha = 'dev';
try {
  sha = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim();
} catch {
  // not a git checkout
}
const version = `${JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version}-${sha}`;

const sw = path.join(dist, 'sw.js');
fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace("const VERSION = 'dev';", `const VERSION = ${JSON.stringify(version)};`));
fs.writeFileSync(path.join(dist, 'version.txt'), version + '\n');
console.log(`dist/ built (${version})`);
