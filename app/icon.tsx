import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

/** 64px PNG app icon generated from the canonical brand emblem. */
export default async function Icon() {
  const file = await readFile(path.join(process.cwd(), 'public', 'icons', 'icon-64.png'));
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
