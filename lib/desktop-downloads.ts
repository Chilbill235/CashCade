/**
 * Windows build download links.
 *
 * The .exe files are about 150-180 MB each, which is larger than the GitHub
 * file limit and too heavy for the git repository. They live as assets on the
 * GitHub Releases page instead, and the site links straight to the newest
 * release. Re-upload the assets after a new `npm run exe:build`:
 *
 *   gh release upload desktop-latest dist-electron/Cashcade-Portable-1.0.0.exe#Cashcade-Portable.exe --clobber
 *   gh release upload desktop-latest dist-electron/Cashcade-1.0.0-x64.exe#Cashcade-Setup.exe --clobber
 */
export const DESKTOP_DOWNLOAD_URLS = {
  installer: 'https://github.com/Chilbill235/CashCade/releases/latest/download/Cashcade-Setup.exe',
  portable: 'https://github.com/Chilbill235/CashCade/releases/latest/download/Cashcade-Portable.exe',
} as const;
