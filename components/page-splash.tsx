'use client';

import { useEffect, useState } from 'react';
import { LoadingScreen } from '@/components/loading-screen';

const KEY = 'cashcade:splash-seen';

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
    const fade = setTimeout(() => setVisible(false), 1150);
    const remove = setTimeout(() => setMounted(false), 1700);
    return () => {
      clearTimeout(fade);
      clearTimeout(remove);
    };
  }, []);

  if (!mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-[200] transition-opacity duration-500 ${visible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      aria-hidden={!visible}
    >
      <LoadingScreen label={label} detail="Setting up your live session" />
    </div>
  );
}
