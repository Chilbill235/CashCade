'use client';

import { useEffect, useState } from 'react';
import { LoadingScreen } from '@/components/loading-screen';

const KEY = 'cashcade:splash-seen';

/**
 * First-paint splash. Long enough for the loading animation to actually breathe
 * (the progress bar reaches ~97%), then cross-fades out. Shown once per session
 * so it never becomes a tax on returning visitors.
 */
export function PageSplash({ label = 'Loading Cashcade' }: { label?: string }) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(KEY)) return;
      sessionStorage.setItem(KEY, '1');
    } catch {
      /* private mode — still show once */
    }
    setMounted(true);
    const fade = setTimeout(() => setVisible(false), 2900);
    const remove = setTimeout(() => setMounted(false), 3500);
    return () => {
      clearTimeout(fade);
      clearTimeout(remove);
    };
  }, []);

  if (!mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-[200] transition-opacity duration-700 ${visible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      aria-hidden={!visible}
    >
      <LoadingScreen label={label} detail="Setting up your live session" />
    </div>
  );
}
