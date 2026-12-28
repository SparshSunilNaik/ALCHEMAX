// The bench: what is planned to be tried on real hardware, which values are known besides readings, and what is on the table. Readings that a person took stay in the notebook with their evidence; nothing in here can pass for one.
import { lowered } from './lowered.ts';
import { z } from 'zod';
import { Basis } from './catalog.ts';
import { convert, ExpectedFrom, judge, UNITS, type Verdict } from './measure.ts';
import type { ProjectDoc } from './project.ts';

/** Where a number comes from. The order runs from the physical world to made-up data. */
export const ORIGINS = {
  measured: { label: 'Measured', says: 'A person read it on a real instrument and wrote it down.' },
  calculated: { label: 'Calculated', says: 'Worked out from other values. Nothing was built.' },
  simulated: { label: 'Simulated', says: 'A model ran on this computer. No hardware was involved.' },
  datasheet: { label: 'From a data sheet', says: 'Printed by the maker for a typical part. Your part was not measured.' },
  estimated: { label: 'Estimated', says: 'A guess or rule of thumb. Replace it when you know better.' },
  synthetic: { label: 'Synthetic demonstration', says: 'Made up to show how the page works. It describes no real thing.' },
} as const;
export type Origin = keyof typeof ORIGINS;
export const ORIGIN_IDS = Object.keys(ORIGINS) as [Origin, ...Origin[]];
/** The one place that decides it: only a reading by a person says something about real hardware. */
export const isPhysical = (o: Origin): boolean => o === 'measured';
/** Whether a value of this origin can settle a check of this method. A check that asks for a measurement takes nothing else, whatever the number says. */
export const settles = (o: Origin, method: 'inspection' | 'calculation' | 'simulation' | 'tool' | 'measurement'): boolean => (method === 'measurement' ? isPhysical(o) : method === 'calculation' ? o === 'calculated' || o === 'simulated' : method === 'simulation' ? o === 'simulated' : false);

const Id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/); const Ref = z.string().regex(/^[A-Z]{1,4}[0-9]{1,3}$/); const T = (n: number) => z.string().min(1).max(n); const N = z.number().finite();
export const LAB_QUANTITIES = { voltage: 'Voltage', current: 'Current', resistance: 'Resistance', temperature: 'Temperature', frequency: 'Frequency', time: 'Timing', power: 'Power', length: 'Dimension', other: 'Something else' } as const;
export type LabQuantity = keyof typeof LAB_QUANTITIES;
/** What a value or a step is about: a part of the design, a net, or both. */
const On = z.object({ part: Ref.optional(), net: z.string().min(1).max(40).optional() }).strict();
const range = <S extends { lo?: number | undefined; hi?: number | undefined }>(x: S) => x.lo === undefined || x.hi === undefined || x.lo <= x.hi;

/** A value that is known without anybody having measured it. "Measured" is not among the origins here: a reading goes into the notebook, where it gets its evidence. */
export const Value = z.object({
  id: Id, what: T(200), quantity: z.enum(Object.keys(LAB_QUANTITIES) as [LabQuantity, ...LabQuantity[]]), /** The owner's own name for "something else". */ called: z.string().max(60).optional(),
  value: N, unit: z.string().min(1).max(12), origin: z.enum(['calculated', 'simulated', 'datasheet', 'estimated', 'synthetic']), uncertainty: N.min(0).optional(),
  on: On.optional(), /** The range in which it is expected. */ lo: N.optional(), hi: N.optional(), conditions: z.string().max(500).optional(), /** Which sheet, which run, which formula. */ source: z.string().max(300).optional(),
  revision: z.number().int().min(0).optional(), at: z.string().max(40), basis: Basis.default('user'), note: z.string().max(500).optional(),
}).strict().refine(range, { message: 'The lower limit is above the upper one', path: ['hi'] }).refine((v) => v.quantity !== 'other' || !!v.called?.trim(), { message: 'Say what this quantity is called', path: ['called'] });
export type Value = z.infer<typeof Value>;

