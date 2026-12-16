import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** 180px Apple Touch Icon generated from the canonical brand emblem. */
export default async function AppleIcon() {
  const file = await readFile(path.join(process.cwd(), 'public', 'apple-touch-icon.png'));
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
