import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

const privateHeaders = [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
];

const nextConfig: NextConfig = {
  // Allows a production build next to a running dev server without the two
  // writing to the same .next directory (NEXT_DIST_DIR=.next-e2e next build).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ['ws', 'web-push', 'firebase-admin'],
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/dashboard/:path*', headers: privateHeaders },
      { source: '/api/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/login', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/signup', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/forgot-password', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/reset-password/:path*', headers: privateHeaders },
      { source: '/approve/:path*', headers: privateHeaders },
      { source: '/receipt/:path*', headers: privateHeaders },
      { source: '/suspended', headers: privateHeaders },
    ];
  },
};

export default nextConfig;
