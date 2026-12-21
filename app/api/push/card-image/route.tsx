import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';

export const dynamic = 'force-dynamic';

const CARDS: Record<
  string,
  { label: string; color: string; glow: string; glyph: string; headline: string; subtitle: string; cta: string }
> = {
  security: {
    label: 'SECURITY',
    color: '#FBBF24',
    glow: 'rgba(251,191,36,0.28)',
    glyph: '✓',
    headline: 'Sign-in needs your approval',
    subtitle: 'Review the device and tap Approve or Deny in Cashcade.',
    cta: 'Review sign-in',
  },
  payout: {
    label: 'PAYOUT',
    color: '#2DD4BF',
    glow: 'rgba(45,212,191,0.28)',
    glyph: '$',
    headline: 'Your payout is moving',
    subtitle: 'Track the on-chain status and receipt inside Cashcade.',
    cta: 'Track payout',
  },
  offer: {
    label: 'OFFER CREDIT',
    color: '#38BDF8',
    glow: 'rgba(56,189,248,0.28)',
    glyph: '★',
    headline: 'Offer reward credited',
    subtitle: 'Your balance is ready. Open Cashcade to see the details.',
    cta: 'View credit',
  },
  support: {
    label: 'SUPPORT',
    color: '#A78BFA',
    glow: 'rgba(167,139,250,0.28)',
    glyph: '?',
    headline: 'Your support desk replied',
    subtitle: 'Open the ticket to read the message and reply.',
    cta: 'Open ticket',
  },
  staff: {
    label: 'STAFF ALERT',
    color: '#FCD34D',
    glow: 'rgba(252,211,77,0.28)',
    glyph: '♛',
    headline: 'Operations alert',
    subtitle: 'A new staff item needs attention in the console.',
    cta: 'Open console',
  },
  quest: {
    label: 'REWARD',
    color: '#FB7185',
    glow: 'rgba(251,113,133,0.28)',
    glyph: '◆',
    headline: 'Reward ready to claim',
    subtitle: 'Keep your streak going and claim your bonus inside Cashcade.',
    cta: 'Claim reward',
  },
  general: {
    label: 'UPDATE',
    color: '#34D399',
    glow: 'rgba(52,211,153,0.28)',
    glyph: 'C',
    headline: 'New activity on your account',
    subtitle: 'Open Cashcade to view the full update and take action.',
    cta: 'Open Cashcade',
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

let iconDataPromise: Promise<string | null> | null = null;

async function loadIconDataUrl(): Promise<string | null> {
  if (!iconDataPromise) {
    iconDataPromise = readFile(path.join(process.cwd(), 'public', 'icons', 'icon-512.png'))
      .then((buffer) => `data:image/png;base64,${buffer.toString('base64')}`)
      .catch(() => null);
  }
  return iconDataPromise;
}

function cleanTitle(raw: string | null): string | null {
  if (!raw) return null;
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return text.length > 54 ? `${text.slice(0, 52).trim()}…` : text;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const key = normalizeKind(searchParams.get('kind'));
  const card = CARDS[key] ?? CARDS.general;
  const customTitle = cleanTitle(searchParams.get('title'));
  const headline = customTitle ?? card.headline;
  const iconData = await loadIconDataUrl();

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '54px 64px',
          color: '#FFFFFF',
          fontFamily: 'sans-serif',
          background: 'linear-gradient(135deg, #06110F 0%, #07080C 45%, #0A101A 100%)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: -230,
            right: -120,
            width: 620,
            height: 620,
            borderRadius: 999,
            background: card.glow,
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: -260,
            left: -80,
            width: 520,
            height: 520,
            borderRadius: 999,
            background: 'rgba(78,242,192,0.10)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: 14,
            background: `linear-gradient(90deg, ${card.color} 0%, rgba(78,242,192,0.85) 55%, rgba(255,255,255,0.08) 100%)`,
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            {iconData ? (
              <img
                src={iconData}
                width={72}
                height={72}
                style={{ borderRadius: 20, border: '2px solid rgba(255,255,255,0.14)' }}
              />
            ) : (
              <div
                style={{
                  width: 72,
                  height: 72,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 20,
                  background: '#0E131B',
                  border: '2px solid rgba(78,242,192,0.4)',
                  color: '#4EF2C0',
                  fontSize: 38,
                  fontWeight: 800,
                }}
              >
                C
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '0.04em', color: '#FFFFFF' }}>CASHCADE</span>
              <span style={{ marginTop: 2, fontSize: 17, letterSpacing: '0.14em', color: '#94A3B8' }}>LIVE ACCOUNT UPDATE</span>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '13px 22px',
              borderRadius: 999,
              border: `2px solid ${card.color}`,
              background: 'rgba(6,10,15,0.55)',
              color: card.color,
              fontSize: 20,
              fontWeight: 800,
              letterSpacing: '0.12em',
            }}
          >
            <span
              style={{
                width: 46,
                height: 46,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 999,
                background: card.glow,
                fontSize: 25,
                fontWeight: 800,
              }}
            >
              {card.glyph}
            </span>
            {card.label}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 28,
            position: 'relative',
            marginTop: 22,
            padding: '30px 34px',
            borderRadius: 30,
            border: '2px solid rgba(255,255,255,0.10)',
            background: 'linear-gradient(135deg, rgba(17,24,36,0.88) 0%, rgba(8,12,18,0.88) 100%)',
            boxShadow: `inset 6px 0 0 0 ${card.color}`,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            <span style={{ fontSize: 54, lineHeight: 1.08, fontWeight: 800, letterSpacing: '-0.03em', color: '#FFFFFF' }}>
              {headline}
            </span>
            <span style={{ fontSize: 25, lineHeight: 1.35, color: '#B6C2D4' }}>{card.subtitle}</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 20, color: '#94A3B8' }}>
            <span style={{ width: 11, height: 11, borderRadius: 999, background: '#4EF2C0' }} />
            <span>Private details stay hidden on the lock screen</span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '15px 28px',
              borderRadius: 16,
              background: `linear-gradient(90deg, ${card.color} 0%, #4EF2C0 100%)`,
              color: '#04130D',
              fontSize: 24,
              fontWeight: 800,
            }}
          >
            {card.cta}
            <span style={{ fontSize: 28 }}>→</span>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' },
    },
  );
}
