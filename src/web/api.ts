import type { WiringTab } from '../core/talk.ts';
import { useEffect, useSyncExternalStore } from 'react';
import type { CatalogPart } from '../core/catalog.ts';
import type { CheckReport } from '../core/checks.ts';
import type { RailBudget } from '../core/budget.ts';
import type { LabEvent } from '../core/events.ts';
import type { LearnLevel } from '../core/learn.ts';
import type { Effects } from '../core/effects.ts';
import type { Stop } from '../core/verdict.ts';
import type { Change, FindingDiff } from '../core/diff.ts';
import type { Level, ProjectDoc, Stage } from '../core/project.ts';
import type { AssemblyEntry, Measurement, Proposal } from '../server/store.ts';

export interface TaskRow { id: string; projectId: string | null; kind: string; engineer: string; room: string; title: string; status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'; actor: string; summary: string | null; result?: unknown; evidenceId: string | null; provider: string | null; session: string | null; tool: string | null; created: string; started: string | null; finished: string | null }
export interface ProjectCard { id: string; slug: string; name: string; stage: Stage; summary: string; parts: number; connections: number; checks: { total: number; passed: number }; measured: number; updated: string; trusted: boolean }
export interface EngineerState { id: string; current: TaskRow | null; lastDone: TaskRow | null; lastFailed: TaskRow | null; waiting: { id: string; title: string; projectId: string }[]; counts: Record<string, number> }
export interface AppState { version: string; seq: number; /** Names of the services that a search may ask. */ askable: string[]; /** Records that cannot be read. They were left out. */ damaged: string[]; engineers: EngineerState[]; active: TaskRow[]; projects: ProjectCard[]; archived: { id: string; slug: string; name: string }[]; settings: { level: LearnLevel; mcpWrite: string; mcpRun: string; mcpFree: string; reader: string; welcomed: string; research: string } }
export interface EvidenceRow { id: string; taskId: string | null; kind: string; level: Level; title: string; outcome: 'pass' | 'fail' | 'info'; tool: string; toolVersion: string; docVersion: number | null; created: string; summary: string; model?: string; /** Set when a part was replaced after this result. */ older: string | null; /** For the newest check and budget: does the design still give this result? */ now: 'same' | 'changed' | null; /** What it stands on that is another thing today. */ why?: string | null }
export interface EvidenceFull extends EvidenceRow { projectId: string | null; inputs: Record<string, unknown>; outputs: Record<string, unknown> }
export interface ArtifactRow { id: string; evidenceId: string | null; path: string; sha256: string; bytes: number; kind: string; created: string }
export type MeasurementRow = Measurement;
export interface ProjectView { project: { id: string; slug: string; name: string; stage: Stage; version: number; demo?: boolean; trusted: boolean; archived: boolean; created: string; updated: string; doc: ProjectDoc }; revisions: { number: number; label: string; note: string; stage: string; created: string }[]; evidence: EvidenceRow[]; artifacts: ArtifactRow[]; measurements: MeasurementRow[]; notes: { id: string; kind: string; title: string; body: string; actor: string; created: string }[]; proposals: (Proposal & { /** Items whose ground has changed since, with what it was. */ outdated: Record<string, string> })[]; assembly: AssemblyEntry[]; undo: { undo: string | null; redo: string | null; stays?: string[] }; tasks: TaskRow[]; parts: CatalogPart[]; /** For every open check a mark of what this page shows of it. A tick sends it along. */ seals: Record<string, string> }
export interface Comparison { from: number | 'now'; to: number | 'now'; changes: Change[]; findings: FindingDiff; effects: Effects; limits: string }
export interface Analysis { checks: CheckReport; rails: RailBudget[]; nets: { id: string; name: string; kind: 'power' | 'ground' | 'signal'; pins: { ref: string; pin: string }[]; connections: string[] }[] }

/** Saves a project as one file, and says what is not in it. */
export async function exportProject(id: string, slug: string): Promise<void> {
  try { const b = await api<{ history: { notes: { title: string; body: string }[] } }>(`/projects/${id}/export`); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' })); a.download = `${slug}.alchemax.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); const left = b.history.notes.findLast((n) => n.title === 'Not in this file'); if (left) toast(left.body.slice(0, 400)); } catch (e) { fail(e); }
}
export class ApiError extends Error { status: number; /** Confirmed incompatibilities that have to be read before this is done. */ stops: Stop[]; constructor(m: string, status: number, stops: Stop[] = []) { super(m); this.status = status; this.stops = stops; } }
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${path}`, { method, headers: { ...(method !== 'GET' ? { 'x-alchemax': '1' } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }); }
  catch { throw new ApiError('ALCHEMAX is not answering. Check that it is still running in the terminal.', 0); }
  const j = (await r.json().catch(() => null)) as { error?: string; stops?: Stop[] } | null;
  if (!r.ok) throw new ApiError(j?.error ?? `Request failed (${r.status})`, r.status, j?.stops);
  // A reply that was cut off is a failure. Passing on an empty object would make a project look as if it had no contents.
  if (j === null) throw new ApiError('The answer from ALCHEMAX was cut off. Reload the page.', 0);
  return j as T;
}
/** Sends a file as it is. The server decides from its contents what it is. */
export async function upload<T>(path: string, file: File): Promise<T> {
  let r: Response; try { r = await fetch(`/api${path}`, { method: 'POST', headers: { 'x-alchemax': '1', 'content-type': 'application/octet-stream' }, body: file }); } catch { throw new ApiError('The file could not be sent. It may be too large, or ALCHEMAX stopped.', 0); }
  const j = (await r.json().catch(() => null)) as { error?: string } | null; if (!r.ok || !j) throw new ApiError(j?.error ?? `Request failed (${r.status})`, r.status); return j as T;
}
export const post = <T,>(p: string, b: unknown = {}) => api<T>(p, 'POST', b);

// A very small store: one object, replaced on change.
type L = () => void;
export class Box<T> { v: T; private ls = new Set<L>(); constructor(v: T) { this.v = v; } get = () => this.v; set = (v: T) => { this.v = v; for (const l of this.ls) l(); }; sub = (l: L) => { this.ls.add(l); return () => { this.ls.delete(l); }; }; }
export const useBox = <T,>(b: Box<T>) => useSyncExternalStore(b.sub, b.get);

export const appState = new Box<AppState | null>(null);
export const online = new Box(true);
/** Counts how often the live line was opened. */
export const opened = new Box(0);
export const events = new Box<LabEvent[]>([]);
export const catalog = new Box<{ parts: CatalogPart[]; own: string[] } | null>(null);
export const toasts = new Box<{ id: number; text: string; kind: 'good' | 'bad' | 'info' }[]>([]);
let tid = 0;
export function toast(text: string, kind: 'good' | 'bad' | 'info' = 'info') { const id = ++tid; toasts.set([...toasts.v.slice(-2), { id, text, kind }]); setTimeout(() => toasts.set(toasts.v.filter((t) => t.id !== id)), kind === 'bad' ? 9000 : 5000); }
let last = 0;
/** What an edit changed further on. A newer one takes the place of the one before, so that typing does not pile them up. */
function recalculated(text: string) { toasts.set(toasts.v.filter((t) => t.id !== last)); toast(text); last = tid; }
export const fail = (e: unknown) => toast(e instanceof Error ? e.message : 'Something went wrong', 'bad');
export const loadState = async () => { try { appState.set(await api<AppState>('/state')); } catch (e) { if ((e as ApiError).status === 401) location.reload(); else throw e; } };
export const loadCatalog = async () => { catalog.set(await api('/catalog')); };

const listeners = new Set<(e: LabEvent) => void>();
export const onEvent = (f: (e: LabEvent) => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const talkers = new Set<(n: unknown) => void>();
/** News about conversations. They have no number, so they are not part of the event log. */
export const onTalk = (f: (n: unknown) => void) => { talkers.add(f); return () => { talkers.delete(f); }; };
let refresh: ReturnType<typeof setTimeout> | null = null;
export function connect() {
  let last = appState.v?.seq ?? 0; const es = new EventSource(`/api/stream?after=${last}`);
  es.onopen = () => { online.set(true); opened.set(opened.v + 1); }; es.onerror = () => online.set(false);
  es.onmessage = (m) => {
    const e = JSON.parse(m.data as string) as LabEvent; if (e.seq <= last) return; last = e.seq;
    events.set([e, ...events.v].slice(0, 120)); for (const f of listeners) f(e);
    if (e.type === 'design.clash' && (e.payload.way === 'undo' || e.payload.way === 'restore')) toast(`This design has a confirmed incompatibility again: ${e.payload.titles[0]}${e.payload.titles.length + e.payload.more > 1 ? `, and ${e.payload.titles.length + e.payload.more - 1} more` : ''}.`, 'bad');
    refresh ??= setTimeout(() => { refresh = null; loadState().catch(() => {}); }, 250);
  };
  es.addEventListener('talk', (m) => { const n: unknown = JSON.parse((m as MessageEvent<string>).data); for (const f of talkers) f(n); });
  return () => es.close();
}

// Project views are cached by id and reloaded when an event mentions them.
const views = new Map<string, Box<{ view: ProjectView | null; error: string | null }>>();
/** A project can be named by its id or by the name in its address. Both lead to one record, so a save is never lost between two copies. */
const keyOf = (id: string) => appState.v?.projects.find((p) => p.slug === id)?.id ?? id;
const boxFor = (name: string) => { const id = keyOf(name); let b = views.get(id); if (!b) { b = new Box<{ view: ProjectView | null; error: string | null }>({ view: null, error: null }); views.set(id, b); } return b; };
/** Counts the changes made in this window. An answer that was asked for before a change and arrives after it is old, and showing it would let the next save bring the old state back. */
const changes = new Map<string, number>();
const changed = (id: string) => changes.set(keyOf(id), (changes.get(keyOf(id)) ?? 0) + 1);
export async function loadProject(id: string, inSave = false): Promise<void> {
  const b = boxFor(id); const k = keyOf(id);
  for (;;) {
    if (!inSave) await saving.get(k)?.catch(() => {});
    const before = changes.get(k); let next: { view: ProjectView | null; error: string | null };
    try { next = { view: await api<ProjectView>(`/projects/${id}`), error: null }; } catch (e) { next = { view: b.v.view, error: (e as Error).message }; }
    if (!inSave && (changes.get(k) !== before || saving.has(k))) continue;
    return b.set(next);
  }
}
/** The project as it is known now, fetched first if a button was quicker than the page. */
export async function projectNow(id: string): Promise<ProjectView | null> { if (!boxFor(id).v.view) await loadProject(id); const b = boxFor(id).v; if (!b.view) fail(new Error(b.error ?? 'The project could not be loaded. Nothing was changed.')); return b.view; }
const pending = new Map<string, ReturnType<typeof setTimeout>>();
export function useProject(id: string) {
  const key = keyOf(id); const s = useBox(boxFor(key));
  useEffect(() => { if (id === '-') return; void loadProject(id); return onEvent((e) => { const p = boxFor(id).v.view?.project; if (!p || e.projectId !== p.id) return; clearTimeout(pending.get(id)); pending.set(id, setTimeout(() => void loadProject(id), 200)); }); }, [id, key]);
  return s;
}
const saving = new Map<string, Promise<unknown>>();
/** What the owner has to read before a change by hand is stored. One question at a time: the changes of a project wait for each other, and those of another project wait here. */
export const clash = new Box<{ id: number; stops: Stop[]; answer: (yes: boolean) => void } | null>(null);
let asked = 0; let asking: Promise<unknown> = Promise.resolve();
const askClash = (stops: Stop[]): Promise<boolean> => { const p = asking.then(() => new Promise<boolean>((ok) => clash.set({ id: ++asked, stops, answer: ok }))); asking = p; return p; };
/** Applies a change at once on screen, then stores it. Saves for one project run strictly one after another. */
export function editProject(id: string, change: (d: ProjectDoc) => void): Promise<boolean> {
  const b = boxFor(id); const v = b.v.view; if (!v) { fail(new Error('The project is not loaded yet. Nothing was changed.')); return Promise.resolve(false); }
  const doc = structuredClone(v.project.doc); change(doc); changed(id); b.set({ ...b.v, view: { ...v, project: { ...v.project, doc } } });
  const run = (saving.get(keyOf(id)) ?? Promise.resolve()).then(async () => {
    const now = b.v.view!;
    try { type Saved = { project: ProjectView['project']; seals: ProjectView['seals']; undo: ProjectView['undo']; says: string | null }; const put = (seen: string[]) => api<Saved>(`/projects/${id}/doc`, 'PUT', { version: now.project.version, doc: now.project.doc, ...(seen.length ? { seen } : {}) });
      let r: Saved; try { r = await put([]); } catch (e) { const stops = e instanceof ApiError ? e.stops : []; if (!stops.length) throw e; if (!(await askClash(stops))) { await loadProject(id, true); toast('The design stays as it was.'); return false; } r = await put(stops.map((s) => s.key)); }
       const cur = b.v.view!; b.set({ ...b.v, view: { ...cur, undo: r.undo, seals: r.seals, project: { ...r.project, doc: cur.project.doc === now.project.doc ? r.project.doc : cur.project.doc } } }); if (r.says) recalculated(r.says); return true; }
    catch (e) { fail(e); await loadProject(id, true); return false; }
  });
  const tail = run.finally(() => { if (saving.get(keyOf(id)) === tail) saving.delete(keyOf(id)); }); saving.set(keyOf(id), tail); return run;
}
/** Passes one check, for what stands on the page in this moment. Saving a design never does that. When something has changed in the meantime, the server says so and the page shows it as it is now. */
export function tickCheck(id: string, checkId: string, evidenceId?: string): Promise<boolean> {
  const b = boxFor(id); const shown = b.v.view?.seals[checkId] ?? ''; changed(id);
  const run = (saving.get(keyOf(id)) ?? Promise.resolve()).then(async () => { try { b.set({ view: await post<ProjectView>(`/projects/${id}/checks/${checkId}/tick`, { shown, ...(evidenceId ? { evidenceId } : {}) }), error: null }); return true; } catch (e) { fail(e); await loadProject(id, true); return false; } });
  const tail = run.finally(() => { if (saving.get(keyOf(id)) === tail) saving.delete(keyOf(id)); }); saving.set(keyOf(id), tail); return run;
}
/** Takes back the last change to the design, or does it again. Waits until earlier saves have landed. */
export function stepBack(id: string, redo = false): Promise<boolean> {
  const b = boxFor(id); changed(id); const run = (saving.get(keyOf(id)) ?? Promise.resolve()).then(async () => { try { const stays = redo ? [] : b.v.view!.undo.stays ?? []; b.set({ view: await post<ProjectView>(`/projects/${id}/${redo ? 'redo' : 'undo'}`, { version: b.v.view!.project.version }), error: null }); if (stays.length) toast(`${stays.length === 1 ? `The file ${stays[0]} came with it and stays` : `${stays.length} files came with it and stay`}. Undo changes the design only.`); return true; } catch (e) { fail(e); await loadProject(id, true); return false; } });
  const tail = run.finally(() => { if (saving.get(keyOf(id)) === tail) saving.delete(keyOf(id)); }); saving.set(keyOf(id), tail); return run;
}
/** Runs a server job and reports how it ended, in the words the server recorded. */
/** `quiet` is for a result that appears right where the person is looking. A failure is always said. */
export async function job(path: string, body: unknown = {}, quiet = false): Promise<TaskRow | null> { try { const t = await post<TaskRow>(path, body); if (!quiet || t.status !== 'succeeded') toast(t.summary ?? t.status, t.status === 'succeeded' ? 'good' : t.status === 'failed' ? 'bad' : 'info'); return t; } catch (e) { fail(e); return null; } }

// Routing
export const route = new Box(location.pathname);
/** What was typed into the parts search. It outlives the page, so going back shows the same results. */
export const partQuery = new Box('');
/** The tab of the wiring page. An answer in the conversation can open the one it speaks of. */
export const wiringTab = new Box<WiringTab>('diagram');
addEventListener('popstate', () => route.set(location.pathname));
export function go(to: string) { if (to !== location.pathname) history.pushState(null, '', to); route.set(to); scrollTo(0, 0); }
export const useRoute = () => useBox(route);
const KEY = 'alchemax.project';
export const current = new Box<string | null>((() => { try { return localStorage.getItem(KEY); } catch { return null; } })());
export const setCurrent = (id: string) => { if (current.v === id) return; try { localStorage.setItem(KEY, id); } catch { /* private mode */ } current.set(id); };
