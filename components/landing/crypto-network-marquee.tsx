import { CRYPTO_NETWORKS, type CryptoNetworkView } from '@/lib/crypto-networks';
import { CryptoTokenIcon } from '@/components/brand/CryptoTokenIcon';

const EDGE_MASK =
  '[mask-image:linear-gradient(to_right,transparent_0%,black_7%,black_93%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_7%,black_93%,transparent_100%)]';

function MarqueePill({ network }: { network: CryptoNetworkView }) {
  return (
    <span
      title={`${network.symbol} on ${network.network} · fee ${network.estFee} · arrives ${network.estArrival}`}
      className="crypto-pill relative inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#0E1117] px-4 py-2.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-400/45 hover:bg-[#131822] hover:shadow-[0_8px_24px_rgba(16,185,129,0.16)]"
    >
      <CryptoTokenIcon
        symbol={network.symbol}
        accentHex={network.accentHex}
        network={network.network}
        size={28}
        glowing
      />
      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="text-[13px] font-bold tracking-tight text-white">{network.symbol}</span>
        <span className="text-[11px] font-medium text-slate-400">{network.network}</span>
      </span>
      {network.badge && (
        <span className="whitespace-nowrap rounded-full border border-emerald-500/25 bg-emerald-500/[0.12] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-emerald-300">
          {network.badge}
        </span>
      )}
      <span className="crypto-pill-tip absolute left-1/2 top-full z-20 mt-1 hidden whitespace-nowrap rounded-full border border-emerald-400/20 bg-[#0B0E14] px-2.5 py-1 text-[10px] font-semibold tabular-nums text-emerald-200 shadow-[0_12px_30px_rgba(0,0,0,0.7)] md:block">
        {network.shortFee} · {network.shortArrival}
      </span>
    </span>
  );
}

function MarqueeGroup({ networks, duplicate }: { networks: CryptoNetworkView[]; duplicate?: boolean }) {
  return (
    <div
      className="flex w-max shrink-0 items-center gap-3.5 pr-3.5"
      aria-hidden={duplicate ? 'true' : undefined}
    >
      {networks.map((network) => (
        <MarqueePill key={`${duplicate ? 'dup-' : ''}${network.id}`} network={network} />
      ))}
    </div>
  );
}

export function CryptoNetworkMarquee() {
  return (
    <section
      aria-label="Supported crypto payout networks"
      className="relative z-10 border-y border-white/[0.06] bg-[#090B10]/70 py-3"
    >
      <div className="mx-auto mb-1 flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
        <p className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </span>
          Supported crypto payout rails
          <span className="hidden text-slate-700 sm:inline">·</span>
          <span className="hidden text-slate-500 sm:inline">Powered by NOWPayments</span>
        </p>
        <p className="hidden text-[10px] text-slate-600 sm:block">
          {CRYPTO_NETWORKS.length} networks · fees and arrival estimates from the live cashout config
        </p>
      </div>

      <div className="marquee-group group relative w-full select-none overflow-hidden py-1.5">
        <div className={`marquee-viewport relative w-full overflow-hidden pb-8 pt-1.5 ${EDGE_MASK}`}>
          <div className="animate-crypto-carousel group-hover:[animation-play-state:paused]">
            <MarqueeGroup networks={CRYPTO_NETWORKS} />
            <MarqueeGroup networks={CRYPTO_NETWORKS} duplicate />
          </div>
        </div>
      </div>
    </section>
  );
}
