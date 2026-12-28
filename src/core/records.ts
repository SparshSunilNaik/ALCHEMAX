// What is written down in a project, as lists for the conversation. Nothing is worked out here and nothing is stored.
import { LEVELS, type Level, type ProjectDoc } from './project.ts';
import { and, count, cut, type Block, type Button } from './talk.ts';
import type { Lookup } from './wiring.ts';

const say = (text: string): Block => ({ t: 'say', text }); const does = (...buttons: Button[]): Block => ({ t: 'do', buttons }); const ask = (label: string, text = label): Button => ({ label, do: { act: 'say', text } });
export const RECORDS = ['parts', 'requirements', 'steps', 'evidence'] as const; export type Records = (typeof RECORDS)[number];
const PRIORITY = { must: 'Must', should: 'Should', could: 'Could' } as const;

/** A bill of materials. The same exact part in several places is one row. */
export function partsList(doc: ProjectDoc, lookup: Lookup, have: ((ref: string) => string | null) | null): Block[] {
  const live = doc.parts.filter((p) => p.status !== 'rejected'); if (!live.length) return [say('No part is in this design yet. Say "Add ..." with the name of a part.')];
  const groups = new Map<string, typeof live>(); for (const p of live) { const k = p.componentId ?? `named ${p.name.toLowerCase()}`; groups.set(k, [...(groups.get(k) ?? []), p]); } const rows = [...groups.values()]; const open = rows.filter((g) => !g[0]!.componentId).length; const c = cut(rows, 40); const pieces = live.reduce((n, p) => n + p.qty, 0);
  return [say(`${count(rows.length, 'different part')}, ${count(pieces, 'piece')}. ${open ? `${count(open, 'part')} ${open === 1 ? 'is' : 'are'} only named so far, so there is nothing exact to buy yet.` : 'Every one is an exact model from the library.'}`),
    { t: 'table', title: 'Parts list', cols: ['Pieces', 'Place', ...(have ? ['On your list'] : [])], rows: c.items.map((g) => { const s = lookup(g[0]!.componentId); return { name: s ? s.name : `${g[0]!.name}, exact model not chosen`, cells: [{ v: String(g.reduce((n, p) => n + p.qty, 0)) }, { v: g.map((p) => p.ref).join(', '), ...((s?.sourceUrl ?? s?.datasheetUrl) ? { src: s!.sourceUrl ?? s!.datasheetUrl! } : {}) }, ...(have ? [{ v: have(g[0]!.ref) ?? 'Unknown' }] : [])] }; }), note: `${c.more ? `${c.more} more are not shown. ` : ''}Prices are not on record. Cables, screws and connectors are only listed when they are part of the design.` },
    does(ask('What is still missing?', 'Find the missing parts'), ...(open ? [ask('What is not exact yet?', 'What is still open?')] : []))];
}
export function requirementsList(doc: ProjectDoc): Block[] {
  if (!doc.requirements.length) return [say('No requirement is written down yet.'), does(ask('Suggest requirements', 'Write requirements for this project'))];
  const by = ['must', 'should', 'could'] as const; const l = cut([...doc.requirements].filter((r) => r.status !== 'rejected').sort((a, b) => by.indexOf(a.priority) - by.indexOf(b.priority)), 30); const open = doc.requirements.filter((r) => r.status === 'proposed').length;
  const no = doc.requirements.filter((r) => r.status === 'rejected').length; const all = doc.requirements.length - no;
  return [say(`${count(all, 'requirement')}.${no ? ` ${no} more ${no === 1 ? 'was' : 'were'} rejected by you.` : ''}${open ? ` ${open === all ? 'None of them is' : `${open} ${open === 1 ? 'is' : 'are'} not`} decided by you yet.` : ''}`), { t: 'list', title: 'Requirements', items: l.items.map((r) => ({ text: r.text, note: `${PRIORITY[r.priority]}${r.status === 'proposed' ? ', not decided' : ''}`, ...(r.status === 'proposed' ? { tone: 'open' as const } : { tone: 'good' as const }) })), ...(l.more ? { more: l.more } : {}) }, does({ label: 'Decide on them', do: { act: 'open', place: 'requirements' }, main: true }, ask('What is missing?', 'Write requirements for this project'))];
}
export function stepsList(doc: ProjectDoc): Block[] {
  if (!doc.steps.length) return [say('No assembly step is planned yet.'), does(ask('Plan the assembly'))]; const done = doc.steps.filter((s) => s.done).length; const l = cut(doc.steps, 30);
  return [say(`${done} of ${count(doc.steps.length, 'step')} done. A step is only marked as done by you, on the page for the assembly.`), { t: 'list', title: 'Assembly steps', ordered: true, items: l.items.map((s) => ({ text: s.title, note: [s.done ? 'Done' : '', s.warning ?? '', s.parts?.length ? `With ${and(s.parts.slice(0, 5))}` : ''].filter(Boolean).join('. '), ...(s.done ? { tone: 'good' as const } : {}) })), ...(l.more ? { more: l.more } : {}) }, does({ label: 'Open the assembly', do: { act: 'open', place: 'build' }, main: true }, ask('What should I test first?', 'What should I test before assembling this?'))];
}
export interface EvidenceLine { id: string; title: string; level: Level; outcome: 'pass' | 'fail' | 'info'; tool: string; created: string; older: string | null; now?: 'same' | 'changed' | null }
export function evidenceList(l: EvidenceLine[], readings: number): Block[] {
  if (!l.length) return [say('Nothing was run or measured for this project yet, so there is no evidence.'), does(ask('Check the design'), { label: 'Enter a reading', do: { act: 'open', place: 'readings' } })]; const c = cut(l, 14); const real = l.filter((e) => e.level === 'measured').length;
  return [say(`${count(l.length, 'result')} on record. ${real || readings ? `${count(Math.max(real, readings), 'reading')} came from the real thing.` : 'None of them was measured on the real thing, so nothing is proven there.'}`), { t: 'list', title: 'Evidence', items: c.items.map((e) => ({ text: e.title, evidence: e.id, note: [LEVELS[e.level].label, e.tool, e.created.slice(0, 10), ...(e.older ? [`from before ${e.older} came in`] : e.now === 'changed' ? ['the design has changed since'] : [])].join(', '), tone: e.outcome === 'fail' ? 'bad' as const : e.outcome === 'pass' && !e.older && e.now !== 'changed' ? 'good' as const : 'open' as const })), ...(c.more ? { more: c.more } : {}) }];
}
