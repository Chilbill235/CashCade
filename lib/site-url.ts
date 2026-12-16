/**
 * Public site URL used by metadata, sitemap and robots.
 * A localhost APP_URL is useful for development, but it must never leak into
 * crawler files or social previews. Fall back to the production domain.
 */
export function publicSiteUrl(): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/$/, '');
  if (configured && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured)) {
    return configured;
  }
  return 'https://cash-cade.vercel.app';
}