const Expect = z.object({ what: T(200), unit: z.enum(UNITS), lo: N.optional(), hi: N.optional(), from: ExpectedFrom.optional() }).strict().refine(range, { message: 'The lower limit is above the upper one', path: ['hi'] });
export const PlanStep = z.object({ id: Id, text: T(1000), expect: Expect.optional(), on: On.optional(), /** The reading in the notebook that belongs to this step. Only the owner sets it. */ reading: z.string().max(60).optional() }).strict();
export type PlanStep = z.infer<typeof PlanStep>;
/** A plan for the bench. It describes what a person will do. Nothing in ALCHEMAX carries out a step or marks one as done. */
export const Plan = z.object({
  id: Id, title: T(200), objective: T(2000), equipment: z.array(T(200)).max(20).default([]), preconditions: z.array(T(500)).max(20).default([]), steps: z.array(PlanStep).min(1).max(40),
  /** When to stop at once. */ stop: z.array(T(500)).max(20).default([]), followUps: z.array(T(500)).max(20).default([]),
  findings: z.array(z.object({ id: Id, text: T(2000), at: z.string().max(40), basis: Basis }).strict()).max(60).default([]), status: z.enum(['planned', 'running', 'closed']).default('planned'), basis: Basis.default('user'),
}).strict().superRefine((p, c) => { const seen = new Set<string>(); p.steps.forEach((s, i) => { if (seen.has(s.id)) c.addIssue({ code: 'custom', message: `The step "${s.id}" is there twice`, path: ['steps', i] }); seen.add(s.id); }); });
export type Plan = z.infer<typeof Plan>;
/** Something on the table, as the owner described it. No serial number is kept. */
export const Device = z.object({ id: Id, name: T(200), kind: z.enum(['board', 'instrument', 'supply', 'adapter', 'other']), /** What it can do, in words. */ can: z.string().max(500).default(''), vendorId: z.string().regex(/^[0-9a-f]{4}$/).optional(), productId: z.string().regex(/^[0-9a-f]{4}$/).optional(), /** The speed to listen at. Nothing is opened because of it. */ baud: z.number().int().min(300).max(4_000_000).optional(), note: z.string().max(500).optional() }).strict();
export type Device = z.infer<typeof Device>;

const twice = (l: { id: string }[]) => new Set(l.map((x) => x.id)).size !== l.length;
export const Lab = z.object({ plans: z.array(Plan).max(60).default([]), values: z.array(Value).max(400).default([]), devices: z.array(Device).max(60).default([]), /** Kept from the first form of this area. */ notes: z.array(z.string().max(500)).max(50).default([]) }).strict()
  .superRefine((l, c) => { for (const k of ['plans', 'values', 'devices'] as const) if (twice(l[k])) c.addIssue({ code: 'custom', message: `An entry of the bench ${k} is there twice`, path: [k] }); });
export type Lab = z.infer<typeof Lab>;
export const emptyLab = (): Lab => ({ plans: [], values: [], devices: [], notes: [] });

const NewStep = PlanStep.omit({ reading: true });
/** One operation on this area. It is carried by a proposal and applied only when the owner accepts it. None of them can write a reading, link one, or close a plan. */
export const LabOp = z.discriminatedUnion('do', [
  z.object({ do: z.literal('plan.add'), plan: z.object({ id: Id, title: T(200), objective: T(2000), equipment: z.array(T(200)).max(20).default([]), preconditions: z.array(T(500)).max(20).default([]), steps: z.array(NewStep).min(1).max(40), stop: z.array(T(500)).max(20).default([]), followUps: z.array(T(500)).max(20).default([]) }).strict() }).strict(),
  z.object({ do: z.literal('plan.step'), plan: Id, step: NewStep }).strict(),
  z.object({ do: z.literal('plan.remove'), plan: Id }).strict(),
  z.object({ do: z.literal('finding.add'), plan: Id, text: T(2000) }).strict(),
  z.object({ do: z.literal('value.add'), value: z.object({ id: Id, what: T(200), quantity: Value.shape.quantity, called: z.string().max(60).optional(), value: N, unit: z.string().min(1).max(12), origin: z.enum(['calculated', 'simulated', 'datasheet', 'estimated']), uncertainty: N.min(0).optional(), on: On.optional(), lo: N.optional(), hi: N.optional(), conditions: z.string().max(500).optional(), source: z.string().max(300).optional() }).strict() }).strict(),
  z.object({ do: z.literal('note'), text: T(500) }).strict(),
]);
export type LabOp = z.infer<typeof LabOp>;

