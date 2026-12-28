// Starts ALCHEMAX on this computer. Usage: npm start [-- --no-open]
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Engine, ROOT, VERSION } from '../src/server/engine.ts';
import { seed, startApp } from '../src/server/http.ts';

const [major = 0] = process.versions.node.split('.').map(Number);
if (major < 25) { console.error(`ALCHEMAX needs Node.js 25 or newer, best the long-term version 26. This is ${process.versions.node}. docs/RUNTIME.md says why.`); process.exit(1); }
const newest = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((m, x) => Math.max(m, x.isDirectory() ? newest(join(d, x.name)) : statSync(join(d, x.name)).mtimeMs), 0);
const built = join(ROOT, 'dist', 'index.html');
const stale = () => !existsSync(built) || statSync(built).mtimeMs < Math.max(newest(join(ROOT, 'src', 'web')), newest(join(ROOT, 'src', 'core')));
if (stale()) {
  console.log('Building the interface...');
  for (let i = 0; ; i++) {
    const r = spawnSync(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--logLevel', 'warn'], { cwd: ROOT, stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
    if (r.status === 0) break; /* A second start at the same moment waits for the build of the first one. */ const other = /another Vite build process/i.test(r.stderr ?? '');
    if (!other || i >= 60) { console.error(r.stderr ?? 'The interface could not be built.'); process.exit(1); }
    await new Promise((ok) => setTimeout(ok, 1000)); if (!stale()) break;
  }
}
const dataDir = process.env.ALCHEMAX_DATA ?? join(ROOT, 'data');
const port = Number(process.env.ALCHEMAX_PORT ?? 4747);
const engine = new Engine(dataDir);
seed(engine);
let app;
try { app = await startApp({ port, engine, dataDir }); } catch (e) {
  if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
  console.error(`Port ${port} is in use. ALCHEMAX may already be running at http://127.0.0.1:${port}. To use another port: ALCHEMAX_PORT=4748 npm start`); process.exit(1);
}
const link = `${app.url()}/open?key=${app.token}`;
console.log(`\nALCHEMAX ${VERSION}\n\n  ${app.url()}\n\nFirst time in this browser? Open this link once. Keep it to yourself:\n  ${link}\n\nPress Ctrl+C to stop.\n`);
if (!process.argv.includes('--no-open')) { const [cmd, args] = process.platform === 'darwin' ? ['open', [link]] : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', link]] : ['xdg-open', [link]]; spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
let stopping = false;
const stop = async () => { if (stopping) return; stopping = true; await app.close(); engine.close(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop); /* The terminal was closed. */ process.on('SIGHUP', stop);
