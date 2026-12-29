// What an accepted item left in the design. It is written down when the item is applied and compared later, so nobody has to guess from the operation whether its work is still there.
import { mark } from './basis.ts';
import type { ProjectDoc } from './project.ts';
import type { Op } from './proposal.ts';
import { entriesMech, onMech, setsMech } from './mech.ts';
import { entriesLab, onLab, setsLab } from './lab.ts';
import { entriesFab, onFab, setsFab } from './fab.ts';

type Leaves = Record<string, unknown>; type Area = 'parts' | 'connections' | 'rails' | 'requirements' | 'envelope' | 'enclosure' | 'blocks' | 'links' | 'checks' | 'steps' | 'firmware' | 'milestones' | 'risks' | 'unknowns' | 'architecture' | 'references' | 'annotations' | 'mechanical' | 'lab' | 'fab' | 'budget';
/** Where an operation works, which entry it speaks of, and which of its fields it sets. What it sets counts, also when it was so before. An operation that is missing here does not compile. */
const SETS: { [K in Op['op']]: { in: Area[]; on?: (o: Extract<Op, { op: K }>, doc: ProjectDoc) => string | null; sets?: (o: Extract<Op, { op: K }>) => string[] } } = {
  'part.add': { in: ['parts'] }, 'part.set': { in: ['parts'], on: (o) => o.ref, sets: (o) => [...(o.componentId ? ['componentId'] : []), ...(o.railId !== undefined ? ['railId'] : []), ...(o.qty ? ['qty'] : [])] }, 'part.reject': { in: ['parts'], on: (o) => o.ref, sets: () => ['status'] }, 'part.replace': { in: ['parts', 'connections'], on: (o) => o.ref, sets: () => ['componentId'] },
  'connection.add': { in: ['connections'] }, 'connection.remove': { in: ['connections'] }, 'connection.set': { in: ['connections'], on: (o, doc) => { const c = doc.connections.find((x) => x.id === o.id); return c ? ends(c) : null; }, sets: (o) => [...(o.signal ? ['signal'] : []), ...(o.net !== undefined ? ['net'] : []), ...(o.note !== undefined ? ['note'] : [])] },
  'rail.add': { in: ['rails'] }, 'rail.set': { in: ['rails'], on: (o) => o.id, sets: () => ['maxMa'] }, 'requirement.add': { in: ['requirements'] }, 'requirement.edit': { in: ['requirements'], on: (o) => o.id, sets: () => ['text', 'status'] },
  'envelope.part': { in: ['envelope'], on: (o) => o.id, sets: () => ['item'] }, 'envelope.remove': { in: ['envelope'] }, 'enclosure.board': { in: ['enclosure'], on: (o) => `boards ${o.id}`, sets: () => ['l', 'w'] }, 'enclosure.unmount': { in: ['enclosure'] },
  'enclosure.set': { in: ['enclosure'], on: () => 'case', sets: ({ op: _op, ...o }) => Object.entries(o).filter(([, v]) => v !== undefined).map(([k]) => (k === 'l' || k === 'w' || k === 'h' ? `inner.${k}` : k)) },
  'block.set': { in: ['blocks'], on: (o) => o.id, sets: () => ['label'] }, 'link.remove': { in: ['links'] }, 'check.add': { in: ['checks'] }, 'check.reopen': { in: ['checks'], on: (o) => o.id, sets: () => ['status'] }, 'step.add': { in: ['steps'] }, 'step.reopen': { in: ['steps'], on: (o) => o.id, sets: () => ['done'] },
  'firmware.set': { in: ['firmware'], on: () => 'settings', sets: () => ['board'] }, 'stage.add': { in: ['milestones'] }, 'risk.add': { in: ['risks'] }, 'question.add': { in: ['unknowns'] }, 'assumption.add': { in: ['architecture'] }, 'reference.add': { in: ['references'] }, 'note.add': { in: ['annotations'] },
  /* A file stands beside the design, and there its text is compared. */ 'firmware.file': { in: [] },
  'part.open': { in: ['parts'] }, 'budget.set': { in: ['budget'], on: () => 'limit', sets: () => ['amount', 'currency'] }, 'firmware.setup': { in: ['firmware'], on: () => 'settings', sets: () => ['framework'] },
  'mech.do': { in: ['mechanical'], on: (o, doc) => onMech(o.do, doc), sets: (o) => setsMech(o.do) }, 'lab.do': { in: ['lab'], on: (o, doc) => onLab(o.do, doc), sets: (o) => setsLab(o.do) }, 'fab.do': { in: ['fab'], on: (o, doc) => onFab(o.do, doc), sets: (o) => setsFab(o.do) },
};
/** A wire is the joint between two pins. Its number is another one when somebody draws it again. */
const ends = (c: ProjectDoc['connections'][number]) => [`${c.from.ref}.${c.from.pin}`, `${c.to.ref}.${c.to.pin}`].sort().join(' to ');
/** Where something came from, where it stands on the page, prices and remarks. Changing these takes nothing away from what an item did. */
const SOFT = /^(?:id|x|y|role|note|by|created|quotes|unitCost|source|evidenceId|lapsed|holdsFor|askAgain|basis|\w+Basis)$/;
const flat = (v: Leaves, at = ''): Leaves => Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (x === undefined ? [] : x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(flat(x as Leaves, `${at}${k}.`)) : [[`${at}${k}`, x]])));
/** Being accepted, proposed or checked makes no difference. Being left out does. */
const state = (area: Area, v: unknown) => (area === 'checks' ? v === 'pass' : v === 'rejected');
function entries(doc: ProjectDoc, area: Area): Map<string, Leaves> {
  const out = new Map<string, Leaves>(); const put = (key: string, v: object) => { let k = key; for (let i = 2; out.has(k); i++) k = `${key} (${i})`; const f = flat(v as Leaves); if ('status' in f) f.status = state(area, f.status); /* What a supply is fed from is part of the circuit. */ if (area === 'rails' && f.source !== undefined) f.fed = f.source; /* What a part of the library is called is a label. */ if (area === 'parts' && f.componentId) delete f.name; if (area === 'connections') for (const x of Object.keys(f)) if (/^(?:from|to)\./.test(x)) delete f[x]; out.set(k, f); };
  if (area === 'architecture') for (const [k, l] of Object.entries(doc.architecture)) for (const x of l) put(`${k} ${x.id}`, x);
  else if (area === 'enclosure') { if (doc.enclosure) { const { boards, cutouts, ...e } = doc.enclosure; put('case', e); for (const b of boards) put(`boards ${b.id}`, b); for (const c of cutouts) put(`cutouts ${c.id}`, c); } }
  else if (area === 'budget') put('limit', doc.budget);
  else if (area === 'firmware') { if (doc.firmware) put('settings', doc.firmware); }
  else if (area === 'mechanical' || area === 'lab' || area === 'fab') { for (const [k, v] of area === 'mechanical' ? entriesMech(doc) : area === 'lab' ? entriesLab(doc) : entriesFab(doc)) put(k, v); }
  else if (area === 'parts') for (const p of doc.parts) put(p.ref, p); else if (area === 'connections') for (const c of doc.connections) put(ends(c), c); else for (const x of doc[area] as { id: string }[]) put(x.id, x);
  return out;
}
const content = (v: Leaves) => mark(Object.entries(v).filter(([k]) => !SOFT.test(k)).sort(([a], [b]) => (a < b ? -1 : 1)));
/** One thing to look at: a field of an entry, the entry as a whole, or how often this content is there. */
type Spot = [area: Area, entry: string, field: string | null] | [area: Area, 'like', content: string];
const value = (doc: ProjectDoc, [area, entry, field]: Spot, seen: Map<Area, Map<string, Leaves>>): string => {
  let l = seen.get(area); if (!l) seen.set(area, l = entries(doc, area)); if (entry === 'like') return String([...l.values()].filter((x) => content(x) === field).length);
  const e = l.get(entry); if (field === null) return e ? 'there' : 'gone'; /* A part that is not there any more is left out as well. */ if (!e) return area === 'parts' && field === 'status' ? mark(true) : 'gone'; return mark(e[field] ?? null);
};
/** The places that an item has changed, from the design before it and the one after it. */
export function spots(before: ProjectDoc, after: ProjectDoc, op: Op): Spot[] {
  const s = SETS[op.op] as { in: Area[]; on?: (o: Op, doc: ProjectDoc) => string | null; sets?: (o: Op) => string[] }; const out: Spot[] = []; const on = s.on?.(op, after) ?? null;
  for (const area of s.in) {
    const [a, b] = [entries(before, area), entries(after, area)];
    for (const [k, x] of b) { const old = a.get(k); if (!old) out.push([area, k, null]); /* What came in new may be ticked later. That is what it is for. */ for (const f of Object.keys(x)) if (!SOFT.test(f) && /* To say later which part it is, is what a part with an open model waits for. */ !(op.op === 'part.open' && f === 'name') && !(!old && (area === 'checks' && f === 'status' || area === 'steps' && f === 'done')) && mark(old?.[f] ?? null) !== mark(x[f] ?? null)) out.push([area, k, f]); }
    for (const [k, x] of a) if (!b.has(k)) out.push(...(area === 'connections' ? [[area, k, null] as Spot] : [[area, k, null] as Spot, [area, 'like', content(x)] as Spot]));
  }
  /* The entry it speaks of has to be there, and what it asked for has to be so. */ if (on !== null) { if (op.op !== 'part.reject') out.push([s.in[0]!, on, null]); for (const f of s.sets?.(op) ?? []) out.push([s.in[0]!, on, f]); }
  const once = new Set<string>(); return out.filter((x) => { const k = JSON.stringify(x); return !once.has(k) && !!once.add(k); });
}
/** Whether something that was applied after this item took back what the item is for. `before` is the design it met, or null when that was in an earlier decision, `own` the one right after it, `end` the one that results. */
export function undone(before: ProjectDoc | null, own: ProjectDoc, end: ProjectDoc, op: Op): boolean {
  /* A wire keeps its number while a proposal is applied, also when one of its ends gets a pin with another name. */ if (op.op === 'connection.add' || op.op === 'connection.set') { const key = op.op === 'connection.add' ? [`${op.from.ref}.${op.from.pin}`, `${op.to.ref}.${op.to.pin}`].sort().join(' to ') : null; const mine = own.connections.find((c) => (op.op === 'connection.set' ? c.id === op.id : ends(c) === key)); if (!mine) return false; const now = end.connections.find((c) => c.id === mine.id) ?? end.connections.find((c) => ends(c) === ends(mine)); return !now || (op.op === 'connection.add' ? ['signal', 'net'] as const : (['signal', 'net', 'note'] as const).filter((k) => op[k] !== undefined)).some((k) => (now[k] ?? null) !== (mine[k] ?? null)); }
  const s = SETS[op.op] as { in: Area[]; on?: (o: Op, doc: ProjectDoc) => string | null; sets?: (o: Op) => string[] }; const on = s.on?.(op, own) ?? null; const area = s.in[0]; const l: Spot[] = on === null || !area ? [] : [[area, on, null], ...(s.sets?.(op) ?? []).map((f): Spot => [area, on, f])];
  /* Whatever is new counts with everything that was said about it. What was left open may still be filled in. */ if (before && (op.op.endsWith('.add') || op.op === 'part.open' || /* The workbenches name their operations one level down. */ ((op.op === 'mech.do' || op.op === 'lab.do' || op.op === 'fab.do') && /\.(?:add|start|for)$/.test(op.do.do)) || op.op === 'envelope.part' && op.id === null)) l.push(...spots(before, own, op).filter((x) => x[1] !== 'like')); if (op.op === 'part.add' || op.op === 'part.open') l.push(['parts', op.ref, null], ['parts', op.ref, 'status']); if (op.op === 'envelope.remove') l.push(['envelope', op.id, null]); if (op.op === 'enclosure.unmount') l.push(['enclosure', `boards ${op.id}`, null]);
  if (!l.length) return false; const then = trace(own, l); return trace(end, l).some((x, i) => x !== then[i]);
}
/** What stands at these places now, as it is stored with the proposal. */
export function trace(doc: ProjectDoc, l: Spot[]): string[] { const seen = new Map<Area, Map<string, Leaves>>(); return l.map((x) => JSON.stringify([...x, value(doc, x, seen)])); }
/** The same places again, as they are in another design. */
export const again = (doc: ProjectDoc, was: string[]): string[] => trace(doc, was.map((x) => (JSON.parse(x) as unknown[]).slice(0, 3) as Spot));
/** Whether everything still is as the item left it. A record that cannot be read answers nothing. */
export function stands(doc: ProjectDoc, was: string[]): boolean | null { if (!was.length) return null; try { const now = again(doc, was); return now.every((x, i) => x === was[i]); } catch { return null; } }
