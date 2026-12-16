import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Partners & tracking', robots: { index: false, follow: false } };

export default function PartnersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
