/**
 * Monetag SDK bridge. Configuration comes from the owner console at runtime
 * (stored in provider_state) or from NEXT_PUBLIC_MONETAG_* env vars. When both
 * are missing no fake third-party script is loaded; the UI falls back to its
 * built-in sponsor card and says so honestly.
 */
export type MonetagPublicConfig = {
  zoneId: string;
  sdkUrl: string;
  clickUrl: string;
  configured: boolean;
  clickConfigured: boolean;
};

type MonetagConfig = {
  zone: string;
  sdkUrl: string;
  clickUrl: string;
  fn: string;
};

let runtime: Partial<MonetagPublicConfig> | null = null;
let cached: MonetagConfig | null | undefined;
let loading: Promise<boolean> | null = null;

function sanitizeZone(value: string | undefined): string {
  return (value ?? '').trim().replace(/[^a-zA-Z0-9_]/g, '').slice(0, 64);
}

function sanitizeUrl(value: string | undefined): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
}

/** Keep the browser config in sync with the latest /api/ads response. */
export function configureMonetag(config: Partial<MonetagPublicConfig> | null | undefined) {
  if (!config) return;
  const next = {
    zoneId: sanitizeZone(config.zoneId),
    sdkUrl: sanitizeUrl(config.sdkUrl),
    clickUrl: sanitizeUrl(config.clickUrl),
  };
  const previous = runtime;
  if (
    previous &&
    previous.zoneId === next.zoneId &&
    previous.sdkUrl === next.sdkUrl &&
    previous.clickUrl === next.clickUrl
  ) {
    return;
  }
  runtime = next;
  cached = undefined;
  loading = null;
}

export function getMonetagConfig(): MonetagConfig | null {
  if (cached !== undefined) return cached;
  const zone = sanitizeZone(
    runtime?.zoneId || process.env.NEXT_PUBLIC_MONETAG_ZONE_ID,
  );
  const sdkUrl = sanitizeUrl(
    runtime?.sdkUrl || process.env.NEXT_PUBLIC_MONETAG_SDK_URL,
  );
  const clickUrl = sanitizeUrl(
    runtime?.clickUrl || process.env.NEXT_PUBLIC_MONETAG_CLICK_URL,
  );
  cached = zone && sdkUrl
    ? { zone, sdkUrl, clickUrl, fn: `show_${zone}` }
    : null;
  return cached;
}

export function monetagConfigured(): boolean {
  return Boolean(getMonetagConfig());
}

export function monetagClickUrl(): string {
  return getMonetagConfig()?.clickUrl || sanitizeUrl(runtime?.clickUrl || process.env.NEXT_PUBLIC_MONETAG_CLICK_URL);
}

function handler(): ((options?: Record<string, unknown>) => unknown) | null {
  const config = getMonetagConfig();
  if (!config || typeof window === 'undefined') return null;
  const value = (window as unknown as Record<string, unknown>)[config.fn];
  return typeof value === 'function' ? (value as (options?: Record<string, unknown>) => unknown) : null;
}

export function hasMonetagHandler(): boolean {
  return Boolean(handler());
}

export function loadMonetag(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const config = getMonetagConfig();
  if (!config) return Promise.resolve(false);
  if (handler()) return Promise.resolve(true);
  if (loading) return loading;

  loading = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-cashcade-monetag]');
    // A changed zone/script replaces the old SDK tag instead of leaving two
    // Monetag loaders fighting over the page.
    if (existing && (existing.src !== config.sdkUrl || existing.dataset.zone !== config.zone)) {
      existing.remove();
    }
    const script =
      existing && existing.isConnected && existing.src === config.sdkUrl ? existing : document.createElement('script');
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

    if (!script.isConnected) {
      script.src = config.sdkUrl;
      script.async = true;
      script.dataset.cashcadeMonetag = '1';
      script.dataset.zone = config.zone;
      script.dataset.sdk = config.fn;
      script.dataset.cfasync = 'false';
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

/**
 * Opens a real Monetag ad. `type: 'click'` is used by the click-ad block and
 * `type: 'rewarded'` / interstitial by the sponsored break. Returns false when
 * Monetag is not configured, still blocked, or the SDK reported a failure so
 * the caller can show the fallback instead of pretending an ad played.
 */
export async function showMonetagAd(
  options: { ymid?: string; type?: 'rewarded' | 'interstitial' | 'click' } = {},
): Promise<boolean> {
  if (!(await loadMonetag())) return false;
  const show = handler();
  if (!show) return false;
  try {
    const result = await show({
      ymid: options.ymid,
      requestVar: options.type === 'click' ? 'click_ad' : 'sponsored_break',
      ...(options.type ? { type: options.type } : {}),
    });
    return result !== false;
  } catch {
    return false;
  }
}

/**
 * Opens a click ad inside the current user gesture. If the SDK is ready it is
 * used first; otherwise the configured direct Monetag click URL opens in a new
 * tab, which is what keeps the click monetized when the SDK is still loading.
 */
export async function openMonetagClick(ymid?: string): Promise<boolean> {
  if (hasMonetagHandler()) return showMonetagAd({ ymid, type: 'click' });
  const url = monetagClickUrl();
  if (url && typeof window !== 'undefined') {
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (opened) return true;
  }
  const shown = await showMonetagAd({ ymid, type: 'click' });
  if (shown) return true;
  const fallback = monetagClickUrl();
  if (fallback && typeof window !== 'undefined') {
    window.open(fallback, '_blank', 'noopener,noreferrer');
    return true;
  }
  return false;
}
