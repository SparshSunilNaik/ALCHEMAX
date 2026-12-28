// Sentences about the bench. They become a plan to look at, an answer, or a reading for the owner to confirm. Nothing here writes anything.
import type { ProjectDoc, Rail } from './project.ts';
import type { LabOp, PlanStep } from './lab.ts';

/** A reading that was typed as a sentence. It has the form that the notebook takes, and it is shown before it is stored. */
export interface SaidReading { name: string; value: number; unit: string; instrument: string; component?: string; expected?: number; tolerance?: number; expectedFrom?: 'calculated' | 'requirement'; conditions: string }
export type LabWords = { ops: LabOp[]; says: string[] } | { ask: string } | { record: SaidReading; says: string[] } | null;

const UNIT: Record<string, string> = { v: 'V', volt: 'V', volts: 'V', mv: 'mV', ma: 'mA', a: 'A', amp: 'A', amps: 'A', ua: 'µA', 'µa': 'µA', ohm: 'Ω', ohms: 'Ω', 'ω': 'Ω', k: 'kΩ', kohm: 'kΩ', 'kω': 'kΩ', 'mω': 'MΩ', w: 'W', mw: 'mW', hz: 'Hz', khz: 'kHz', mm: 'mm', ms: 'ms', s: 's', c: '°C', '°c': '°C', 'degrees': '°C' };
const number = (t: string): { value: number; unit: string } | null => { const m = /(?<![\w.])(-?\d+(?:\.\d+)?)\s*(°\s?c|µa|[a-zA-Zωµ]{1,7})(?![\w])/i.exec(t); if (!m) return null; const u = UNIT[m[2]!.toLowerCase().replace(/\s/g, '')]; if (!u) return null; /* "M" for mega and "m" for milli differ only in their case. */ const unit = m[2] === 'MΩ' ? 'MΩ' : u; return { value: Number(m[1]), unit }; };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'plan';
/** A rail that the words name: by its name, by its id, or by its voltage when only one rail has it. */
function railIn(t: string, doc: ProjectDoc): Rail | 'several' | null {
  const l = ` ${t.toLowerCase().replace(/[^a-z0-9.+]+/g, ' ')} `; const by = doc.rails.filter((r) => l.includes(` ${r.name.toLowerCase().replace(/[^a-z0-9.+]+/g, ' ').trim()} `) || l.includes(` ${r.id.toLowerCase()} `)); if (by.length === 1) return by[0]!; if (by.length > 1) return 'several';
  const m = /(-?\d+(?:\.\d+)?)\s*v(?:olts?)?\b/i.exec(t) ?? /\b(\d)v(\d)\b/i.exec(t); if (!m) return null; const v = m[2] !== undefined && /^\dv\d$/i.test(m[0]) ? Number(`${m[1]}.${m[2]}`) : Number(m[1]); const hit = doc.rails.filter((r) => Math.abs(r.volts - v) < 1e-9); return hit.length === 1 ? hit[0]! : hit.length > 1 ? 'several' : null;
}
const partIn = (t: string, doc: ProjectDoc) => { const live = doc.parts.filter((p) => p.status !== 'rejected'); const ref = (t.match(/\b[A-Z]{1,4}\d{1,3}\b/g) ?? []).map((r) => live.find((p) => p.ref === r)).find(Boolean); if (ref) return ref; const l = t.toLowerCase(); const named = live.filter((p) => p.name.length > 2 && l.includes(p.name.toLowerCase())); return named.length === 1 ? named[0]! : null; };
const railNames = (doc: ProjectDoc) => doc.rails.map((r) => `${r.name} (${r.volts} V)`).join(', ');
/** The first readings on a new build, in the order in which they protect the most: the supply alone, then each rail, then what hangs on it. */
export function firstReadings(doc: ProjectDoc): string[] {
  if (!doc.rails.length) return ['This design has no supply rail yet, so there is no voltage to expect. Add the rails under Electronics, Power first.'];
  const out = ['Before anything is connected: look at every wire against the connection table, with the power off.']; const ext = doc.rails.filter((r) => r.source === 'external'); const reg = doc.rails.filter((r) => r.source !== 'external');
  for (const r of ext) out.push(`The supply alone, with nothing connected: ${r.name}, expected about ${r.volts} V.`); for (const r of reg) out.push(`${r.name} at the output of its regulator, expected about ${r.volts} V, before any part that it feeds is connected.`);
  const fed = doc.parts.filter((p) => p.status !== 'rejected' && p.railId); if (fed.length) out.push(`Then each rail again with its parts connected, one part at a time: ${fed.slice(0, 8).map((p) => p.ref).join(', ')}${fed.length > 8 ? ' and the others' : ''}.`);
  out.push('The current of the whole design at rest, compared with the power budget.', 'These are suggestions for a person with a multimeter. ALCHEMAX measures nothing and cannot know that it is safe to switch on.'); return out;
}
const TOL = 5;
function railPlan(r: Rail, doc: ProjectDoc): LabOp {
  const lo = Number((r.volts * (1 - TOL / 100)).toPrecision(4)); const hi = Number((r.volts * (1 + TOL / 100)).toPrecision(4)); const [a, b] = lo <= hi ? [lo, hi] : [hi, lo]; const fed = doc.parts.filter((p) => p.status !== 'rejected' && p.railId === r.id);
  const steps: Omit<PlanStep, 'reading'>[] = [
    { id: 'look', text: `With the power off, compare the wires of ${r.name} with the connection table. Look for a bridge between ${r.name} and ground.` },
    { id: 'alone', text: `Disconnect what ${r.name} feeds. Switch the supply on and measure ${r.name} against ground.`, expect: { what: `${r.name} with nothing connected`, unit: 'V', lo: a, hi: b, from: 'calculated' }, on: { net: r.id } },
    ...(fed.length ? [{ id: 'loaded', text: `Switch off, connect ${fed.map((p) => p.ref).join(', ')}, switch on and measure ${r.name} again.`, expect: { what: `${r.name} with its parts connected`, unit: 'V' as const, lo: a, hi: b, from: 'calculated' as const }, on: { net: r.id } }] : []),
  ];
  return { do: 'plan.add', plan: { id: `test-${slug(r.id)}`, title: `Test of ${r.name}`, objective: `Find out whether ${r.name} really has about ${r.volts} V, alone and with its parts connected.`, equipment: ['Multimeter'], preconditions: ['The wiring was compared with the connection table.', 'Nothing that could be damaged by a wrong voltage is connected in the first step.'], steps, stop: ['Something gets warm, smells or makes a noise: switch off at once.', `The reading is far from ${r.volts} V: switch off and do not connect anything else.`], followUps: [] } };
}
/** Reads a sentence about the bench. Null means that it is about something else. */
export function labWords(text: string, doc: ProjectDoc): LabWords {
  const t = text.trim(); const l = t.toLowerCase();
  if (/\bwhat\b.*\b(?:should|shall|do|can)\b.*\bi\b.*\b(?:measure|test|check)\b.*\bfirst\b|\bwhat\b.*\bmeasure\b.*\bfirst\b|\bwhere\b.*\bstart\b.*\bmeasur/.test(l)) return { ops: [], says: firstReadings(doc) };
  if (/^(?:please\s+)?(?:record|note|log|write down|i (?:measured|read|got))\b/.test(l)) {
    const n = number(t); if (!n) return { ask: 'Which value did you read, and in which unit? For example: "Record 3.28 V on the 3V3 rail with my multimeter".' };
    const r = railIn(t.replace(/(-?\d+(?:\.\d+)?)\s*[a-zA-Zµ°Ω]+/, ' '), doc); const p = partIn(t, doc); if (r === 'several') return { ask: `Several rails fit. Which one was it: ${railNames(doc)}?` };
    const inst = /\bwith\s+(?:my|the|a|an)\s+([a-z][\w -]{2,60}?)(?:[.,;]|$)/i.exec(t)?.[1]?.trim(); if (!inst) return { ask: 'Which instrument did you read it on? A reading without one cannot be judged later.' };
    const name = r ? `${r.name}` : p ? `${p.ref} ${p.name}` : /\bon\s+(?:the\s+)?(.{2,80}?)\s+with\b/i.exec(t)?.[1]; if (!name) return { ask: 'Where did you measure it: on which rail, part or pin?' };
    const rec: SaidReading = { name: name.slice(0, 200), value: n.value, unit: n.unit, instrument: inst.slice(0, 200), conditions: '', ...(p ? { component: p.ref } : {}), ...(r && n.unit === 'V' ? { expected: r.volts, expectedFrom: 'calculated' as const } : {}) };
    return { record: rec, says: [`A reading of ${n.value} ${n.unit} on ${name}, read on ${inst}. It is your own entry. Look at it and confirm it, and it goes into the notebook.`, ...(rec.expected !== undefined ? [`The design expects ${rec.expected} V there. No tolerance is known, so there is no verdict until you give one.`] : [])] };
  }
  if (/^(?:please\s+)?(?:plan|prepare|set up|design|make|create|write)\b.*\b(?:test|experiment|measurement|check)\b/.test(l)) {
    const r = railIn(t, doc); if (r === 'several') return { ask: `Several rails fit. Which one should the test be about: ${railNames(doc)}?` }; if (r) return { ops: [railPlan(r, doc)], says: [`A plan to test ${r.name}. The range of ±${TOL} % around ${r.volts} V is a starting assumption and not from a data sheet: change it to what your parts allow.`, 'You carry out every step yourself. ALCHEMAX switches nothing on and marks nothing as done.'] };
    const p = partIn(t, doc); if (p) { const rail = doc.rails.find((x) => x.id === p.railId); const steps: Omit<PlanStep, 'reading'>[] = [{ id: 'look', text: `With the power off, compare every wire of ${p.ref} with the connection table.`, on: { part: p.ref } }, ...(rail ? [{ id: 'supply', text: `Switch on and measure the supply of ${p.ref} at its own pins, not at the source.`, expect: { what: `Supply at ${p.ref}`, unit: 'V' as const, lo: Number((rail.volts * 0.95).toPrecision(4)), hi: Number((rail.volts * 1.05).toPrecision(4)), from: 'calculated' as const }, on: { part: p.ref, net: rail.id } }] : []), { id: 'works', text: `Check that ${p.ref} does what it is for, and write down what you saw.`, on: { part: p.ref } }];
      return { ops: [{ do: 'plan.add', plan: { id: `test-${slug(p.ref)}`, title: `Test of ${p.ref} ${p.name}`.slice(0, 200), objective: `Find out whether ${p.ref} is wired as planned, gets its supply and works.`, equipment: ['Multimeter'], preconditions: ['The supply rail was tested alone first.'], steps, stop: ['Something gets warm, smells or makes a noise: switch off at once.'], followUps: [] } }], says: [`A plan to test ${p.ref}.${rail ? ` The range of ±${TOL} % around ${rail.volts} V is a starting assumption.` : ` ${p.ref} has no supply rail on record, so the plan expects no voltage.`}`, 'You carry out every step yourself.'] }; }
    return { ask: doc.rails.length || doc.parts.length ? `What should the test be about? Name a rail${doc.rails.length ? ` (${railNames(doc)})` : ''} or a part, for example ${doc.parts[0]?.ref ?? 'U1'}.` : 'This design has no rails and no parts yet, so there is nothing to test.' };
  }
  return null;
}
