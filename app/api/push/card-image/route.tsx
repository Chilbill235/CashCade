import { ImageResponse } from 'next/og';

export const dynamic = 'force-dynamic';

const CARDS: Record<string, { label: string; color: string; glow: string; glyph: string; caption: string }> = {
  security: {
    label: 'SECURITY',
    color: '#F59E0B',
    glow: 'rgba(245,158,11,0.22)',
    glyph: '✓',
    caption: 'Account protection update',
  },
  payout: {
    label: 'PAYOUT',
    color: '#2DD4BF',
    glow: 'rgba(45,212,191,0.22)',
    glyph: '$',
    caption: 'On-chain payout update',
  },
  offer: {
    label: 'OFFER',
    color: '#38BDF8',
    glow: 'rgba(56,189,248,0.22)',
    glyph: '★',
    caption: 'Offer reward update',
  },
  support: {
    label: 'SUPPORT',
    color: '#A78BFA',
    glow: 'rgba(167,139,250,0.22)',
    glyph: '?',
    caption: 'Support desk reply',
  },
  staff: {
    label: 'STAFF',
    color: '#FCD34D',
    glow: 'rgba(252,211,77,0.22)',
    glyph: '♛',
    caption: 'Operations alert',
  },
  quest: {
    label: 'REWARD',
    color: '#FB7185',
    glow: 'rgba(251,113,133,0.22)',
    glyph: '◆',
    caption: 'Quest and reward update',
  },
  general: {
    label: 'UPDATE',
    color: '#34D399',
    glow: 'rgba(52,211,153,0.22)',
    glyph: 'C',
    caption: 'Account notification',
  },
};

function normalizeKind(raw: string | null): string {
  const value = (raw ?? '').toLowerCase();
  if (/approval|login|security|alert/.test(value)) return 'security';
  if (/cashout|payout|withdraw/.test(value)) return 'payout';
  if (/offer|credit/.test(value)) return 'offer';
  if (/support|ticket/.test(value)) return 'support';
  if (/staff|owner|admin|fraud/.test(value)) return 'staff';
  if (/bonus|quest|reward|streak/.test(value)) return 'quest';
  return 'general';
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const key = normalizeKind(searchParams.get('kind'));
  const card = CARDS[key] ?? CARDS.general;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          color: '#FFFFFF',
          fontFamily: 'sans-serif',
          background: `linear-gradient(135deg, #07120F 0%, #07080C 52%, #0A1019 100%)`,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: -180,
            right: -100,
            width: 540,
            height: 540,
            borderRadius: 999,
            background: card.glow,
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, position: 'relative' }}>
          <div
            style={{
              width: 96,
              height: 96,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 28,
              border: `4px solid ${card.color}`,
              background: 'linear-gradient(145deg, #101722 0%, #080C12 100%)',
              color: card.color,
              fontSize: 48,
              fontWeight: 800,
            }}
          >
            {card.glyph}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: '0.18em', color: card.color }}>
              {card.label}
            </span>
            <span style={{ marginTop: 8, fontSize: 22, color: '#94A3B8' }}>Private details stay hidden on lock screen</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, position: 'relative' }}>
          <span style={{ fontSize: 62, fontWeight: 800, letterSpacing: '-0.03em' }}>{card.caption}</span>
          <span style={{ fontSize: 26, color: '#94A3B8' }}>Open the app to view the full details and take action.</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 20, color: card.color, position: 'relative' }}>
          <span style={{ width: 12, height: 12, borderRadius: 999, background: card.color }} />
          <span>Live account notification</span>
        </div>
      </div>
    ),
    { width: 1200, height: 600 },
  );
}
