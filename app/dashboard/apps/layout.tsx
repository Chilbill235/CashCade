import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'App tracking', robots: { index: false, follow: false } };

export default function AppsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
