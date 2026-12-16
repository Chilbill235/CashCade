import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { getLandingData } from '@/lib/landing';
import { supportSiteName } from '@/lib/support';

export const alt = 'Small tasks, real crypto payouts';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  const siteName = supportSiteName();
  const data = getLandingData(siteName);
  const iconFile = await readFile(path.join(process.cwd(), 'public', 'icons', 'icon-192.png'));
  const iconData = `data:image/png;base64,${iconFile.toString('base64')}`;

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
          background: 'linear-gradient(135deg, #071A15 0%, #07080C 48%, #091019 100%)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: -180,
            right: -120,
            width: 520,
            height: 520,
            borderRadius: 999,
            background: 'rgba(16, 185, 129, 0.18)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: -200,
            left: -100,
            width: 460,
            height: 460,
            borderRadius: 999,
            background: 'rgba(6, 182, 212, 0.12)',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 22, position: 'relative' }}>
          <img src={iconData} width={88} height={88} alt="" style={{ borderRadius: 22 }} />
          <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: '-0.045em' }}>{siteName}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 22, position: 'relative' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              fontSize: 74,
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: '-0.045em',
            }}
          >
            <span>Small tasks.</span>
            <span style={{ color: '#6EE7B7' }}>Real crypto payouts.</span>
          </div>
          <div style={{ fontSize: 27, lineHeight: 1.35, color: '#94A3B8', maxWidth: 900 }}>
            {`Complete surveys, app trials and game milestones. Cash out from ${data.minCashoutLabel} across ${data.networkCount} payout rails with live on-chain tracking.`}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 18,
            fontSize: 20,
            color: '#A7F3D0',
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 12, height: 12, borderRadius: 999, background: '#34D399' }} />
            <span>Live offers</span>
          </div>
          <span style={{ color: '#334155' }}>·</span>
          <span>Server-verified payouts</span>
          <span style={{ color: '#334155' }}>·</span>
          <span>Public receipts</span>
        </div>
      </div>
    ),
    size,
  );
}
