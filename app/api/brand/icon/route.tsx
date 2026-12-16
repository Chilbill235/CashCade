import { ImageResponse } from 'next/og';

export const dynamic = 'force-dynamic';

type Variant = 'default' | 'security' | 'payout' | 'offer' | 'support' | 'quest' | 'staff' | 'badge';

const VARIANTS: Record<string, { color: string; glow: string; glyph: string }> = {
  default: { color: '#34D399', glow: 'rgba(52,211,153,0.35)', glyph: 'C' },
  security: { color: '#F59E0B', glow: 'rgba(245,158,11,0.35)', glyph: '✓' },
  payout: { color: '#2DD4BF', glow: 'rgba(45,212,191,0.35)', glyph: '$' },
  offer: { color: '#38BDF8', glow: 'rgba(56,189,248,0.35)', glyph: '★' },
  support: { color: '#A78BFA', glow: 'rgba(167,139,250,0.35)', glyph: '?' },
  quest: { color: '#FB7185', glow: 'rgba(251,113,133,0.35)', glyph: '◆' },
  staff: { color: '#FCD34D', glow: 'rgba(252,211,77,0.35)', glyph: '♛' },
};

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
  const ring = Math.round(size * 0.12);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: `radial-gradient(circle at 30% 20%, ${config.glow} 0%, #080C12 62%, #05070A 100%)`,
        }}
      >
        <div
          style={{
            width: size - ring * 2,
            height: size - ring * 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: Math.round(size * 0.26),
            border: `${Math.max(2, Math.round(size * 0.035))}px solid ${config.color}`,
            background: 'linear-gradient(145deg, #101722 0%, #080C12 100%)',
            color: config.color,
            fontSize,
            fontWeight: 800,
            fontFamily: 'sans-serif',
          }}
        >
          {config.glyph}
        </div>
      </div>
    ),
    { width: size, height: size, headers },
  );
}
