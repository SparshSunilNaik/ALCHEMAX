// Backs up all projects, also while ALCHEMAX runs. Usage: npm run backup [-- folder]   or   npm run backup -- --check folder
import { join, relative } from 'node:path';
import { checkBackup, makeBackup } from '../src/server/backup.ts';
import { ROOT, VERSION } from '../src/server/engine.ts';

const a = process.argv.slice(2); const show = (p: string) => relative(process.cwd(), p) || '.';
try {
  if (a[0] === '--check') { if (!a[1]) throw new Error('Name the backup folder'); const m = checkBackup(a[1]); console.log(`Intact: ${m.projects} projects, ${m.files.length} files, made ${m.created} with ALCHEMAX ${m.app}.`); }
  else { const r = makeBackup(process.env.ALCHEMAX_DATA ?? join(ROOT, 'data'), VERSION, a[0]); checkBackup(r.dir); console.log(`Backed up ${r.manifest.projects} projects and ${r.manifest.files.length - 1} project files, and read them back.\n  ${show(r.dir)}\nA backup on the same disk does not survive the disk. Copy it somewhere else as well.`); }
} catch (e) { console.error((e as Error).message); process.exit(1); }
