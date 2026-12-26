// Restores a backup into an empty folder. Usage: npm run restore -- backup-folder new-data-folder
// To put it in the place of existing data, stop ALCHEMAX and add --replace. The present data is moved aside, never deleted.
// Add --untrusted for a backup that somebody else made: no project may build, and AI clients may only read.
import { createInterface } from 'node:readline/promises';
import { existsSync } from 'node:fs';
import { checkBackup, restoreBackup } from '../src/server/backup.ts';

const a = process.argv.slice(2); const replace = a.includes('--replace'); const untrusted = a.includes('--untrusted'); const [from, to] = a.filter((x) => !x.startsWith('--'));
if (!from || !to) { console.error('Usage: npm run restore -- backup-folder new-data-folder [--replace] [--untrusted]'); process.exit(1); }
try {
  const m = checkBackup(from); console.log(`This backup holds ${m.projects} projects, made ${m.created} with ALCHEMAX ${m.app}. Every file is intact.`);
  if (replace && existsSync(to)) { if (!process.stdin.isTTY) throw new Error('Replacing existing data has to be confirmed by hand in a terminal.'); const r = createInterface({ input: process.stdin, output: process.stdout }); const said = await r.question(`The data in ${to} will be moved aside and replaced. Type "replace" to go on: `); r.close(); if (said.trim() !== 'replace') throw new Error('Nothing was changed.'); }
  const r = restoreBackup(from, to, { replace, untrusted }); console.log(`Restored.${r.kept ? ` The data from before is in ${r.kept}.` : ''}\nStart with it: ALCHEMAX_DATA="${to}" npm start`);
} catch (e) { console.error((e as Error).message); process.exit(1); }
