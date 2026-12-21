import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';

export const dynamic = 'force-dynamic';

type Variant = 'default' | 'security' | 'payout' | 'offer' | 'support' | 'quest' | 'staff' | 'badge';

const VARIANTS: Record<string, { color: string; glow: string; glyph: string }> = {
  default: { color: '#34D399', glow: 'rgba(52,211,153,0.4)', glyph: 'C' },
  security: { color: '#FBBF24', glow: 'rgba(251,191,36,0.4)', glyph: '✓' },
  payout: { color: '#2DD4BF', glow: 'rgba(45,212,191,0.4)', glyph: '$' },
  offer: { color: '#38BDF8', glow: 'rgba(56,189,248,0.4)', glyph: '★' },
  support: { color: '#A78BFA', glow: 'rgba(167,139,250,0.4)', glyph: '?' },
  quest: { color: '#FB7185', glow: 'rgba(251,113,133,0.4)', glyph: '◆' },
  staff: { color: '#FCD34D', glow: 'rgba(252,211,77,0.4)', glyph: '♛' },
};

let iconDataPromise: Promise<string | null> | null = null;

async function loadIconDataUrl(): Promise<string | null> {
  if (!iconDataPromise) {
    iconDataPromise = readFile(path.join(process.cwd(), 'public', 'icons', 'icon-512.png'))
      .then((buffer) => `data:image/png;base64,${buffer.toString('base64')}`)
      .catch(() => null);
  }
  return iconDataPromise;
}

function clampSize(raw: string | null): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 192;
  return Math.min(512, Math.max(48, Math.round(parsed)));
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawVariant = (searchParams.get('variant') ?? 'default') as Variant;
  const variant = rawVariant in VARIANTS || rawVariant === 'badge' ? rawVariant : 'default';
  const requestedSize = clampSize(searchParams.get('size'));
  const size = variant === 'badge' ? 72 : requestedSize;

  const headers = {
    'Cache-Control': 'public, max-age=86400, immutable',
  };

  const iconData = await loadIconDataUrl();

  if (variant === 'badge') {
    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'transparent',
          }}
        >
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 999,
              border: '9px solid #FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ width: 14, height: 14, borderRadius: 999, background: '#FFFFFF' }} />
          </div>
        </div>
      ),
      { width: size, height: size, headers },
    );
  }

  const config = VARIANTS[variant] ?? VARIANTS.default;
  const fontSize = Math.round(size * 0.36);
  const ring = Math.max(3, Math.round(size * 0.055));
  const inner = Math.round(size * 0.74);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: `radial-gradient(circle at 30% 20%, ${config.glow} 0%, #080C12 60%, #05070A 100%)`,
        }}
      >
        <div
          style={{
            width: size - ring * 4,
            height: size - ring * 4,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: Math.round(size * 0.27),
            border: `${ring}px solid ${config.color}`,
            background: 'linear-gradient(145deg, #131B28 0%, #080C12 100%)',
            boxShadow: `inset 0 0 ${Math.round(size * 0.12)}px ${config.glow}`,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {iconData ? (
            <img
              src={iconData}
              width={inner}
              height={inner}
              style={{ borderRadius: Math.round(size * 0.19) }}
            />
          ) : (
            <span
              style={{
                display: 'flex',
                color: config.color,
                fontSize,
                fontWeight: 800,
                fontFamily: 'sans-serif',
              }}
            >
              {config.glyph}
            </span>
          )}
          <div
            style={{
              position: 'absolute',
              right: Math.round(size * 0.0),
              bottom: Math.round(size * 0.0),
              width: Math.round(size * 0.28),
              height: Math.round(size * 0.28),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 999,
              background: config.color,
              color: '#06100D',
              fontSize: Math.round(size * 0.17),
              fontWeight: 800,
              border: `${Math.max(2, Math.round(size * 0.025))}px solid #080C12`,
            }}
          >
            {config.glyph}
          </div>
        </div>
      </div>
    ),
    { width: size, height: size, headers },
  );
}
