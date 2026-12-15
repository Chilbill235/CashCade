'use client';

import { useEffect } from 'react';

/**
 * Last-resort boundary: if the root layout itself throws, Next renders this
 * instead of a blank white page. It must ship its own <html>/<body>.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[app] global error', error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background:
            'radial-gradient(700px 360px at 50% -10%, rgba(34,211,160,0.14), transparent 72%), #04050a',
          color: '#e2e8f0',
          fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            borderRadius: '24px',
            border: '1px solid rgba(255,255,255,0.10)',
            background: 'linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.02))',
            boxShadow: 'inset 0 1px 0 0 rgba(255,255,255,0.07), 0 30px 80px -40px rgba(0,0,0,0.95)',
            padding: '28px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: '48px',
              height: '48px',
              margin: '0 auto 14px',
              display: 'grid',
              placeItems: 'center',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #8bfad9, #4ef2c0)',
              color: '#04050a',
              fontWeight: 700,
              fontSize: '20px',
              boxShadow: '0 16px 36px -18px rgba(78,242,192,0.8)',
            }}
          >
            C
          </div>
          <p style={{ fontWeight: 700, letterSpacing: '0.08em', fontSize: '11px', margin: '0 0 6px', color: '#fca5a5' }}>ERROR 500</p>
          <p style={{ fontWeight: 700, letterSpacing: '-0.01em', fontSize: '20px', margin: 0 }}>Cashcade could not load</p>
          <p style={{ marginTop: '10px', fontSize: '14px', lineHeight: 1.6, color: '#94a3b8' }}>
            Your balance and payouts are safe. Reload the page to continue — if this keeps happening, open the site in a
            private window or clear the app cache.
          </p>
          <div style={{ display: 'flex', gap: '8px', marginTop: '18px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                borderRadius: '12px',
                border: 'none',
                padding: '10px 18px',
                fontWeight: 600,
                cursor: 'pointer',
                background: 'linear-gradient(180deg,#7df8d3,#4ef2c0)',
                color: '#04050a',
              }}
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.14)',
                padding: '10px 18px',
                fontWeight: 600,
                cursor: 'pointer',
                background: 'transparent',
                color: '#e2e8f0',
              }}
            >
              Reload
            </button>
          </div>
          <p style={{ marginTop: '16px', fontSize: '10px', color: '#475569', wordBreak: 'break-word' }}>
            {error.message || 'Unknown error'}
          </p>
        </div>
      </body>
    </html>
  );
}
