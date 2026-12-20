// Copies the ffmpeg.wasm core files into public/ so the app runs offline.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// esm build: the worker loads it with dynamic import (Vite runs workers as modules).
const srcDir = join(root, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
const destDir = join(root, 'public', 'ffmpeg');

mkdirSync(destDir, { recursive: true });
for (const file of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) {
  cpSync(join(srcDir, file), join(destDir, file));
}
console.log('Copied ffmpeg core files to public/ffmpeg');
