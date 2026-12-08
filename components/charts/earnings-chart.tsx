import { formatCents } from '@/lib/format';

export function EarningsChart({ data }: { data: Array<{ date: string; cents: number }> }) {
  const points = data.length ? data : [{ date: new Date().toISOString().slice(0, 10), cents: 0 }];
  const width = 640;
  const height = 180;
  const padding = { top: 18, right: 10, bottom: 26, left: 10 };
  const max = Math.max(1, ...points.map((point) => point.cents));
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;
  const step = points.length > 1 ? innerW / (points.length - 1) : innerW;

  const coords = points.map((point, index) => {
    const x = padding.left + index * step;
    const y = padding.top + innerH - (point.cents / max) * innerH;
    return { x, y, ...point };
  });

  const line = coords.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const area = `${line} L${coords[coords.length - 1].x.toFixed(1)},${padding.top + innerH} L${coords[0].x.toFixed(1)},${padding.top + innerH} Z`;
  const total = points.reduce((sum, point) => sum + point.cents, 0);
  const peak = Math.max(...points.map((point) => point.cents));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label">Last 14 days</p>
          <p className="num mt-1 text-2xl font-semibold text-white">{formatCents(total)}</p>
        </div>
        <div className="flex gap-4 text-right">
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-slate-600">Best day</p>
            <p className="num text-sm font-medium text-mint-300">{formatCents(peak)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-slate-600">Avg / day</p>
            <p className="num text-sm font-medium text-white">{formatCents(Math.round(total / points.length))}</p>
          </div>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="mt-4 h-44 w-full" role="img" aria-label="Earnings over the last 14 days">
        <defs>
          <linearGradient id="earningsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22d3a0" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#22d3a0" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="earningsStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#22d3a0" />
            <stop offset="100%" stopColor="#a78bfa" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((fraction) => (
          <line
            key={fraction}
            x1={padding.left}
            x2={width - padding.right}
            y1={padding.top + innerH * fraction}
            y2={padding.top + innerH * fraction}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="3 5"
          />
        ))}

        <path d={area} fill="url(#earningsFill)" />
        <path d={line} fill="none" stroke="url(#earningsStroke)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

        {coords.map((point, index) => (
          <g key={`${point.date}-${index}`}>
            {point.cents > 0 && index === coords.length - 1 && (
              <circle cx={point.x} cy={point.y} r="3.5" fill="#4ef2c0" stroke="#05060a" strokeWidth="2" />
            )}
          </g>
        ))}

        {coords.map((point, index) =>
          index % 2 === 0 || index === coords.length - 1 ? (
            <text
              key={`label-${point.date}`}
              x={point.x}
              y={height - 6}
              textAnchor={index === 0 ? 'start' : index === coords.length - 1 ? 'end' : 'middle'}
              fontSize="9"
              fill="rgba(148,163,184,0.6)"
            >
              {new Date(`${point.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}
