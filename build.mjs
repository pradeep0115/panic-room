// Minimal build/dev script (esbuild). Usage:
//   node build.mjs                 -> production build into dist/
//   node build.mjs --release       -> clean release build without .map files (smaller Android AAB / web deploy)
//   node build.mjs --watch --serve -> dev server on http://localhost:5173
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync, createReadStream, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const args = new Set(process.argv.slice(2));
const watch = args.has('--watch');
const release = args.has('--release') || args.has('--no-sourcemap');
const serve = args.has('--serve') || args.has('--serve-only');
const outdir = 'dist';

mkdirSync(outdir, { recursive: true });

const options = {
  entryPoints: ['src/main.tsx'],
  bundle: true,
  outfile: `${outdir}/app.js`,
  jsx: 'automatic',
  platform: 'browser',
  target: ['es2020', 'chrome90', 'safari15'],
  minify: !watch,
  sourcemap: watch ? 'inline' : release ? false : true,
  define: { 'process.env.NODE_ENV': watch ? '"development"' : '"production"' },
  logLevel: 'info',
};

function copyStatic() {
  writeFileSync(`${outdir}/index.html`, readFileSync('index.html', 'utf8'));
  if (existsSync('public')) cpSync('public', outdir, { recursive: true });
  if (release) {
    for (const f of [`${outdir}/app.js.map`, `${outdir}/app.css.map`]) {
      if (existsSync(f)) rmSync(f, { force: true });
    }
  }
}

if (!args.has('--serve-only')) {
  if (watch) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
  } else {
    const r = await esbuild.build({ ...options, metafile: true });
    const bytes = Object.values(r.metafile.outputs).reduce((a, o) => a + o.bytes, 0);
    console.log(`bundle: ${(bytes / 1024).toFixed(1)} KiB${release ? ' (release, no sourcemaps)' : ' (incl. sourcemap)'}`);
  }
  copyStatic();
}

if (serve) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.map': 'application/json', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const port = Number(process.env.PORT || 5173);
  createServer((req, res) => {
    let p = normalize(decodeURIComponent((req.url || '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
    if (p === '/' || p === '\\') p = '/index.html';
    const f = join(outdir, p);
    if (!existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' });
    createReadStream(f).pipe(res);
  }).listen(port, () => console.log(`serving dist on http://localhost:${port}`));
}
