import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
/** The browser itself enforces "local only": no script, connection or form may reach another site. */
const CSP = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:", "connect-src 'self'", "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'"].join('; ');

const csp = (): Plugin => ({
  name: 'csp', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
});
/** Writes sw.js after the build, listing every file, so the app opens with no network. */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build',
  closeBundle() {
    const files = (readdirSync('dist', { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.endsWith('.map')).map((f) => relative('dist', join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
    const src = readFileSync('sw.template.js', 'utf8'), hash = createHash('sha256').update(src);
    for (const f of files) hash.update(f).update(readFileSync(join('dist', f)));
    const list = files.map((f) => (f === 'index.html' ? './' : `./${f}`));
    writeFileSync('dist/sw.js', src.replace('__HASH__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
  },
});
export default defineConfig({
  base: './', plugins: [csp(), offline()], define: { __VERSION__: JSON.stringify(version) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { target: 'es2022', sourcemap: true, modulePreload: { polyfill: false } },
});
