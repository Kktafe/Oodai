import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
/** The address of the owner's own helper, such as https://oodai-helper.name.workers.dev. Empty means the app has no server at all. */
const HELPER = (process.env.HELPER_URL ?? '').trim().replace(/\/+$/, '');
if (HELPER && !/^(https:\/\/[a-z0-9.-]+|http:\/\/localhost:\d+)$/.test(HELPER)) throw new Error('HELPER_URL must be a plain https address, without a path.');
/** The browser itself enforces this: no script, connection or form may reach another site than the helper and GitHub's API, which holds the locked copy for sync. */
const CSP = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:", `connect-src 'self' https://api.github.com${HELPER && ` ${HELPER}`}`, "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'"].join('; ');

const csp = (): Plugin => ({
  name: 'csp', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
});
/** Writes sw.js after the build, listing every file except the large speech files, which are an optional download, so the app opens with no network. */
const offline = (dist = 'dist'): Plugin => ({
  name: 'offline', apply: 'build', configResolved(c) { dist = c.build.outDir; },
  closeBundle() {
    const files = (readdirSync(dist, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.endsWith('.map') && !/\.(bin|wasm|txt)$/.test(f.name)).map((f) => relative(dist, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
    const src = readFileSync('sw.template.js', 'utf8'), hash = createHash('sha256').update(src);
    for (const f of files) hash.update(f).update(readFileSync(join(dist, f)));
    const list = files.map((f) => (f === 'index.html' ? './' : `./${f}`));
    writeFileSync(join(dist, 'sw.js'), src.replace('__HASH__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
  },
});
export default defineConfig({
  base: './', plugins: [csp(), offline()], define: { __VERSION__: JSON.stringify(version), __HELPER__: JSON.stringify(HELPER) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { target: 'es2022', sourcemap: true, modulePreload: { polyfill: false } },
});