const no = (m: string): never => { throw new Error(m); };
const known = (d: ProjectDoc, on: { part?: string | undefined; net?: string | undefined } | undefined) => { if (on?.part && !d.parts.some((p) => p.ref === on.part)) no(`${on.part} is not in this project`); if (on?.net && !d.connections.some((c) => c.net === on.net) && !d.rails.some((r) => r.id === on.net || r.name === on.net)) no(`There is no net or rail "${on.net}" in this project`); };
/** Applies it to a copy of the design. Throws an Error with a sentence for the owner when it cannot be done. */
function applyLabAs(d: ProjectDoc, o: LabOp, basis: 'ai' | 'calculated' | 'user', id: string): void {
  const l = d.lab; const plan = (x: string) => l.plans.find((p) => p.id === x) ?? no('That plan is no longer there'); const free = (list: { id: string }[], want: string) => { let x = want; for (let i = 2; list.some((q) => q.id === x); i++) x = `${want.slice(0, 44)}-${i}`; return x; };
  switch (o.do) {
    case 'plan.add': { for (const s of o.plan.steps) known(d, s.on); const p = Plan.safeParse({ ...o.plan, id: free(l.plans, o.plan.id), findings: [], status: 'planned', basis }); if (!p.success) no(p.error.issues[0]!.message); if (l.plans.length >= 60) no('There are 60 plans already'); l.plans.push(p.data!); break; }
    case 'plan.step': { const p = plan(o.plan); if (p.status === 'closed') no('That plan is closed. Open a new one.'); known(d, o.step.on); if (p.steps.length >= 40) no('That plan has 40 steps already'); p.steps.push({ ...o.step, id: free(p.steps, o.step.id) }); break; }
    case 'plan.remove': { const p = plan(o.plan); if (p.steps.some((s) => s.reading) || p.findings.length) no('That plan has readings or findings. It stays, so that they keep their place. Close it instead.'); l.plans = l.plans.filter((x) => x !== p); break; }
    case 'finding.add': { const p = plan(o.plan); if (p.status === 'closed') no('That plan is closed. Open a new one.'); if (p.findings.length >= 60) no('That plan has 60 findings already'); p.findings.push({ id: free(p.findings, id), text: o.text, at: new Date().toISOString(), basis }); break; }
    case 'value.add': { known(d, o.value.on); const v = Value.safeParse({ ...o.value, id: free(l.values, o.value.id), at: new Date().toISOString(), basis }); if (!v.success) no(v.error.issues[0]!.message); if (l.values.length >= 400) no('There are 400 values already'); l.values.push(v.data!); break; }
    case 'note': l.notes.push(o.text); break;
  }
}
export const rangeText = (e: { lo?: number | undefined; hi?: number | undefined; unit: string }) => (e.lo !== undefined && e.hi !== undefined ? `${e.lo} to ${e.hi} ${e.unit}` : e.lo !== undefined ? `at least ${e.lo} ${e.unit}` : e.hi !== undefined ? `at most ${e.hi} ${e.unit}` : `in ${e.unit}`);
/** One line that says what the operation would do. */
export const titleLab = (o: LabOp, doc?: ProjectDoc): string => {
  const name = (id: string) => doc?.lab.plans.find((p) => p.id === id)?.title ?? id;
  switch (o.do) {
    case 'plan.add': return `Plan for the bench: ${o.plan.title}, ${o.plan.steps.length} step${o.plan.steps.length === 1 ? '' : 's'}. You carry them out, nothing runs by itself`;
    case 'plan.step': return `Another step in "${name(o.plan)}": ${o.step.text}${o.step.expect ? ` (expected ${rangeText(o.step.expect)})` : ''}`;
    case 'plan.remove': return `Take the plan "${name(o.plan)}" away`; case 'finding.add': return `Finding in "${name(o.plan)}": ${o.text}`;
    case 'value.add': return `${ORIGINS[o.value.origin].label} value, not a measurement: ${o.value.what} = ${o.value.value} ${o.value.unit}`; case 'note': return o.text;
  }
};
const about = (doc: ProjectDoc, on: { part?: string | undefined; net?: string | undefined } | undefined): Record<string, unknown> => { const p = on?.part ? doc.parts.find((x) => x.ref === on.part) : undefined; const r = on?.net ? doc.rails.find((x) => x.id === on.net || x.name === on.net) : undefined; return { ...(on?.part ? { [`part ${on.part}`]: p ? [p.componentId ?? p.name, p.status === 'rejected', p.railId ?? null] : null } : {}), ...(on?.net ? { [`net ${on.net}`]: r ? [r.volts, r.maxMa ?? null] : doc.connections.filter((c) => c.net === on.net).map((c) => `${c.from.ref}.${c.from.pin} ${c.to.ref}.${c.to.pin}`).sort() } : {}) }; };
const planState = (doc: ProjectDoc, id: string) => { const p = doc.lab.plans.find((x) => x.id === id); return { [`the plan ${id}`]: p ? [p.title, p.status, p.steps.map((s) => [s.id, s.text, s.expect ?? null, s.reading ?? null]), p.findings.length] : null }; };
/** The records it was worked out from. When one of them changes before the owner decides, the item is out of date. */
export const touchesLab = (o: LabOp, doc: ProjectDoc): Record<string, unknown> => {
  switch (o.do) {
    case 'plan.add': return Object.assign({}, ...o.plan.steps.map((s) => about(doc, s.on))) as Record<string, unknown>;
    case 'plan.step': return { ...planState(doc, o.plan), ...about(doc, o.step.on) }; case 'plan.remove': case 'finding.add': return planState(doc, o.plan);
    case 'value.add': return about(doc, o.value.on); case 'note': return {};
  }
};
/** The entries of this area by name, for the record of what an accepted item left behind. Findings and linked readings come later and take nothing away from what an item did. */
export const entriesLab = (doc: ProjectDoc): [string, object][] => [
  ...(doc.lab.plans ?? []).map((p): [string, object] => [`plan ${p.id}`, { title: p.title, objective: p.objective, steps: p.steps.map((s) => [s.id, s.text, s.expect ?? null]), stop: p.stop, /* A finding that was taken away again is no longer what the item left. */ findings: (p.findings ?? []).map((x) => [x.id, x.text]) }]),
  ...(doc.lab.values ?? []).map((v): [string, object] => [`value ${v.id}`, { what: v.what, value: v.value, unit: v.unit, origin: v.origin }]), ...(doc.lab.devices ?? []).map((v): [string, object] => [`device ${v.id}`, { name: v.name, kind: v.kind }]),
];
/** The entry an operation speaks of, and the fields it sets there. */
export const onLab = (o: LabOp, _doc: ProjectDoc): string | null => (o.do === 'plan.step' || o.do === 'finding.add' ? `plan ${o.plan}` : null);
export const setsLab = (_o: LabOp): string[] => [];

