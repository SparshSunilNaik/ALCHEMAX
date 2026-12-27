// Power budget. All sums are integer micro-units; every figure keeps track of what it is based on.
import type { Basis } from './catalog.ts';
import type { ProjectDoc, ProjectPart, Rail } from './project.ts';
import { add, currentFor, milliamps, mulDiv, power, scale, volts, type MicroA, type MicroV, type MicroW, showMa, showV, showW } from './units.ts';
import { Flow } from './reach.ts';
import { buildNets, type Lookup } from './wiring.ts';

export interface Load { ref: string; name: string; qty: number; typ: MicroA | null; peak: MicroA | null; basis: Basis; from: string }
export interface RailBudget {
  rail: Rail; volts: MicroV; loads: Load[];
  /** Totals over the loads whose current is known. */
  typ: MicroA; peak: MicroA; powerTyp: MicroW; powerPeak: MicroW;
  unknown: string[]; /** Only a typical figure is known, so the peak total is too low by an unknown amount. */ typOnly: string[]; capacity: MicroA | null; headroom: MicroA | null;
  /** Heat in the converter that feeds this rail, at typical and peak load. */
  lossTyp: MicroW | null; lossPeak: MicroW | null;
  error?: string;
}

/** Continuous load is kept to this share of a source's rating unless the user has a better number. */
export const DERATE_PCT = 80;
export const DEFAULT_EFFICIENCY_PCT = 85;

export function partCurrent(p: ProjectPart, lookup: Lookup): { typ: MicroA | null; peak: MicroA | null; peakKnown: boolean; basis: Basis; from: string } {
  if (p.typMa !== undefined || p.peakMa !== undefined) {
    const typ = p.typMa ?? p.peakMa!;
    const peak = p.peakMa ?? p.typMa!;
    return { typ: milliamps(typ), peak: milliamps(peak), peakKnown: p.peakMa !== undefined, basis: p.currentBasis, from: 'project part' };
  }
  const r = lookup(p.componentId)?.ratings.supplyMa;
  if (r && r.basis !== 'unknown' && (r.typ !== undefined || r.max !== undefined)) {
    return { typ: milliamps(r.typ ?? r.max!), peak: milliamps(r.max ?? r.typ!), peakKnown: r.max !== undefined, basis: r.basis, from: r.note ? `catalogue (${r.note})` : 'catalogue' };
  }
  return { typ: null, peak: null, peakKnown: false, basis: 'unknown', from: 'no figure available' };
}

