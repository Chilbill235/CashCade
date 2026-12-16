import type { MetadataRoute } from 'next';
import { publicSiteUrl } from '@/lib/site-url';

const baseUrl = publicSiteUrl();

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/dashboard',
          '/api/',
          '/admin/',
          '/approve/',
          '/receipt/',
          '/r/',
          '/l/',
          '/go/',
          '/promo/',
          '/watch/',
          '/maintenance',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
