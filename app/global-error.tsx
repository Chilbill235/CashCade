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
          background: '#04050a',
          color: '#e2e8f0',
          fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            borderRadius: '24px',
            border: '1px solid rgba(255,255,255,0.09)',
            background: 'rgba(255,255,255,0.03)',
            padding: '28px',
            textAlign: 'center',
          }}
        >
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
