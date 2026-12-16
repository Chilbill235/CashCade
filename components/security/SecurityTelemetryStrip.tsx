'use client';

type Props = {
  loading?: boolean;
  logins: number;
  failed: number;
  revocations: number;
  activeDevices: number | null;
  pushDevices: number | null;
};

export function SecurityTelemetryStrip({
  loading = false,
  logins,
  failed,
  revocations,
  activeDevices,
  pushDevices,
}: Props) {
  const cards: Array<{ label: string; value: string; hint: string; pill?: string }> = [
    { label: 'Sign-ins · 30 days', value: loading ? '—' : String(logins), hint: 'Successful logins' },
    { label: 'Failed attempts', value: loading ? '—' : String(failed), hint: 'Blocked by password check' },
    { label: 'Session revokes', value: loading ? '—' : String(revocations), hint: 'Manual sign-outs' },
    {
      label: 'Active devices',
      value: activeDevices === null ? '—' : String(activeDevices),
      hint: 'Signed-in browsers',
      pill: pushDevices === null ? undefined : `${pushDevices} push-ready`,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="flex h-full min-w-0 flex-col rounded-2xl border border-white/[0.07] bg-[#0E1117] p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]"
        >
          <p className="text-[10px] font-bold uppercase leading-snug tracking-[0.12em] text-slate-500">{card.label}</p>
          <div className="mt-2 flex min-h-[34px] flex-wrap items-center gap-2">
            <p className="num text-2xl font-extrabold leading-none tabular-nums tracking-tight text-white sm:text-[28px]">
              {card.value}
            </p>
            {card.pill && (
              <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                {card.pill}
              </span>
            )}
          </div>
          <p className="mt-auto pt-1.5 text-[11px] leading-snug text-slate-500">{card.hint}</p>
        </div>
      ))}
    </div>
  );
}
