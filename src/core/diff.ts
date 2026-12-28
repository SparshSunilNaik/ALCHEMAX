// Compares two stored designs. It compares records, not CAD geometry: a mesh or a KiCad file is outside its view.
import { gather, type Finding } from './checks.ts';
import type { ProjectDoc } from './project.ts';

export type Area = 'project' | 'requirements' | 'parts' | 'connections' | 'power' | 'architecture' | 'dimensions' | 'assumptions' | 'verification' | 'assembly' | 'notes' | 'other';
export const AREAS: Record<Area, string> = { project: 'Project', requirements: 'Requirements', parts: 'Parts', connections: 'Connections', power: 'Supply rails', architecture: 'Architecture', dimensions: 'Dimensions', assumptions: 'Assumptions and open questions', verification: 'Risks and checks', assembly: 'Assembly', notes: 'Notes', other: 'Other' };
export interface Change { area: Area; kind: 'added' | 'removed' | 'changed'; id: string; title: string; fields: { name: string; from: string; to: string }[] }

const short = (t: string) => (t.length > 6000 ? `${t.slice(0, 6000)} ... (${t.length - 6000} more characters)` : t);
const show = (v: unknown): string => { if (v === undefined || v === null || v === '') return 'not set'; if (typeof v !== 'object') return String(v); if (Array.isArray(v)) return v.length ? short(v.map(show).join(', ')) : 'none'; const o = v as Record<string, unknown>; if ('ref' in o && 'pin' in o) return `${String(o.ref)} ${String(o.pin)}`; const keys = Object.keys(o).filter((k) => o[k] !== undefined); if (!keys.length) return 'not set'; if (keys.every((k) => ['l', 'w', 'h', 'd'].includes(k))) return `${keys.map((k) => String(o[k])).join(' × ')} mm`; return short(Object.entries(o).filter(([, x]) => x !== undefined).map(([k, x]) => `${k} ${show(x)}`).join(', ')); };
const NAMES: Record<string, string> = { componentId: 'exact part', railId: 'rail', typMa: 'typical current (mA)', peakMa: 'peak current (mA)', unitCost: 'unit cost', maxMa: 'limit (mA)', inputRailId: 'fed from', partRef: 'made by', efficiencyPct: 'efficiency (%)', currentBasis: 'origin of the current', costBasis: 'origin of the cost', basis: 'origin', evidenceId: 'evidence', lapsed: 'why it is open again', fitGap: 'fit gap', qty: 'quantity', dims: 'size' };
// Where something is drawn is no engineering change.
const QUIET = new Set(['id', 'x', 'y', /* marks that the gate keeps for itself */ 'holdsFor', 'askAgain']);
export function fieldsOf(a: object, b: object): Change['fields'] {
  const [p, q] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(p), ...Object.keys(q)])].filter((k) => !QUIET.has(k) && JSON.stringify(p[k]) !== JSON.stringify(q[k]) && show(p[k]) !== show(q[k])).map((k) => ({ name: NAMES[k] ?? k, from: show(p[k]), to: show(q[k]) }));
}
/** What a new entry says beyond its title. All of it is stored, so all of it is shown. */
const PLAINLY = new Set([...QUIET, 'ref', 'from', 'to', 'signal', 'status', 'basis', 'currentBasis', 'costBasis', 'created', 'updated', 'done']);
const fresh = (t: object, title: string): Change['fields'] => Object.entries(t).filter(([k, v]) => !PLAINLY.has(k) && v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length) && /* A number is shown even where the title has the same digits. Only words that stand there in full are left out. */ !(typeof v === 'string' && /[a-z]{3}/i.test(v) && title.includes(v))).map(([k, v]) => ({ name: NAMES[k] ?? k, from: '', to: show(v) }));
export function diffDocs(a: ProjectDoc, b: ProjectDoc): Change[] {
  const out: Change[] = [];
  const list = <T extends object>(area: Area, x: T[], y: T[], id: (t: T) => string, title: (t: T) => string) => {
    for (const t of y) { const old = x.find((o) => id(o) === id(t)); if (!old) out.push({ area, kind: 'added', id: id(t), title: title(t), fields: fresh(t, title(t)) }); else { const f = fieldsOf(old, t); if (f.length) out.push({ area, kind: 'changed', id: id(t), title: title(t), fields: f }); } }
    for (const t of x) if (!y.some((n) => id(n) === id(t))) out.push({ area, kind: 'removed', id: id(t), title: title(t), fields: [] });
  };
  const byId = (t: { id: string }) => t.id;
  const top = fieldsOf({ name: a.name, summary: a.summary, 'intended use': a.intendedUse, 'target hardware': a.targetHardware, budget: a.budget }, { name: b.name, summary: b.summary, 'intended use': b.intendedUse, 'target hardware': b.targetHardware, budget: b.budget }); if (top.length) out.push({ area: 'project', kind: 'changed', id: 'project', title: b.name, fields: top });
  list('requirements', a.requirements, b.requirements, byId, (t) => t.text);
  list('parts', a.parts, b.parts, (t) => t.ref, (t) => `${t.ref}, ${t.name}`);
  list('connections', a.connections, b.connections, byId, (t) => `${t.from.ref} ${t.from.pin} to ${t.to.ref} ${t.to.pin}`);
  list('power', a.rails, b.rails, byId, (t) => t.name);
  for (const k of ['electrical', 'software', 'mechanical'] as const) list('architecture', a.architecture[k], b.architecture[k], byId, (t) => t.text);
  list('architecture', a.blocks, b.blocks, byId, (t) => t.label); list('architecture', a.links, b.links, byId, (t) => t.label || `${t.from} to ${t.to}`);
  list('dimensions', a.envelope, b.envelope, byId, (t) => t.item);
  if (JSON.stringify(a.enclosure) !== JSON.stringify(b.enclosure)) { const [x, y] = [a.enclosure, b.enclosure]; if (!x || !y) out.push({ area: 'dimensions', kind: y ? 'added' : 'removed', id: 'enclosure', title: 'Enclosure', fields: [] }); else { const flat = (e: NonNullable<ProjectDoc['enclosure']>) => ({ 'inside length': e.inner.l, 'inside width': e.inner.w, 'inside height': e.inner.h, wall: e.wall, floor: e.floor, lid: e.lid, fitGap: e.fitGap, vents: e.vents, basis: e.basis }); const f = fieldsOf(flat(x), flat(y)); if (f.length) out.push({ area: 'dimensions', kind: 'changed', id: 'enclosure', title: 'Enclosure', fields: f }); list('dimensions', x.boards, y.boards, byId, (t) => `Board mount: ${t.name}`); list('dimensions', x.cutouts, y.cutouts, byId, (t) => `Opening: ${t.name}`); } }
  list('assumptions', a.unknowns, b.unknowns, byId, (t) => t.text); list('assumptions', a.concepts, b.concepts, byId, (t) => t.name);
  list('verification', a.risks, b.risks, byId, (t) => t.title); list('verification', a.checks, b.checks, byId, (t) => t.text);
  list('assembly', a.steps, b.steps, byId, (t) => t.title); list('assembly', a.milestones, b.milestones, byId, (t) => t.title);
  list('notes', a.annotations, b.annotations, byId, (t) => t.text.slice(0, 120)); list('notes', a.references, b.references, byId, (t) => t.title);
  list('other', a.circuits, b.circuits, byId, (t) => t.name); list('parts', a.replacements, b.replacements, byId, (t) => `${t.ref}: ${t.from.name} replaced by ${t.to.name}`);
  if (JSON.stringify(a.firmware) !== JSON.stringify(b.firmware)) out.push({ area: 'other', kind: 'changed', id: 'firmware', title: 'Firmware setup', fields: fieldsOf(a.firmware ?? {}, b.firmware ?? {}) });
  if (JSON.stringify(a.placement) !== JSON.stringify(b.placement)) out.push({ area: 'other', kind: 'changed', id: 'placement', title: 'Drawing positions on the table. No dimension changed.', fields: [] });
  return out;
}
/** Same rule, same parts, same headline: the same finding, whatever its running number. */
const same = (f: Finding) => `${f.rule}|${f.severity}|${[...f.refs].sort().join()}|${f.title}`;
export interface FindingDiff { added: Finding[]; /** Not reported any more. That can also mean that nothing is left to check. */ gone: Finding[]; /** The same rule still speaks about the same thing, with other parts or another severity. */ still: { was: Finding; now: Finding }[]; kept: number }
/** The headline without its figures. "12 mA" and "14 mA" on one pin are the same problem, and the same rule at another pin is another one. */ const kind = (f: Finding) => `${f.rule}|${[...f.refs].sort().join()}|${f.title.replace(/[-−]?\d+(?:[.,]\d+)?(?= ?(?:[mµuk]?[VAWΩF]|°C|%|ohm|pieces?)(?![A-Za-z0-9]))/g, '#')}`; const RANK = { error: 3, warning: 2, unknown: 1, info: 0 } as const;
/** The findings of the second list that the first one does not have. The same rule about the same parts is not enough: another pin of them can have a mistake of its own. One that became worse is new as well. */
export const notIn = (all: Finding[], l: Finding[]): Finding[] => { const had = new Map<string, number>(); for (const f of all) had.set(kind(f), Math.max(had.get(kind(f)) ?? -1, RANK[f.severity])); return l.filter((f) => (had.get(kind(f)) ?? -1) < RANK[f.severity]); };
/** A comparison made of all findings, shortened for showing. */
export const shortDiff = (d: FindingDiff): FindingDiff => ({ ...d, added: gather(d.added).list, gone: gather(d.gone).list, still: d.still.slice(0, 600) });
export function diffFindings(a: Finding[], b: Finding[]): FindingDiff {
  const [x, y] = [new Set(a.map(same)), new Set(b.map(same))]; const fresh = b.filter((f) => !x.has(same(f))); const gone: Finding[] = []; const still: { was: Finding; now: Finding }[] = []; const about = (f: Finding) => [...f.refs].sort().join(); const used = new Set<Finding>();
  const by = (name: (f: Finding) => string) => { const m = new Map<string, Finding[]>(); for (const f of fresh) { const k = `${f.rule}|${name(f)}`; const l = m.get(k); if (l) l.push(f); else m.set(k, [f]); } return (f: Finding) => { const l = m.get(`${f.rule}|${name(f)}`); while (l?.length && used.has(l[0]!)) l.shift(); return l?.[0]; }; }; const [titled, alike] = [by((f) => f.title), by(about)];
  for (const was of a.filter((f) => !y.has(same(f)))) { const now = titled(was) ?? (was.refs.length > 0 ? alike(was) : undefined); if (now) { still.push({ was, now }); used.add(now); } else gone.push(was); }
  const added = fresh.filter((f) => !used.has(f));
  return { added, gone, still, kept: b.length - added.length - still.length };
}