export function railBudgets(doc: ProjectDoc, lookup: Lookup): RailBudget[] {
  const done = new Map<string, RailBudget>();
  const visiting = new Set<string>();
  const byId = new Map(doc.rails.map((r) => [r.id, r]));
  // Resistors and lights that hang straight on a supply. Nobody lists them as consumers, so they are found through the wires.
  let flow: Flow | null = null; const alive = new Set(doc.parts.filter((p) => p.status !== 'rejected').map((p) => p.ref)); const counted = new Set(doc.parts.filter((p) => p.typMa !== undefined || p.peakMa !== undefined).map((p) => p.ref));
  const direct = (rail: Rail) => {
    const plain = doc.parts.some((p) => alive.has(p.ref) && lookup(p.componentId)?.family === 'passive'); if (!plain || !doc.connections.length) return []; flow ??= new Flow(doc, lookup, buildNets({ ...doc, connections: doc.connections.filter((c) => alive.has(c.from.ref) && alive.has(c.to.ref)) }, lookup)); const v = Number(rail.volts); const same = (x: number) => Math.abs(x - v) <= Math.abs(v) * 0.05; const only = doc.rails.filter((r) => same(Number(r.volts))).length === 1;
    return flow.nets.flatMap((n) => { if (n.kind === 'ground') return []; const mine = flow!.supplies(n).some((s) => same(s.v) && (s.real ? s.ref === rail.partRef || (rail.source === 'external' && only) : doc.parts.find((p) => p.ref === s.ref)?.railId === rail.id && !flow!.supplies(n).some((q) => q.real && q.ref !== rail.partRef && rail.source === 'regulator'))); if (!mine) return []; const d = flow!.drain(n, v, counted); return d.amps >= 0.0005 || d.open.length ? [d] : []; });
  };

  const visit = (rail: Rail): RailBudget => {
    const hit = done.get(rail.id);
    if (hit) return hit;
    const v = volts(rail.volts);
    const b: RailBudget = { rail, volts: v, loads: [], typ: 0 as MicroA, peak: 0 as MicroA, powerTyp: 0 as MicroW, powerPeak: 0 as MicroW, unknown: [], typOnly: [], capacity: null, headroom: null, lossTyp: null, lossPeak: null };
    if (visiting.has(rail.id)) { b.error = 'Rails feed each other in a loop'; return b; }
    visiting.add(rail.id);
    for (const p of doc.parts) {
      if (p.railId !== rail.id || p.status === 'rejected') continue;
      const c = partCurrent(p, lookup);
      if (c.typ === null) b.unknown.push(p.ref); else if (!c.peakKnown) b.typOnly.push(p.ref);
      b.loads.push({ ref: p.ref, name: p.name, qty: p.qty, typ: c.typ === null ? null : scale(c.typ, p.qty), peak: c.peak === null ? null : scale(c.peak, p.qty), basis: c.basis, from: c.from });
    }
    for (const d of direct(rail)) { if (d.amps) { const i = milliamps(Math.round(d.amps * 1e6) / 1000); b.loads.push({ ref: d.refs[0] ?? 'R', name: `${d.refs.slice(0, 4).join(', ') || 'Resistors'}, straight on the supply`, qty: 1, typ: i, peak: i, basis: 'calculated', from: 'worked out from the wiring: voltage divided by resistance' }); } b.unknown.push(...d.open); }
    // Loads on downstream rails appear here, reflected through their converter.
    for (const child of doc.rails) {
      if (child.source !== 'regulator' || child.inputRailId !== rail.id) continue;
      const cb = visit(child);
      if (cb.error) { b.error = cb.error; continue; }
      b.unknown.push(...cb.unknown); b.typOnly.push(...cb.typOnly);
      const reflect = (i: MicroA): MicroA => {
        if (child.conversion !== 'switching') return i; // a linear regulator passes its load current straight through
        const eff = Math.round((efficiency(child, lookup, doc).pct) * 100);
        const pout = power(cb.volts, i);
        return v === 0 ? (0 as MicroA) : currentFor(mulDiv(pout, 10_000, eff) as MicroW, v);
      };
      b.loads.push({ ref: child.partRef ?? child.id, name: `${child.name} rail`, qty: 1, typ: reflect(cb.typ), peak: reflect(cb.peak), basis: 'calculated', from: child.conversion === 'switching' ? `converted at ${efficiency(child, lookup, doc).pct} %` : 'passes through' });
    }
    b.typ = add(...b.loads.map((l) => l.typ ?? (0 as MicroA)));
    b.peak = add(...b.loads.map((l) => l.peak ?? (0 as MicroA)));
    b.powerTyp = power(v, b.typ);
    b.powerPeak = power(v, b.peak);
    const cap = railCapacity(rail, doc, lookup);
    if (cap !== null) { b.capacity = milliamps(cap); b.headroom = (b.capacity - b.peak) as MicroA; }
    if (rail.source === 'regulator') {
      const input = rail.inputRailId ? byId.get(rail.inputRailId) : undefined;
      if (rail.conversion === 'linear' && input) {
        const drop = (volts(input.volts) - v) as MicroV;
        b.lossTyp = power(drop, b.typ);
        b.lossPeak = power(drop, b.peak);
      } else if (rail.conversion === 'switching') {
        const eff = Math.round(efficiency(rail, lookup, doc).pct * 100);
        const loss = (p: MicroW) => (mulDiv(p, 10_000, eff) - p) as MicroW;
        b.lossTyp = loss(b.powerTyp);
        b.lossPeak = loss(b.powerPeak);
      }
    }
    visiting.delete(rail.id);
    done.set(rail.id, b);
    return b;
  };
  return doc.rails.map(visit);
}

