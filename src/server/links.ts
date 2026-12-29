// Which AI program is connected to this copy of ALCHEMAX, and since when. A person with two copies could not tell which one a program had found.
// It is a note for the owner and no permission: nothing here decides what a program may do.
import { uptime } from 'node:os';
import type { ClientId } from './clients.ts';

/** What the settings of one data folder can do. */
interface Book { setting(key: string, fallback: string): string; setSetting(key: string, value: string, quiet?: boolean): void }
export interface Link { /** When it last connected. */ at: string; /** The version of ALCHEMAX that answered it. */ version: string; tools: number; /** The processes that serve it. Several windows can be open. */ open: { pid: number; at: string; version: string; tools: number }[] }
export interface LinkView { at: string; version: string; tools: number; /** How many connections are open now. */ open: number; /** An open connection still runs the program as it was before an update. */ old: boolean }

const keyOf = (who: ClientId) => `link.${who}`;
/** A process of this user that runs since the note was written. After a restart of the computer the numbers belong to others. */
const runs = (x: { pid: number; at: string }): boolean => { if (Date.parse(x.at) < Date.now() - uptime() * 1000) return false; try { process.kill(x.pid, 0); return true; } catch { return false; } };
export function linkOf(b: Book, who: ClientId): Link | null {
  try {
    const x = JSON.parse(b.setting(keyOf(who), 'null')) as Link | null; if (!x || typeof x.at !== 'string' || !Number.isFinite(Date.parse(x.at)) || typeof x.version !== 'string' || !Number.isInteger(x.tools) || !Array.isArray(x.open)) return null;
    return { at: x.at, version: x.version, tools: x.tools, open: x.open.filter((o) => o && Number.isInteger(o.pid) && o.pid > 0 && typeof o.at === 'string' && typeof o.version === 'string' && runs(o)) };
  } catch { return null; }
}
export function linked(b: Book, who: ClientId, x: { version: string; tools: number; pid?: number }): void {
  const at = new Date().toISOString(); const pid = x.pid ?? process.pid; const rest = (linkOf(b, who)?.open ?? []).filter((o) => o.pid !== pid); b.setSetting(keyOf(who), JSON.stringify({ at, version: x.version, tools: x.tools, open: [...rest, { pid, at, version: x.version, tools: x.tools }].slice(-20) } satisfies Link), true);
}
export function unlinked(b: Book, who: ClientId, pid = process.pid): void { const l = linkOf(b, who); if (l) b.setSetting(keyOf(who), JSON.stringify({ ...l, open: l.open.filter((o) => o.pid !== pid) }), true); }
export function linkView(b: Book, who: ClientId, version: string): LinkView | null { const l = linkOf(b, who); return l && { at: l.at, version: l.version, tools: l.tools, open: l.open.length, old: l.open.some((o) => o.version !== version) }; }

/** The command that starts a program in the folder of this copy. The folder decides which copy it finds. */
export function startIn(folder: string, cmd: string, win = process.platform === 'win32'): string { return win ? `cd /d "${folder}" && ${cmd}` : `cd '${folder.replaceAll("'", `'\\''`)}' && ${cmd}`; }
export const START: Record<ClientId, string> = { 'claude-code': 'claude', codex: 'codex', opencode: 'opencode --agent lab' };
