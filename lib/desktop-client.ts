export type DesktopSettings = {
  notificationsEnabled: boolean;
  minimizeToTray: boolean;
  startWithWindows: boolean;
  globalShortcut: boolean;
  hardwareAcceleration: boolean;
  desktopShortcut?: boolean;
  setupComplete?: boolean;
  requiresRestart?: boolean;
};

export type DesktopBridge = {
  isDesktop: true;
  platform: string;
  getVersion: () => Promise<string>;
  getSettings: () => Promise<DesktopSettings>;
  updateSettings: (patch: Partial<DesktopSettings>) => Promise<DesktopSettings>;
  enablePush: () => Promise<{ ok: boolean; message: string }>;
  disablePush: () => Promise<{ ok: boolean; message: string }>;
  pushEnabled: () => Promise<boolean>;
  testNotification: (kind?: string) => Promise<{ ok: boolean; message: string }>;
  openDownloadsFolder: () => Promise<{ ok: boolean }>;
  openExternal: (url: string) => Promise<{ ok: boolean }>;
  relaunch: () => Promise<void>;
  showWindow: () => Promise<{ ok: boolean }>;
  openSetup: () => Promise<{ ok: boolean }>;
  onSettingsChanged: (callback: (settings: DesktopSettings) => void) => () => void;
  onNavigate: (callback: (url: string) => void) => () => void;
};

export function desktopBridge(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { cashcadeDesktop?: DesktopBridge }).cashcadeDesktop;
  return bridge && bridge.isDesktop ? bridge : null;
}

export function isDesktopApp(): boolean {
  return desktopBridge() !== null;
}
