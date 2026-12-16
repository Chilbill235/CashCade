import Link from 'next/link';
import { ArrowRight, ExternalLink } from '@/components/icons';
import { ReceiptCopyButton } from './copy-button';

export function MobileReceiptStickyBar({
  explorerUrl,
  confirmed,
}: {
  explorerUrl: string | null;
  confirmed: boolean;
}) {
  const showExplorer = confirmed && Boolean(explorerUrl);

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0B0D13]/90 px-4 pb-[calc(0.75rem_+_env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:hidden">
      <div className="mx-auto flex max-w-xl items-center gap-2.5">
        <ReceiptCopyButton variant="icon" label="Copy link" copiedLabel="Copied" ariaLabel="Copy receipt link" />
        {showExplorer ? (
          <a
            href={explorerUrl!}
            target="_blank"
            rel="noreferrer"
            className="press btn-primary min-h-[44px] flex-1 justify-center py-2.5 text-sm"
          >
            View on Explorer <ExternalLink className="h-4 w-4" />
          </a>
        ) : (
          <Link
            href="/signup"
            className="press btn-primary min-h-[44px] flex-1 justify-center py-2.5 text-sm"
          >
            Start Earning on Cashcade <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
