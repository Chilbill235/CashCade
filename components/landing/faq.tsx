import Link from 'next/link';
import { ArrowRight, ChevronDown } from '@/components/icons';

export const FAQ_ITEMS = [
  {
    question: 'How do I get paid?',
    answer:
      'Cash out to a crypto wallet through NOWPayments. Choose USDT, BTC, ETH, SOL or another supported coin, then paste your wallet address. Your first cashout unlocks at $10.00.',
  },
  {
    question: 'Do I need a bank account?',
    answer:
      'No. Cashcade pays in crypto only. You need a wallet address for the coin and network you choose. Always check that the address matches the network before you submit.',
  },
  {
    question: 'How fast are payouts?',
    answer:
      'Most payouts are queued as soon as they are approved. The final time depends on the network. Your withdrawals page shows the status, transaction hash and explorer link while it updates.',
  },
  {
    question: 'How are offers verified?',
    answer:
      'Offers are checked on the server. Answers stay on the server until you submit, and credits are idempotent, so a retry cannot pay you twice or charge you twice.',
  },
  {
    question: 'What if an offer does not credit?',
    answer:
      'Open the offer from your dashboard and check its status first. If it still looks wrong, contact support from your account with the offer name and the time you completed it.',
  },
  {
    question: 'Is my account secure?',
    answer:
      'You can turn on an authenticator app, approve new devices and get an email alert for security changes. Cashcade never asks for your password or authenticator code by email.',
  },
] as const;

export function Faq() {
  return (
    <section id="faq" className="relative z-10 border-y border-white/[0.06] bg-ink-900/40 py-14 sm:py-20">
      <div className="shell max-w-4xl">
        <div className="text-center">
          <p className="eyebrow">Questions</p>
          <h2 className="h-display mt-2 text-2xl font-semibold sm:text-4xl">Straight answers before you start.</h2>
          <p className="mx-auto mt-3 max-w-xl text-[13px] leading-relaxed text-slate-400 sm:text-sm">
            The short version: complete real offers, get verified, and cash out in crypto. Here are the details people
            ask about most.
          </p>
        </div>

        <div className="mt-8 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.02]">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="group px-4 py-1 sm:px-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-[13px] font-semibold text-white outline-none transition hover:text-mint-200 sm:text-sm [&::-webkit-details-marker]:hidden">
                {item.question}
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition duration-200 group-open:rotate-180 group-open:text-mint-300" />
              </summary>
              <p className="max-w-3xl pb-4 text-[12.5px] leading-relaxed text-slate-400 sm:text-[13px]">{item.answer}</p>
            </details>
          ))}
        </div>

        <div className="mt-6 flex flex-col items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-4 text-center sm:flex-row sm:text-left">
          <p className="text-[12.5px] leading-relaxed text-slate-400">
            Still unsure? Create a free account and explore the offer wall before you complete anything.
          </p>
          <Link href="/signup" className="btn-ghost btn-sm shrink-0 justify-center">
            Create account
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
