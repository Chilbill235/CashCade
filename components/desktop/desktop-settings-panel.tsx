'use client';

import { useEffect, useState } from 'react';
import {
  BellRing,
  Check,
  FolderOpen,
  Loader2,
  Minimize2,
  Power,
  RefreshCw,
  Send,
  Monitor,
  type IconComponent,
} from '@/components/icons';
import { desktopBridge, type DesktopSettings } from '@/lib/desktop-client';

type ToggleKey = 'notificationsEnabled' | 'minimizeToTray' | 'startWithWindows' | 'desktopShortcut' | 'globalShortcut' | 'hardwareAcceleration';

const ROWS: Array<{ key: ToggleKey; label: string; description: string; icon: IconComponent }> = [
  {
    key: 'notificationsEnabled',
    label: 'Windows notifications',
    description: 'Show native Windows toasts for payouts, offers, login alerts and staff alerts.',
    icon: BellRing,
  },
  {
    key: 'minimizeToTray',
    label: 'Minimize to tray',
    description: 'The minimize button hides Cashcade to the tray. Closing the app always signs you out and exits.',
    icon: Minimize2,
  },
  {
    key: 'startWithWindows',
    label: 'Start with Windows',
    description: 'Open Cashcade automatically when you sign in to Windows.',
    icon: Power,
  },
  {
    key: 'desktopShortcut',
    label: 'Desktop shortcut',
    description: 'Keep a Cashcade shortcut on the Windows desktop.',
    icon: Monitor,
  },
  {
    key: 'globalShortcut',
    label: 'Quick show shortcut',
    description: 'Press Ctrl + Alt + C anywhere in Windows to show or hide Cashcade.',
    icon: Monitor,
  },
  {
    key: 'hardwareAcceleration',
    label: 'Hardware acceleration',
    description: 'Use the graphics card for smoother animations. Turn off if the window flickers; a restart is needed.',
    icon: RefreshCw,
  },
];

export function DesktopSettingsPanel() {
  const [bridgeReady, setBridgeReady] = useState(false);
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [version, setVersion] = useState('');
  const [restartNeeded, setRestartNeeded] = useState(false);

  useEffect(() => {
    const bridge = desktopBridge();
    if (!bridge) return;
    setBridgeReady(true);
    void bridge.getSettings().then(setSettings).catch(() => undefined);
    void bridge.getVersion().then(setVersion).catch(() => undefined);
    const off = bridge.onSettingsChanged((next) => setSettings(next));
    return off;
  }, []);

  if (!bridgeReady) return null;
  const bridge = desktopBridge();
  if (!bridge) return null;

  async function update(key: ToggleKey, value: boolean) {
    if (!bridge) return;
    setBusy(key);
    setMessage(null);
    try {
      const next = await bridge.updateSettings({ [key]: value });
      setSettings(next);
      if (next.requiresRestart) setRestartNeeded(true);
    } catch {
      setMessage('Could not save that Windows option. Try again.');
    } finally {
      setBusy(null);
    }
  }

  async function testNotification(kind: 'offer' | 'cashout' | 'security' = 'offer') {
    if (!bridge) return;
    setBusy('test');
    try {
      const result = await bridge.testNotification(kind);
      setMessage(result.message);
    } catch {
      setMessage('Could not send a Windows test notification.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="card overflow-hidden p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/12 text-mint-300">
            <Monitor className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Windows app features</p>
            <p className="text-[11px] text-slate-500">
              Desktop-only controls {version ? `· v${version}` : ''}
            </p>
          </div>
        </div>
        <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
          <Check className="h-3 w-3" /> Desktop
        </span>
      </div>

      <div className="mt-3">
        {ROWS.map((row) => {
          const Icon = row.icon;
          const checked = Boolean(settings?.[row.key]);
          return (
            <div key={row.key} className="flex items-start justify-between gap-3 border-b border-white/[0.055] py-3 last:border-0">
              <div className="flex min-w-0 items-start gap-2.5">
                <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-white">{row.label}</p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">{row.description}</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={row.label}
                disabled={!settings || busy === row.key}
                onClick={() => void update(row.key, !checked)}
                className="switch-track mt-0.5 shrink-0 disabled:opacity-50"
              >
                <span className="switch-knob" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void bridge.openSetup()} className="btn-ghost btn-sm">
          <Monitor className="h-3.5 w-3.5" /> Open app setup
        </button>
        <button type="button" onClick={() => void testNotification('offer')} disabled={busy === 'test'} className="btn-ghost btn-sm">
          {busy === 'test' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Test Windows alert
        </button>
        <button type="button" onClick={() => void testNotification('cashout')} disabled={busy === 'test'} className="btn-ghost btn-sm">
          Test payout alert
        </button>
        <button
          type="button"
          onClick={() => void bridge.openDownloadsFolder()}
          className="btn-ghost btn-sm"
        >
          <FolderOpen className="h-3.5 w-3.5" /> Open Downloads folder
        </button>
      </div>

      {restartNeeded && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2.5">
          <p className="text-[11px] text-amber-200">Restart Cashcade to apply the graphics setting.</p>
          <button type="button" onClick={() => void bridge.relaunch()} className="btn-ghost btn-sm">
            <RefreshCw className="h-3.5 w-3.5" /> Restart app
          </button>
        </div>
      )}

      {message && <p className="mt-3 text-[11px] text-slate-400">{message}</p>}
      <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
        The Windows app uses native Electron notifications instead of browser push. While the window is visible you get
        the in-app toast only; when it is hidden or in the tray, Windows shows a toast.
      </p>
    </div>
  );
}
