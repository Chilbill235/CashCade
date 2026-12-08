/**
 * Rasterises the app icon into the PNG sizes iOS/Safari and the PWA manifest
 * need. iOS ignores SVG apple-touch-icons, so a real PNG has to exist.
 *
 *   npm run icons
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const source = path.join(root, 'public', 'app-icon.svg');
const outDir = path.join(root, 'public', 'icons');

const svg = await readFile(source, 'utf8');

// Maskable icons must keep their content inside a 80% safe circle, so the same
// artwork is re-centred and scaled down instead of being cropped by the launcher.
const inner = svg
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .replace(/<rect width="1024" height="1024" fill="url\(#bg\)"\/>/, '');
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0c1512"/>
      <stop offset="60%" stop-color="#070a11"/>
      <stop offset="100%" stop-color="#04050a"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="30%" r="60%">
      <stop offset="0%" stop-color="#22d3a0" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#22d3a0" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="plumGlow" cx="80%" cy="86%" r="56%">
      <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="mark" x1="0.12" y1="0.08" x2="0.9" y2="0.92">
      <stop offset="0%" stop-color="#b7ffe9"/>
      <stop offset="42%" stop-color="#4ef2c0"/>
      <stop offset="100%" stop-color="#0ea97b"/>
    </linearGradient>
    <linearGradient id="coin" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffe9a8"/>
      <stop offset="100%" stop-color="#eda51a"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <rect width="1024" height="1024" fill="url(#glow)"/>
  <rect width="1024" height="1024" fill="url(#plumGlow)"/>
  <g transform="translate(512 512) scale(0.76) translate(-512 -512)">${inner}</g>
</svg>`;

const targets = [
  { file: path.join(outDir, 'icon-192.png'), size: 192, input: svg },
  { file: path.join(outDir, 'icon-384.png'), size: 384, input: svg },
  { file: path.join(outDir, 'icon-512.png'), size: 512, input: svg },
  { file: path.join(outDir, 'icon-1024.png'), size: 1024, input: svg },
  { file: path.join(outDir, 'icon-maskable-192.png'), size: 192, input: maskable },
  { file: path.join(outDir, 'icon-maskable-512.png'), size: 512, input: maskable },
  // iOS reads the root apple-touch-icon.png first; 180x180 is the largest slot.
  { file: path.join(root, 'public', 'apple-touch-icon.png'), size: 180, input: svg },
];

await mkdir(outDir, { recursive: true });
for (const target of targets) {
  const png = await sharp(Buffer.from(target.input), { density: 384 })
    .resize(target.size, target.size, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  await writeFile(target.file, png);
  console.log(`wrote ${path.relative(root, target.file)} (${target.size}px, ${png.length} bytes)`);
}

// Keep a copy of the maskable source next to the PNGs for future edits.
await writeFile(path.join(outDir, 'icon-maskable.svg'), maskable);
console.log('done');