/** What a reading has to show for the comparison. This is the shape of a row of the notebook. */
export interface Reading { id: string; value: number | null; unit: string; uncertainty: number | null; confirmed: boolean; withdrawn: string | null }
export type StepVerdict = Verdict | 'open' | 'unconfirmed' | 'withdrawn' | 'other unit' | 'missing';
export const STEP_VERDICTS: Record<StepVerdict, string> = { pass: 'Within the expected range', fail: 'Outside the expected range', unclear: 'Too close to tell', recorded: 'Recorded, nothing to compare', open: 'No reading yet', unconfirmed: 'The reading is not confirmed yet', withdrawn: 'The reading was withdrawn', 'other unit': 'The reading has another kind of unit', missing: 'The reading is no longer in the notebook' };
/** Expected against observed, step by step. Only a confirmed reading that still stands is compared, and its uncertainty counts against it on both sides. */
export function compare(p: Plan, readings: Reading[]): { step: string; verdict: StepVerdict; value: number | null; unit: string | null }[] {
  return p.steps.map((s) => {
    const none = (verdict: StepVerdict) => ({ step: s.id, verdict, value: null, unit: null }); if (!s.reading) return none('open'); const m = readings.find((r) => r.id === s.reading); if (!m) return none('missing'); if (m.withdrawn) return none('withdrawn'); if (!m.confirmed) return none('unconfirmed');
    const e = s.expect; if (m.value === null || !e) return { step: s.id, verdict: 'recorded' as const, value: m.value, unit: m.unit }; const v = convert(m.value, m.unit, e.unit); const u = m.uncertainty === null ? 0 : convert(m.uncertainty, m.unit, e.unit) ?? 0; if (v === null) return none('other unit');
    const verdict: StepVerdict = e.lo !== undefined && e.hi !== undefined ? judge(v, (e.lo + e.hi) / 2, (e.hi - e.lo) / 2, u) : e.lo !== undefined ? (v - u >= e.lo ? 'pass' : v + u < e.lo ? 'fail' : 'unclear') : e.hi !== undefined ? (v + u <= e.hi ? 'pass' : v - u > e.hi ? 'fail' : 'unclear') : 'recorded';
    return { step: s.id, verdict, value: v, unit: e.unit };
  });
}
/** The plans as they go into a copy or come out of a file of somebody else: nothing is running or closed, no step points at a reading, and no finding of the first bench comes along. */
export const freshLab = (l: Lab): Lab => ({ ...l, plans: (l.plans ?? []).map((p) => ({ ...p, status: 'planned' as const, findings: [], steps: p.steps.map(({ reading: _r, ...s }) => s) })) });
/** Applies it to a copy of the design. Whatever a program changed with it ends as its suggestion, in every mark the changed entries have: that is decided here by comparing before and after, and by no single operation. */
export function applyLab(d: ProjectDoc, o: LabOp, basis: 'ai' | 'calculated' | 'user', id: string): void { const was = basis === 'ai' ? structuredClone({ m: d.lab, e: null }) : null; applyLabAs(d, o, basis, id); if (was) { lowered(was.m, d.lab);  } }
