/**
 * Windows build download links.
 *
 * The .exe files are about 150-180 MB each, which is larger than the GitHub
 * file limit and too heavy for the git repository. They live as assets on the
 * GitHub Releases page instead. The site links straight to the newest build.
 */
export const DESKTOP_DOWNLOAD_URLS = {
  installer: 'https://github.com/Chilbill235/CashCade/releases/latest/download/Cashcade-Setup.exe',
  portable: 'https://github.com/Chilbill235/CashCade/releases/latest/download/Cashcade-Portable.exe',
} as const;

export const DESKTOP_APP_VERSION = '1.1.0';

export const DESKTOP_EDITIONS = {
  installer: {
    id: 'installer',
    label: 'Installer',
    file: 'Cashcade-Setup.exe',
    sizeLabel: '184 MB',
    approximateBytes: 184 * 1024 * 1024,
    recommendation: 'Recommended',
    description:
      'Guided Windows setup with Start Menu shortcut, optional desktop shortcut, startup and tray choices.',
  },
  portable: {
    id: 'portable',
    label: 'Portable',
    file: 'Cashcade-Portable.exe',
    sizeLabel: '156 MB',
    approximateBytes: 156 * 1024 * 1024,
    recommendation: 'No install',
    description:
      'One file that runs from any folder or USB drive. No shortcuts or uninstall entry are created.',
  },
} as const;

export type DesktopEditionId = keyof typeof DESKTOP_EDITIONS;
