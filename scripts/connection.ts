// Is an AI program connected to this copy of ALCHEMAX? Reads the note that the server left, and starts and changes nothing.
// Usage: npm run connection
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CLIENT_IDS } from '../src/server/clients.ts';
import { ROOT, VERSION } from '../src/server/engine.ts';
import { linkView, START, startIn } from '../src/server/links.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import { PROVIDERS } from '../src/core/providers.ts';

const data = resolve(process.env.ALCHEMAX_DATA ?? join(ROOT, 'data')); const file = join(data, 'alchemax.db'); let db: DatabaseSync | null = null;
try { if (existsSync(file)) { db = new DatabaseSync(file, { readOnly: true }); db.exec('PRAGMA busy_timeout=5000'); db.prepare('SELECT COUNT(*) FROM settings').get(); } } catch (e) { console.error(`The data in ${data} could not be read, so nobody can say whether a program is connected: ${(e as Error).message}`); process.exit(1); }
const book = { setting: (k: string, or: string) => (db?.prepare('SELECT value FROM settings WHERE key=?').get(k) as { value: string } | undefined)?.value ?? or, setSetting: () => undefined };
console.log(`This copy: ALCHEMAX ${VERSION}, ${MCP_TOOLS.length} tools\nFolder:    ${ROOT}\nData:      ${data}${db ? '' : ' (nothing stored yet)'}\n`);
for (const id of CLIENT_IDS) {
  const l = linkView(book, id, VERSION); console.log(`${PROVIDERS.find((p) => p.id === id)?.name ?? id}: ${l?.open ? `connected now, ${l.tools} tools${l.old ? '. An open connection still runs an earlier version, so start the program again' : ''}` : l ? `not connected now, last on ${l.at.slice(0, 16).replace('T', ' ')} UTC to version ${l.version}` : 'has not connected to this copy'}\n  ${startIn(ROOT, START[id])}`);
}
db?.close();
