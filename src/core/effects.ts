// What an edit did to everything that is worked out from the design. Only results that really changed are listed.
// Values that a person entered or measured are never recalculated. They are listed as kept, so that nobody takes them for new.
import { bomTotal, peakText, railBudgets, typText, type RailBudget } from './budget.ts';
import type { Basis } from './catalog.ts';
import { everyFinding, runChecks } from './checks.ts';
import { diffFindings, shortDiff } from './diff.ts';
import type { ProjectDoc } from './project.ts';
import { showMa, showV, showW } from './units.ts';
import type { Lookup } from './wiring.ts';

export const EFFECT_AREAS = { power: 'Power', rules: 'Design rules', cost: 'Cost', size: 'Size', firmware: 'Firmware', assembly: 'Assembly', checks: 'Checks' } as const;
export interface Input { label: string; was: string; now: string; basis: Basis }
export interface Effect { id: string; area: keyof typeof EFFECT_AREAS; title: string; was: string; now: string; tone: 'better' | 'worse' | 'neutral'; inputs: Input[]; refs: string[] }
export interface Effects { list: Effect[]; /** Values that a person entered or measured. They stay as they are. */ kept: { title: string; value: string }[]; /** What was worked out again with the same result. */ same: string[] }

const cap = (b: RailBudget) => (b.capacity === null ? 'unknown' : showMa(b.capacity));
const gaps = (b: RailBudget) => (b.unknown.length ? `, without ${b.unknown.join(', ')}` : b.typOnly.length ? `, peak of ${b.typOnly.join(', ')} unknown` : '');
const load = (b: RailBudget) => (b.error ? b.error : `typical ${typText(b)}, peak ${peakText(b)}${gaps(b)}`);
const over = (b: RailBudget) => !!b.error || (b.headroom !== null && b.headroom < 0);
/** Which loads moved the total, and what each figure rests on. */
function loadInputs(a: RailBudget | undefined, b: RailBudget): Input[] {
  const say = (x: RailBudget['loads'][number] | undefined) => (!x ? 'not on this rail' : x.typ === null ? 'no figure' : `${showMa(x.typ)}, peak ${x.peak === null ? 'unknown' : showMa(x.peak)}`); const refs = [...new Set([...(a?.loads ?? []), ...b.loads].map((l) => l.ref))];
  return refs.flatMap((ref) => { const [x, y] = [a?.loads.find((l) => l.ref === ref), b.loads.find((l) => l.ref === ref)]; return say(x) === say(y) && x?.basis === y?.basis ? [] : [{ label: `${ref} ${(y ?? x)!.name}`, was: say(x), now: say(y), basis: (y ?? x)!.basis }]; });
}

