// Helper of proposals.test.ts: accepts one proposal and dies at one exact moment. It works only on the folder it is given.
import { Engine } from '../src/server/engine.ts';
const [dir, id, pid, when] = process.argv.slice(2) as [string, string, string, 'first file' | 'after commit' | 'race']; const e = new Engine(dir); const die = () => process.kill(process.pid, 'SIGKILL');
if (when === 'first file') { const emit = e.store.emit.bind(e.store); e.store.emit = ((...a: Parameters<typeof emit>) => { if (a[0] === 'firmware.files.changed') die(); return emit(...a); }) as typeof e.store.emit; }
if (when === 'after commit') { const db = e.store.db; const tx = db.tx.bind(db); let depth = 0; db.tx = (<T>(fn: () => T): T => { depth++; try { return tx(fn); } finally { if (!--depth) die(); } }) as typeof db.tx; }
const pr = e.store.proposal(id, pid); const version = e.store.project(id).version;
if (when === 'race') { process.stdout.write('ready\n'); await new Promise((r) => process.stdin.once('data', r)); }
try { e.decide(id, pid, version, pr.items.map((i) => i.id), []); process.stdout.write('accepted\n'); } catch (x) { process.stdout.write(`refused ${(x as Error).message}\n`); }
e.close(); process.exit(0);
