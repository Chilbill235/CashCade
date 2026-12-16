import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Clock,
  Home,
  Lock,
  Search,
  ServerCrash,
  ShieldAlert,
  WifiOff,
} from '@/components/icons';

type Tone = 'mint' | 'gold' | 'coral' | 'plum' | 'sky';

const TONES: Record<Tone, { ring: string; glow: string; pill: string; icon: string }> = {
  mint: {
    ring: 'border-mint-400/25',
    glow: 'bg-mint-400/[0.12]',
    pill: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
    icon: 'from-mint-300 to-mint-500 text-ink-950 shadow-glow',
  },
  gold: {
    ring: 'border-gold/25',
    glow: 'bg-gold/[0.12]',
    pill: 'border-gold/25 bg-gold/10 text-gold',
    icon: 'from-gold/90 to-gold/60 text-ink-950',
  },
  coral: {
    ring: 'border-coral/25',
    glow: 'bg-coral/[0.12]',
    pill: 'border-coral/30 bg-coral/10 text-coral',
    icon: 'from-coral to-coral/70 text-ink-950',
  },
  plum: {
    ring: 'border-plum-500/30',
    glow: 'bg-plum-500/[0.14]',
    pill: 'border-plum-500/30 bg-plum-500/15 text-plum-200',
    icon: 'from-plum-400 to-plum-500 text-white',
  },
  sky: {
    ring: 'border-sky-400/25',
    glow: 'bg-sky-400/[0.12]',
    pill: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
    icon: 'from-sky-300 to-sky-500 text-ink-950',
  },
};

function CodeIcon({ code }: { code: string }) {
  if (code === '401') return <Lock className="h-6 w-6" />;
  if (code === '403') return <Ban className="h-6 w-6" />;
  if (code === '404') return <Search className="h-6 w-6" />;
  if (code === '408' || code === '504') return <Clock className="h-6 w-6" />;
  if (code === '429') return <ShieldAlert className="h-6 w-6" />;
  if (code === '502' || code === '503') return <ServerCrash className="h-6 w-6" />;
  if (code === 'offline') return <WifiOff className="h-6 w-6" />;
  return <AlertTriangle className="h-6 w-6" />;
}

export function ErrorScreen({
  code,
  title,
  description,
  tone = 'mint',
  primary = { href: '/dashboard', label: 'Dashboard' },
  secondary = { href: '/', label: 'Home' },
  hint,
}: {
  code: string;
  title: string;
  description: string;
  tone?: Tone;
  primary?: { href: string; label: string };
  secondary?: { href: string; label: string } | null;
  hint?: string;
}) {
  const style = TONES[tone];
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-25" aria-hidden="true" />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-[-8rem] h-96 w-96 -translate-x-1/2 rounded-full blur-3xl ${style.glow}`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-plum-500/[0.1] blur-3xl"
      />
      <div className={`card glow-ring relative w-full max-w-lg overflow-hidden p-6 sm:p-8 ${style.ring}`}>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
        />
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <span
              className={`grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br ${style.icon} shadow-[0_18px_44px_-24px_rgba(78,242,192,0.8)]`}
            >
              <CodeIcon code={code} />
            </span>
            <span className="font-display text-5xl font-bold tracking-tighter text-white/90 sm:text-6xl">{code}</span>
          </div>
          <span className={`pill mt-5 ${style.pill}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            Error {code}
          </span>
          <h1 className="h-display mt-3 text-2xl font-semibold leading-tight sm:text-[1.75rem]">{title}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-400">{description}</p>
          {hint && (
            <p className="mt-3 w-full rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-left text-[11px] leading-relaxed text-slate-500">
              {hint}
            </p>
          )}
          <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href={primary.href} className="btn-primary btn-sm justify-center">
              {primary.label}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {secondary && (
              <Link href={secondary.href} className="btn-ghost btn-sm justify-center">
                <Home className="h-3.5 w-3.5" />
                {secondary.label}
              </Link>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