export function effects(a: ProjectDoc, b: ProjectDoc, lookup: Lookup): Effects {
  const list: Effect[] = []; const same: string[] = []; const put = (e: Omit<Effect, 'inputs' | 'refs'> & Partial<Effect>) => list.push({ inputs: [], refs: [], ...e });
  const [ra, rb] = [railBudgets(a, lookup), railBudgets(b, lookup)];
  for (const y of rb) {
    const x = ra.find((r) => r.rail.id === y.rail.id); const [p, q] = [x ? load(x) : 'did not exist', load(y)];
    if (p !== q) put({ id: `load:${y.rail.id}`, area: 'power', title: `Load on ${y.rail.name}`, was: p, now: q, tone: over(y) && !(x && over(x)) ? 'worse' : x && over(x) && !over(y) ? 'better' : 'neutral', inputs: loadInputs(x, y), refs: loadInputs(x, y).map((i) => i.label.split(' ')[0]!) }); else same.push(`Load on ${y.rail.name}`);
    if (!x) continue;
    if (cap(x) !== cap(y)) put({ id: `limit:${y.rail.id}`, area: 'power', title: `Limit of ${y.rail.name}`, was: cap(x), now: cap(y), tone: x.capacity !== null && (y.capacity === null || y.capacity < x.capacity) ? 'worse' : 'better' });
    if (x.volts !== y.volts) put({ id: `volts:${y.rail.id}`, area: 'power', title: `Voltage of ${y.rail.name}`, was: showV(x.volts), now: showV(y.volts), tone: 'neutral' });
    const heat = (r: RailBudget) => (r.lossPeak === null ? 'none' : showW(r.lossPeak)); if (heat(x) !== heat(y)) put({ id: `heat:${y.rail.id}`, area: 'power', title: `Heat in the converter of ${y.rail.name}`, was: heat(x), now: heat(y), tone: (y.lossPeak ?? 0) > (x.lossPeak ?? 0) ? 'worse' : 'better' });
  }
  for (const x of ra) if (!rb.some((y) => y.rail.id === x.rail.id)) put({ id: `load:${x.rail.id}`, area: 'power', title: x.rail.name, was: load(x), now: 'gone', tone: 'neutral' });

  const f = shortDiff(diffFindings(everyFinding(runChecks(a, lookup)), everyFinding(runChecks(b, lookup))));
  for (const x of f.added) put({ id: `new:${x.id}`, area: 'rules', title: x.title, was: 'not found', now: x.severity, tone: x.severity === 'error' || x.severity === 'warning' ? 'worse' : 'neutral', refs: x.refs, inputs: x.inputs.slice(0, 6).map((i) => ({ label: i.label, was: '', now: i.value, basis: i.basis })) });
  for (const x of f.still) put({ id: `still:${x.now.id}`, area: 'rules', title: x.now.title, was: `${x.was.severity}${x.was.title === x.now.title ? `, ${x.was.refs.join(', ')}` : `, ${x.was.title}`}`, now: `still open, ${x.now.severity}${x.now.refs.length ? `, ${x.now.refs.join(', ')}` : ''}`, tone: 'neutral', refs: x.now.refs });
  for (const x of f.gone) put({ id: `gone:${x.id}`, area: 'rules', title: x.title, was: x.severity, now: 'no longer reported', tone: x.severity === 'error' || x.severity === 'warning' ? 'better' : 'neutral', refs: x.refs });
  if (f.kept) same.push(`${f.kept} finding${f.kept === 1 ? '' : 's'}`);

  const cost = (d: ProjectDoc) => { const t = bomTotal(d); return `${(t.minor / 100).toFixed(2)}${d.budget ? ` ${d.budget.currency}` : ''}${t.missing.length ? `, ${t.missing.length} without a price` : ''}`; };
  if (cost(a) !== cost(b)) put({ id: 'cost', area: 'cost', title: 'Cost of the parts list', was: cost(a), now: cost(b), tone: 'neutral' }); else same.push('Cost of the parts list');

  const outer = (d: ProjectDoc) => { const e = d.enclosure; return e ? `${+(e.inner.l + 2 * e.wall).toFixed(1)} × ${+(e.inner.w + 2 * e.wall).toFixed(1)} × ${+(e.inner.h + e.floor + e.lid).toFixed(1)} mm` : 'none'; };
  if (outer(a) !== outer(b)) put({ id: 'outer', area: 'size', title: 'Outside of the enclosure', was: outer(a), now: outer(b), tone: 'neutral' }); else if (b.enclosure) same.push('Outside of the enclosure');
  const sticks = (d: ProjectDoc) => new Set((d.enclosure?.boards ?? []).filter((x) => x.x < 0 || x.y < 0 || x.x + x.l > d.enclosure!.inner.l || x.y + x.w > d.enclosure!.inner.w).map((x) => x.name)); const [sa, sb] = [sticks(a), sticks(b)];
  for (const n of sb) if (!sa.has(n)) put({ id: `room:${n}`, area: 'size', title: `Room for ${n}`, was: 'fits', now: 'reaches past the inner wall', tone: 'worse' });
  for (const n of sa) if (!sb.has(n)) put({ id: `room:${n}`, area: 'size', title: `Room for ${n}`, was: 'reaches past the inner wall', now: 'no longer in the way', tone: 'better' });

  const boardOk = (d: ProjectDoc) => !d.firmware || d.parts.some((p) => p.status !== 'rejected' && p.componentId === d.firmware!.board);
  if (boardOk(a) && !boardOk(b)) put({ id: 'fw', area: 'firmware', title: 'Board the firmware is set up for', was: 'in the design', now: `${lookup(b.firmware!.board)?.name ?? b.firmware!.board} is not in the design`, tone: 'worse' });
  const pins = (d: ProjectDoc) => { const r = new Set(d.parts.filter((p) => p.componentId === d.firmware?.board).map((p) => p.ref)); return new Set(d.connections.flatMap((c) => [c.from, c.to]).filter((x) => r.has(x.ref)).map((x) => x.pin)); };
  if (b.firmware && a.firmware?.board === b.firmware.board) { const [x, y] = [pins(a), pins(b)]; const plus = [...y].filter((p) => !x.has(p)); const minus = [...x].filter((p) => !y.has(p)); if (plus.length || minus.length) put({ id: 'fwpins', area: 'firmware', title: 'Pins the firmware has to match', was: minus.length ? `used ${minus.join(', ')}` : 'without the new ones', now: plus.length ? `uses ${plus.join(', ')}` : `no longer uses ${minus.join(', ')}`, tone: 'worse' }); else same.push('Pins the firmware uses'); }

  // Work that was already done and touches something that is different now.
  const bare = (d: ProjectDoc, ref: string) => { const p = d.parts.find((x) => x.ref === ref); return p ? JSON.stringify([p.componentId ?? null, p.name, p.qty, p.status === 'rejected']) : ''; };
  const parts = new Set([...a.parts, ...b.parts].map((p) => p.ref).filter((r) => bare(a, r) !== bare(b, r))); const wire = (d: ProjectDoc, id: string) => JSON.stringify(d.connections.find((c) => c.id === id) ?? null); const wires = new Set([...a.connections, ...b.connections].map((c) => c.id).filter((id) => wire(a, id) !== wire(b, id)));
  for (const s of b.steps) { if (!s.done || !a.steps.find((x) => x.id === s.id)?.done) continue; const hit = [...(s.parts ?? []).filter((r) => parts.has(r)), ...((s.connections ?? []).some((c) => wires.has(c)) ? ['wires'] : [])]; if (hit.length) put({ id: `step:${s.id}`, area: 'assembly', title: s.title, was: 'done', now: `done with the earlier ${hit.join(', ')}. Look at it again.`, tone: 'worse', refs: hit.filter((x) => x !== 'wires') }); }
  for (const c of b.checks) { if (c.status !== 'pass') continue; const hit = [...parts].filter((r) => new RegExp(`\\b${r}\\b`).test(c.text)); if (hit.length) put({ id: `check:${c.id}`, area: 'checks', title: c.text, was: 'passed', now: `passed before ${hit.join(', ')} changed. Do it again.`, tone: 'worse', refs: hit }); }

  const mm = (d: Partial<Record<string, number | undefined>>) => Object.values(d).filter((x) => x !== undefined).join(' × ');
  const kept = [...b.parts.filter((p) => p.currentBasis === 'user' && (p.typMa !== undefined || p.peakMa !== undefined)).map((p) => ({ title: `Current of ${p.ref}`, value: `${p.typMa ?? p.peakMa} mA` })), ...b.envelope.filter((e) => e.measured && mm(e.measured)).map((e) => ({ title: `Size of ${e.item}`, value: `${mm(e.measured!)} mm` }))];
  return { list, kept, same };
}

/** The few results worth interrupting for, in words. */
export function headline(e: Effects): string | null {
  const bad = e.list.filter((x) => x.tone === 'worse'); const first = (x: Effect) => (x.now === 'error' ? 0 : x.area === 'assembly' || x.area === 'checks' ? 2 : 1); const w = [...[...bad].sort((x, y) => first(x) - first(y)), ...e.list.filter((x) => x.area === 'power' && x.tone !== 'worse'), ...e.list.filter((x) => x.area === 'rules' && x.tone === 'better')]; if (!w.length) return null; const x = w[0]!; const more = w.length - 1;
  const text = x.area === 'rules' ? (x.tone === 'better' ? `Solved: ${x.title}` : `New ${x.now}: ${x.title}`) : `${x.title}: ${x.now}`;
  return `${text.replace(/\.$/, '')}.${more ? ` ${more} more result${more === 1 ? '' : 's'} changed.` : ''}`.slice(0, 260);
}
