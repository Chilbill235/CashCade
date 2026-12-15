/**
 * Optional Monetag SDK bridge. The zone and script URL come from the Monetag
 * dashboard, so they are deployment settings, not hard-coded values. When they
 * are missing the app keeps using its built-in sponsored card.
 */
type MonetagConfig = {
  zone: string;
  sdkUrl: string;
  fn: string;
};

let cached: MonetagConfig | null | undefined;
let loading: Promise<boolean> | null = null;

export function getMonetagConfig(): MonetagConfig | null {
  if (cached !== undefined) return cached;
  const zone = (process.env.NEXT_PUBLIC_MONETAG_ZONE_ID ?? '').trim();
  const sdkUrl = (process.env.NEXT_PUBLIC_MONETAG_SDK_URL ?? '').trim();
  cached = zone && sdkUrl ? { zone, sdkUrl, fn: `show_${zone}` } : null;
  return cached;
}

export function monetagConfigured(): boolean {
  return Boolean(getMonetagConfig());
}

function handler(): ((options?: Record<string, unknown>) => unknown) | null {
  const config = getMonetagConfig();
  if (!config || typeof window === 'undefined') return null;
  const value = (window as unknown as Record<string, unknown>)[config.fn];
  return typeof value === 'function' ? (value as (options?: Record<string, unknown>) => unknown) : null;
}

export function loadMonetag(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const config = getMonetagConfig();
  if (!config) return Promise.resolve(false);
  if (handler()) return Promise.resolve(true);
  if (loading) return loading;

  loading = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-cashcade-monetag]');
    const script = existing ?? document.createElement('script');
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(Boolean(handler())), 8_000);

    script.addEventListener('load', () => finish(Boolean(handler())), { once: true });
    script.addEventListener('error', () => finish(false), { once: true });

    if (!existing) {
      script.src = config.sdkUrl;
      script.async = true;
      script.dataset.cashcadeMonetag = '1';
      script.dataset.zone = config.zone;
      script.dataset.sdk = config.fn;
      document.head.appendChild(script);
    }
  }).finally(() => {
    loading = null;
  });

  return loading;
}

export async function preloadMonetag(ymid?: string): Promise<boolean> {
  if (!(await loadMonetag())) return false;
  const show = handler();
  if (!show) return false;
  try {
    await show({ type: 'preload', ymid, requestVar: 'sponsored_break' });
    return true;
  } catch {
    return false;
  }
}

export async function showMonetagAd(options: { ymid?: string } = {}): Promise<boolean> {
  if (!(await loadMonetag())) return false;
  const show = handler();
  if (!show) return false;
  try {
    await show({ ymid: options.ymid, requestVar: 'sponsored_break' });
    return true;
  } catch {
    return false;
  }
}
