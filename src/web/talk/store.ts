// The conversations of this window. The server keeps them. What is here is a copy that the live stream keeps up to date.
import { useEffect } from 'react';
import type { Act, Block } from '../../core/talk.ts';
import type { TalkNews, ThreadView } from '../../server/talk.ts';
import type { Message, ThreadRow } from '../../server/threads.ts';
import { api, Box, wiringTab, fail, go, online, onTalk, opened, post, useBox } from '../api.ts';
import { follow, visit, type Where } from '../visit.ts';

export interface Room { view: ThreadView | null; list: ThreadRow[]; reading: boolean; loaded: boolean }
const rooms = new Map<string, Box<Room>>(); const none: Room = { view: null, list: [], reading: false, loaded: false };
const roomOf = (key: string) => { let b = rooms.get(key); if (!b) { b = new Box<Room>(none); rooms.set(key, b); } return b; };
const of = (project: string | null) => (project ? `?project=${project}` : '');
/** Text that was typed and not sent yet. It survives closing the panel and changing the page. */
const drafts = new Map<string, Box<string>>(); export const draftOf = (key: string) => { let b = drafts.get(key); if (!b) { b = new Box(''); drafts.set(key, b); } return b; };
/** What was typed while there was no project goes along to the first one. Without this it would be out of sight for good. True when something was moved. */
export function bring(key: string): boolean { const from = drafts.get(''); const to = draftOf(key); if (!key || !from?.v || to.v) return false; to.set(from.v); from.set(''); return true; }

export async function loadRoom(project: string | null, thread?: string) {
  const b = roomOf(project ?? ''); const before = b.v.view; try { const list = await api<ThreadRow[]>(`/threads${of(project)}`); const id = thread ?? (list.some((t) => t.id === b.v.view?.thread.id) ? b.v.view!.thread.id : list[0]?.id); const view = id ? await api<ThreadView>(`/threads/${id}`) : null; /* What happened while this was loading is newer than what was loaded. */ const now = b.v.view; b.set(!thread && now !== before ? { ...b.v, list, loaded: true } : { view, list, reading: false, loaded: true }); } catch (e) { fail(e); b.set({ ...b.v, loaded: true }); }
}
const put = <T extends { id: string }>(l: T[], x: T) => (l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? x : y)) : [...l, x]);
/** Where this window has just asked something, so that only this window follows an answer to another page. */
let asked: { thread: string; project: Where | null } | null = null;
onTalk((raw) => {
  const n = raw as TalkNews; for (const [key, b] of rooms) {
    const v = b.v.view; if (v?.thread.id !== n.thread) continue; if (n.is === 'gone') { void loadRoom(key || null); continue; }
    const view = n.is === 'message' ? { ...v, busy: true, messages: put(v.messages, n.message) } : n.is === 'run' ? { ...v, runs: put(v.runs, n.run) } : n.is === 'idle' ? { ...v, busy: false, ...(n.mind ? { mind: n.mind } : {}) } : { ...v, busy: true }; b.set({ ...b.v, view, reading: n.is === 'reading' || (b.v.reading && n.is !== 'message' && n.is !== 'idle') });
    if (n.is === 'idle') void api<ThreadRow[]>(`/threads${of(key || null)}`).then((list) => b.set({ ...b.v, list })).catch(() => {});
    if (n.is === 'message' && asked?.thread === n.thread) { const to = n.message.blocks.find((x): x is Extract<Block, { t: 'go' }> => x.t === 'go'); if (to) perform(to.to, asked.project); }
  }
});
/** News that was sent while nobody listened is gone, so the state is asked for whenever the line opens, and now and then while something is said to be running. */
opened.sub(() => { for (const [key, b] of rooms) if (b.v.loaded) void loadRoom(key || null); });
setInterval(() => { if (online.v) for (const b of rooms.values()) { const v = b.v.view; if (v?.busy) void api<ThreadView>(`/threads/${v.thread.id}`).then((n) => { const now = b.v.view; if (now?.thread.id === n.thread.id && (!n.busy || n.messages.length > now.messages.length)) b.set({ ...b.v, view: n, reading: false }); }).catch(() => {}); } }, 3000);

