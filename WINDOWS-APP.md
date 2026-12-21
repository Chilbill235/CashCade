# Cashcade desktop app for Windows (.exe)

The desktop app is an Electron shell that opens the live site in its own window. It has no browser tabs or address bar. Updates on the site show up in the app at once.

## Run it from the project (no build step)

```bash
npm install
npm run exe:dev
```

By default it opens `https://cash-cade.vercel.app`. To point at another server:

```bash
set CASHCADE_APP_URL=https://your-domain.com   # cmd
$env:CASHCADE_APP_URL="https://your-domain.com" # PowerShell
npm run exe:dev
```

For the live site, change `APP_URL` in `electron/main.cjs` before you build.

## Build the installer and a portable .exe

```bash
npm run exe:build
```

This uses `electron-builder` and writes files to `dist-electron/`:

- `Cashcade-<version>-x64.exe` — installer with Start Menu and desktop shortcuts.
- `Cashcade-Portable-<version>.exe` — one file, no install needed.

The first build downloads Electron and the NSIS toolchain, so it needs internet access and takes a few minutes.

## Notes

- The window size starts at 1360×880. It can shrink to phone width.
- Links to other sites open in your normal browser.
- Push notifications in the desktop app use the site's web push. Click **Enable push** in Settings inside the app.
- The `.exe` is not code-signed. Windows SmartScreen may show a warning. Choose **More info → Run anyway**, or sign the build with your own code-signing certificate.
