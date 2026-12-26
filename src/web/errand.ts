import { identify, blankOwned } from '../core/owned.ts';
import type { Do } from '../core/wish.ts';
import { Box, catalog, fail, go, job, partQuery, post, setCurrent, toast } from './api.ts';
import { follow, visit, type Where } from './visit.ts';

/** A replacement somebody began. It is remembered across pages and a reload, so the way through documents leads back to the part. */
export interface Errand { projectId: string; slug: string; ref: string; /** What the part was at the start. */ had: string | null; name: string; want: string; own: boolean }
const KEY = 'alchemax.errand';
const read = (): Errand | null => { try { const j = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Errand | null; return j && typeof j.ref === 'string' && typeof j.want === 'string' && typeof j.projectId === 'string' ? j : null; } catch { return null; } };
export const errand = new Box<Errand | null>(read());
export const setErrand = (e: Errand | null) => { try { if (e) sessionStorage.setItem(KEY, JSON.stringify(e)); else sessionStorage.removeItem(KEY); } catch { /* private mode */ } errand.set(e); };
/** Set when a search was asked for on another page. */
export const searchNow = new Box(false);
/** An idea or a name typed somewhere else, waiting for the page that asks for it. */
export const idea = new Box<string | null>(null); export const ownName = new Box<string | null>(null);

export async function writeDown(name: string): Promise<boolean> {
  const m = identify(name, catalog.v?.parts ?? []); try { await post('/owned', m.kind === 'exact' ? { ...blankOwned(m.part.name), componentId: m.part.id } : m.kind === 'which' ? { ...blankOwned(m.family.title), family: m.family.id } : blankOwned(name)); toast(`${name} is on your list of parts.`, 'good'); return true; } catch (e) { fail(e); return false; }
}
export function lookFor(words: string) { partQuery.set(words); searchNow.set(true); go('/components'); }
/** Takes the first step of something somebody asked for. No step here changes a design. */
export function fulfil(d: Do, p: (Where & { doc: { parts: { ref: string; name: string; componentId?: string | undefined }[] } }) | null) {
  switch (d.kind) {
    case 'find': return lookFor(d.words);
    case 'idea': idea.set(d.text); return go('/studio');
    case 'own': ownName.set(d.name); return go('/components/owned');
    case 'place': if (p) return follow(p, d.at); return go(d.at.to ?? '/');
    case 'part': if (p) visit(p, { part: d.ref, ...(d.tool ? { tool: d.tool } : {}), ...(d.then ? { then: d.then } : {}) }); return;
    case 'job': if (p) void job(`/projects/${p.id}/${d.job}`); return;
    case 'replace': { if (!p) return; const part = p.doc.parts.find((x) => x.ref === d.ref); setCurrent(p.id); setErrand({ projectId: p.id, slug: p.slug, ref: d.ref, had: part?.componentId ?? null, name: part?.name ?? d.ref, want: d.want, own: d.own }); return go(`/components/replace/${d.ref}${d.componentId ? `/${d.componentId}` : ''}`); }
  }
}
