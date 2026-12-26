// Development: the API on 4747 (restarts on change) and Vite with hot reload on 4748.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from '../src/server/engine.ts';

const kids = [
  spawn(process.execPath, ['--watch-path=src/server', '--watch-path=src/core', join(ROOT, 'scripts', 'start.ts'), '--no-open'], { cwd: ROOT, stdio: 'inherit' }),
  spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')], { cwd: ROOT, stdio: 'inherit' }),
];
console.log('\nOpen the /open?key=... link that is printed below, but on port 4748 instead of 4747.\n');
const stop = () => { for (const k of kids) k.kill('SIGTERM'); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop); for (const k of kids) k.on('exit', stop);
