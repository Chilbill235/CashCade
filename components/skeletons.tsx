import type { ReactNode } from 'react';

/** Small building block for route-level loading screens. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton ${className}`} />;
}

export function PageHeaderSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div className="skeleton-card relative overflow-hidden px-4 py-4 sm:px-5 sm:py-5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />
      <div className="flex items-start gap-3">
        <Skeleton className="h-10 w-10 shrink-0 rounded-2xl sm:h-11 sm:w-11" />
        <div className="min-w-0 flex-1">
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className={`mt-2 h-6 ${compact ? 'w-36' : 'w-44'} max-w-[70%]`} />
          <Skeleton className="mt-2.5 h-3 w-full max-w-md" />
        </div>
        <Skeleton className="h-5 w-14 shrink-0 rounded-full" />
      </div>
    </div>
  );
}

export function CardGridSkeleton({ cards = 4, height = 'h-28' }: { cards?: number; height?: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Array.from({ length: cards }).map((_, index) => (
        <div key={index} className="skeleton-card p-4">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-2.5 w-14" />
            <Skeleton className="h-5 w-5 rounded-lg" />
          </div>
          <Skeleton className={`mt-3 ${height === 'h-28' ? 'h-6 w-24' : height}`} />
          <Skeleton className="mt-2 h-2.5 w-16" />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({
  rows = 5,
  withIcon = true,
}: {
  rows?: number;
  withIcon?: boolean;
}) {
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-2.5 w-48 max-w-full" />
        </div>
        <Skeleton className="h-7 w-20 rounded-xl" />
      </div>
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 border-b border-white/[0.05] px-4 py-3.5 last:border-0 sm:px-5 sm:py-4"
        >
          {withIcon && <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />}
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-2.5 w-44 max-w-full" />
          </div>
          <Skeleton className="h-5 w-16 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function TabsSkeleton({ tabs = 4 }: { tabs?: number }) {
  return (
    <div className="flex gap-2 overflow-hidden">
      {Array.from({ length: tabs }).map((_, index) => (
        <Skeleton key={index} className="h-9 w-24 shrink-0 rounded-xl" />
      ))}
    </div>
  );
}

/**
 * Shared route loading layout used across the dashboard. It mimics the real
 * page header, stat cards and list so content lands in the same place without
 * a layout jump, on phone and desktop.
 */
export function DashboardPageSkeleton({
  tabs = 0,
  cards = 4,
  rows = 5,
  children,
}: {
  tabs?: number;
  cards?: number;
  rows?: number;
  children?: ReactNode;
}) {
  return (
    <div className="animate-page-enter space-y-4 sm:space-y-5" aria-busy="true">
      <PageHeaderSkeleton />
      {tabs > 0 && <TabsSkeleton tabs={tabs} />}
      {cards > 0 && <CardGridSkeleton cards={cards} />}
      {children}
      {rows > 0 && <ListSkeleton rows={rows} />}
      <span className="sr-only">Loading page…</span>
    </div>
  );
}
