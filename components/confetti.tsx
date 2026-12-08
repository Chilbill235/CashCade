'use client';

import { useMemo } from 'react';

export function Confetti({ pieces = 22, className = '' }: { pieces?: number; className?: string }) {
  const items = useMemo(
    () =>
      Array.from({ length: pieces }).map((_, index) => ({
        id: index,
        left: Math.random() * 100,
        delay: Math.random() * 0.35,
        duration: 1.1 + Math.random() * 0.8,
        rotate: Math.random() * 360,
        color: ['#4ef2c0', '#a78bfa', '#f7c948', '#ff6b6b'][index % 4],
        size: 4 + Math.random() * 5,
      })),
    [pieces],
  );

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      {items.map((item) => (
        <span
          key={item.id}
          className="absolute top-0 block animate-confetti rounded-[2px]"
          style={{
            left: `${item.left}%`,
            width: item.size,
            height: item.size * 1.6,
            background: item.color,
            animationDelay: `${item.delay}s`,
            animationDuration: `${item.duration}s`,
            transform: `rotate(${item.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}
