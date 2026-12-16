/**
 * Workaround for React issue #37321.
 *
 * With streaming SSR and cached client chunks, React hydration can start while
 * the browser is still parsing the HTML shell. The scheduler then walks a
 * half-built DOM and throws a false fatal React #418 ("server rendered HTML
 * didn't match the client"), wiping the server HTML and re-rendering on the
 * client. The server HTML is correct; it is a timing race between the HTML
 * parser and React's task loop.
 *
 * This applies the verified gate from the issue: defer scheduler work while
 * `document.readyState === 'loading'` (or while streamed reveals are queued).
 * Patch upstream: https://github.com/react/react/pull/37835
 *
 * Runs from `postinstall`. It is idempotent and never fails an install.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const MARKER = '/* cashcade-hydration-gate */';
const NEEDLE = 'function performWorkUntilDeadline() {';
const GATE = `
${MARKER}
  if (
    "undefined" !== typeof document &&
    null !== document &&
    ("loading" === document.readyState ||
      ("undefined" !== typeof window && null != window.$RB && 0 < window.$RB.length))
  ) {
    if (isMessageLoopRunning) localSetTimeout(performWorkUntilDeadline, 8);
    return;
  }`;

const targets = [
  'node_modules/scheduler/cjs/scheduler.production.js',
  'node_modules/scheduler/cjs/scheduler.development.js',
  'node_modules/next/dist/compiled/scheduler/cjs/scheduler.production.js',
  'node_modules/next/dist/compiled/scheduler/cjs/scheduler.development.js',
];

let patched = 0;
for (const file of targets) {
  if (!existsSync(file)) continue;
  try {
    const source = readFileSync(file, 'utf8');
    if (source.includes(MARKER)) continue;
    if (!source.includes(NEEDLE)) continue;
    const next = source.replace(NEEDLE, `${NEEDLE}${GATE}`);
    writeFileSync(file, next);
    patched += 1;
  } catch (error) {
    console.warn(`[patch-scheduler] skipped ${file}: ${error.message}`);
  }
}

if (patched > 0) console.log(`[patch-scheduler] gated hydration task loop in ${patched} file(s)`);