export function useRoom(project: string | null): Room { const b = roomOf(project ?? ''); const r = useBox(b); useEffect(() => { if (!b.v.loaded) void loadRoom(project); }, [b, project]); return r; }
export async function say(project: Where | null, text: string, selected: string | null, pressed = false): Promise<boolean> {
  const key = project?.id ?? ''; const b = roomOf(key); try { if (!b.v.view) { const view = await post<ThreadView>('/threads', { project: key || null }); b.set({ ...b.v, view, loaded: true }); } const v = b.v.view!; asked = { thread: v.thread.id, project }; const m = await post<Message>(`/threads/${v.thread.id}/messages`, { text, selected, pressed }); const now = b.v.view!; if (!now.messages.some((x) => x.id === m.id)) b.set({ ...b.v, view: { ...now, busy: true, messages: put(now.messages, m) } }); return true; } catch (e) { fail(e); return false; }
}
export async function press(project: Where | null, message: string, act: Act) { const v = roomOf(project?.id ?? '').v.view; if (!v) return; asked = { thread: v.thread.id, project }; try { await post(`/threads/${v.thread.id}/press`, { message, do: act }); } catch (e) { fail(e); } }
export const cancel = async (project: string | null) => { const v = roomOf(project ?? '').v.view; if (v) try { await post(`/threads/${v.thread.id}/cancel`); } catch (e) { fail(e); } };
/** The owner chooses who reads the messages of this conversation. A conversation is started when there is none yet. */
export async function choose(project: string | null, choice: string, all = false) { const b = roomOf(project ?? ''); try { if (!b.v.view) b.set({ ...b.v, view: await post<ThreadView>('/threads', { project }), loaded: true }); const n = await post<ThreadView>(`/threads/${b.v.view!.thread.id}/reader`, { choice, all }); if (b.v.view?.thread.id === n.thread.id) b.set({ ...b.v, view: n }); } catch (e) { fail(e); } }
export async function letGo(project: string | null) { const b = roomOf(project ?? ''); const v = b.v.view; if (!v) return; try { const n = await post<ThreadView>(`/threads/${v.thread.id}/let-go`); if (b.v.view?.thread.id === n.thread.id) b.set({ ...b.v, view: n }); } catch (e) { fail(e); } }
export async function fresh(project: string | null) { try { const v = await post<ThreadView>('/threads', { project }); await loadRoom(project, v.thread.id); } catch (e) { fail(e); } }
export async function forget(project: string | null, thread: string) { try { await api(`/threads/${thread}`, 'DELETE'); await loadRoom(project); } catch (e) { fail(e); } }

const VIEW = new Set(['assembly', 'exploded', 'architecture', 'electrical', 'diagnostics']); const TOOL = new Set(['power', 'rules', 'pins', 'datasheet', 'build', 'readings', 'notes', 'proposals', 'activity']); const TAB: Record<string, string> = { requirements: 'requirements', revisions: 'history' }; const PAGE: Record<string, string> = { owned: '/components/owned', builds: '/components/owned/builds' };
/** What a button does in this window. Everything that changes something goes to the server instead. */
export function perform(a: Act, p: Where | null) {
  if (a.act === 'go') return go(a.to); if (a.act === 'part') { if (p) visit(p, { part: a.ref }); return; } if (a.act !== 'open') return; const part = a.ref ? { part: a.ref } : {};
  if (a.tab) wiringTab.set(a.tab); if (p && TOOL.has(a.place)) return visit(p, { ...part, tool: a.place }); if (p && VIEW.has(a.place)) return visit(p, { ...part, view: a.place }); if (p && TAB[a.place]) return follow(p, { tab: TAB[a.place]! }); go(PAGE[a.place] ?? `/${a.place}`);
}
export const inWindow = (a: Act) => a.act === 'go' || a.act === 'part' || a.act === 'open';