export function efficiency(rail: Rail, lookup: Lookup, doc: ProjectDoc): { pct: number; basis: Basis } {
  if (rail.efficiencyPct !== undefined) return { pct: rail.efficiencyPct, basis: rail.basis };
  const part = doc.parts.find((p) => p.ref === rail.partRef);
  const r = lookup(part?.componentId)?.ratings.efficiencyPct;
  // With only a range, the worst end decides.
  const pct = r?.typ ?? r?.min; if (r && pct !== undefined && r.basis !== 'unknown') return { pct, basis: r.basis };
  return { pct: DEFAULT_EFFICIENCY_PCT, basis: 'assumption' };
}

/** Loads whose peak is not known, so the sum is only a lower bound. */
export const openLoads = (b: RailBudget): string[] => [...new Set([...b.unknown, ...b.typOnly])];
/** What may be said about a rail. It "fits" only when its limit and the peak of everything on it are known. */
export type Fit = 'over' | 'open' | 'fits' | 'empty';
export const railFit = (b: RailBudget): Fit => (b.error || (b.headroom !== null && b.headroom < 0) ? 'over' : !b.loads.length ? 'empty' : b.capacity === null || openLoads(b).length ? 'open' : 'fits');
const atLeast = (sum: MicroA, gaps: boolean) => (!gaps ? showMa(sum) : sum > 0 ? `at least ${showMa(sum)}` : 'unknown');
export const typText = (b: RailBudget) => atLeast(b.typ, b.unknown.length > 0);
export const peakText = (b: RailBudget) => atLeast(b.peak, openLoads(b).length > 0);
/** One sentence about all rails, for messages. */
export function budgetSays(all: RailBudget[]): string {
  const over = all.filter((b) => railFit(b) === 'over'); if (over.length) return `Overloaded: ${over.map((b) => b.rail.name).join(', ')}.`;
  const open = all.filter((b) => railFit(b) === 'open'); const peaks = [...new Set(open.flatMap(openLoads))]; const limits = open.filter((b) => b.capacity === null).map((b) => b.rail.name);
  if (open.length) return `Cannot be judged yet. ${[peaks.length ? `the peak current of ${peaks.join(', ')}` : '', limits.length ? `the limit of ${limits.join(', ')}` : ''].filter(Boolean).join(' and ').replace(/^t/, 'T')} ${peaks.length + limits.length > 1 && (limits.length > 0 && peaks.length > 0) ? 'are' : 'is'} unknown.`;
  return all.some((b) => railFit(b) === 'fits') ? 'By these figures, every rail stays within its limit.' : 'Nothing draws current yet.';
}

/** The budget in words, as it is stored with the evidence. */
export const budgetRows = (b: RailBudget[]) => b.map((x) => ({ rail: x.rail.name, volts: showV(x.volts), typical: showMa(x.typ), peak: showMa(x.peak), powerPeak: showW(x.powerPeak), capacity: x.capacity === null ? 'unknown' : showMa(x.capacity), headroom: x.headroom === null ? 'unknown' : showMa(x.headroom), converterHeat: x.lossPeak === null ? null : showW(x.lossPeak), missing: x.unknown, typicalOnly: x.typOnly }));

/** The smaller of what the rail entry says and what the regulator is rated for. */
export function railCapacity(rail: Rail, doc: ProjectDoc, lookup: Lookup): number | null {
  const part = doc.parts.find((p) => p.ref === rail.partRef);
  // A part that was left out gives nothing, so its old limit says nothing.
  if (rail.partRef && (!part || part.status === 'rejected')) return null;
  const rated = lookup(part?.componentId)?.ratings.outputMaxMa;
  const xs = [rail.maxMa, rated && rated.basis !== 'unknown' ? (rated.max ?? rated.typ) : undefined].filter((x): x is number => x !== undefined);
  return xs.length ? Math.min(...xs) : null;
}

/** BOM total in minor units, with the refs that have no price. */
export function bomTotal(doc: ProjectDoc): { minor: number; missing: string[] } {
  let t = 0;
  const missing: string[] = [];
  for (const p of doc.parts) {
    if (p.status === 'rejected') continue;
    if (p.unitCost === undefined) missing.push(p.ref);
    else t += Math.round(p.unitCost * 100) * p.qty;
  }
  return { minor: t, missing };
}
