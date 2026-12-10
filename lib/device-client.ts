'use client';

export type ClientDevice = {
  id: string;
  fingerprint: string;
  platform: string;
  timezone: string;
  language: string;
  screen: string;
  touch: boolean;
  memory?: number;
};

const KEY = 'cashcade_device_id';

function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/** "Safari on iPhone" — short, human label shared by push and login flows. */
export function clientDeviceLabel(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser';
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Windows/.test(ua)
            ? 'Windows'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Unknown OS';
  return `${browser} on ${os}`;
}

export function getClientDevice(): ClientDevice {
  let id = '';
  try {
    id = localStorage.getItem(KEY) ?? '';
    if (!id) {
      id = uuid();
      localStorage.setItem(KEY, id);
    }
  } catch {
    id = uuid();
  }

  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const screenValue = typeof window !== 'undefined' ? `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}` : '';
  const timezone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      return '';
    }
  })();
  // Deliberately excludes the random localStorage id: this is the *hardware*
  // signature, so clearing site storage changes the id but not this value, and
  // a device ban stored against it still matches.
  const fingerprint = [
    nav?.userAgent ?? '',
    nav?.platform ?? '',
    nav?.language ?? '',
    screenValue,
    timezone,
    String(nav?.hardwareConcurrency ?? ''),
    String((nav as Navigator & { deviceMemory?: number })?.deviceMemory ?? ''),
  ].join('|');

  return {
    id,
    fingerprint,
    platform: nav?.platform ?? '',
    timezone,
    language: nav?.language ?? '',
    screen: screenValue,
    touch: Boolean(nav?.maxTouchPoints),
    memory: (nav as Navigator & { deviceMemory?: number })?.deviceMemory,
  };
}
