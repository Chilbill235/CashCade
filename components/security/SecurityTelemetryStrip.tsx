'use client';

type Props = {
  logins: number;
  failed: number;
  revocations: number;
  activeDevices: number | null;
  pushDevices: number | null;
};

export function SecurityTelemetryStrip({ logins, failed, revocations, activeDevices, pushDevices }: Props) {
  const cards: Array<{ label: string; value: string; hint: string; pill?: string }> = [
    { label: 'Sign-ins · 30 days', value: String(logins), hint: 'Successful logins' },
    { label: 'Failed attempts', value: String(failed), hint: 'Blocked by password check' },
    { label: 'Session revokes', value: String(revocations), hint: 'Manual sign-outs' },
    {
      label: 'Active devices',
      value: activeDevices === null ? '—' : String(activeDevices),
      hint: 'Signed-in browsers',
      pill: pushDevices === null ? undefined : `${pushDevices} push-ready`,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {cards.map((card) => (
        <div key={card.label} className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">{card.label}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className="num text-2xl font-extrabold tabular-nums tracking-tight text-white sm:text-[28px]">{card.value}</p>
            {card.pill && (
              <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                {card.pill}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">{card.hint}</p>
        </div>
      ))}
    </div>
  );
}
