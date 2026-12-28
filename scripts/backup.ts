// Backs up all projects, also while ALCHEMAX runs. Usage: npm run backup [-- folder]   or   npm run backup -- --check folder
import { join, relative } from 'node:path';
import { checkBackup, damagedIn, makeBackup } from '../src/server/backup.ts';
import { ROOT, VERSION } from '../src/server/engine.ts';

const a = process.argv.slice(2); const show = (p: string) => relative(process.cwd(), p) || '.';
const warn = (l: string[]) => { if (l.length) console.log(`\nNot everything in it can be read:\n${l.map((x) => `  ${x}`).join('\n')}\nThe rest can be restored with --with-damaged. An older backup may have what is damaged here.`); };
try {
  if (a[0] === '--check') { if (!a[1]) throw new Error('Name the backup folder'); const m = checkBackup(a[1]); console.log(`Intact: ${m.projects} projects, ${m.files.length} files, made ${m.created} with ALCHEMAX ${m.app}.`); warn(damagedIn(a[1])); }
  else { const r = makeBackup(process.env.ALCHEMAX_DATA ?? join(ROOT, 'data'), VERSION, a[0]); checkBackup(r.dir); console.log(`Backed up ${r.manifest.projects} projects and ${r.manifest.files.length - 1} project files, and read them back.\n  ${show(r.dir)}\nA backup on the same disk does not survive the disk. Copy it somewhere else as well.`); warn(r.damaged); }
} catch (e) { console.error((e as Error).message); process.exit(1); }
