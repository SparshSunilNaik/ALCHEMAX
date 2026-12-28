// The project document: one validated, versioned JSON structure per invention.
import { z } from 'zod';
import { Basis, HttpUrl, Pin } from './catalog.ts';
import { Circuit } from './circuit.ts';
import { MeasureGoal } from './measure.ts';
import { emptyMechanical, Mechanical } from './mech.ts';
import { emptyLab, Lab } from './lab.ts';
import { emptyFab, Fab } from './fab.ts';

export const DOC_VERSION = 1;

const Id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/);
const Text = z.string().max(2000);
const Short = z.string().min(1).max(200);
const Mm = z.number().finite().min(0).max(5000);

export const STAGES = ['idea', 'requirements', 'architecture', 'design', 'validation', 'assembly', 'testing', 'revision'] as const;
export const Stage = z.enum(STAGES);
export type Stage = z.infer<typeof Stage>;

export const ReviewStatus = z.enum(['proposed', 'accepted', 'rejected']);

const verifiedNeedsSource = <T extends { basis: Basis; source?: string | undefined }>(c: T) => c.basis !== 'verified' || !!c.source;
const verifiedMsg = { message: 'A verified claim needs a source link', path: ['source'] };

export const Claim = z
  .object({ id: Id, text: Text.min(1), basis: Basis, status: ReviewStatus.default('proposed'), source: HttpUrl.optional(), note: Text.optional() })
  .strict()
  .refine(verifiedNeedsSource, verifiedMsg);
export type Claim = z.infer<typeof Claim>;

export const Requirement = z
  .object({
    id: Id, text: Text.min(1), kind: z.enum(['goal', 'functional', 'electrical', 'mechanical', 'software', 'constraint']),
    priority: z.enum(['must', 'should', 'could']).default('should'),
    basis: Basis, status: ReviewStatus.default('proposed'), source: HttpUrl.optional(), note: Text.optional(),
  })
  .strict()
  .refine(verifiedNeedsSource, verifiedMsg);
export type Requirement = z.infer<typeof Requirement>;

export const PartRef = z.string().regex(/^[A-Z]{1,4}[0-9]{1,3}$/, 'use a reference like U1 or SW2');

export const ProjectPart = z
  .object({
    ref: PartRef, name: Short, role: z.string().max(200).default(''),
    /** Catalogue id of the exact variant. Absent means "not chosen yet", so ratings are unknown. */
    componentId: z.string().max(64).optional(),
    qty: z.number().int().min(1).max(999).default(1),
    /** Rail that feeds this part. */
    railId: Id.optional(),
    typMa: z.number().finite().min(0).max(1e6).optional(),
    peakMa: z.number().finite().min(0).max(1e6).optional(),
    currentBasis: Basis.default('unknown'),
    unitCost: z.number().finite().min(0).max(1e7).optional(),
    costBasis: Basis.default('unknown'),
    i2cAddress: z.number().int().min(3).max(0x77).optional(),
    ohms: z.number().finite().positive().max(1e9).optional(),
    /** Value of a capacitor. Added in 1.3. */
    farads: z.number().finite().positive().max(1).optional(),
    /** Prices the owner was quoted. ALCHEMAX never looks up a price. */
    quotes: z.array(z.object({ id: Id, supplier: Short, unitCost: z.number().finite().min(0).max(1e7), currency: z.string().regex(/^[A-Z]{3}$/), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), url: HttpUrl.optional(), note: z.string().max(500).optional() }).strict()).max(10).optional(),
    /** Pins entered by the user for a part the catalogue has no documented pins for. */
    pins: z.array(Pin).max(120).optional(),
    x: z.number().finite().min(-4000).max(8000).default(0), y: z.number().finite().min(-4000).max(8000).default(0),
    basis: Basis, status: ReviewStatus.default('proposed'), note: Text.optional(),
  })
  .strict()
  .refine((p) => p.typMa === undefined || p.peakMa === undefined || p.typMa <= p.peakMa, { message: 'Typical current exceeds peak current', path: ['peakMa'] });
export type ProjectPart = z.infer<typeof ProjectPart>;

export const Rail = z
  .object({
    id: Id, name: Short, volts: z.number().finite().min(-60).max(60),
    /** What the source can deliver. */
    maxMa: z.number().finite().min(0).max(1e5).optional(), /** Who says so, where that is somebody else than for the voltage. */ limitBasis: Basis.optional(),
    source: z.enum(['external', 'regulator']).default('external'),
    /** Upstream rail and regulator part when source is "regulator". */
    inputRailId: Id.optional(), partRef: PartRef.optional(),
    conversion: z.enum(['none', 'linear', 'switching']).default('none'),
    efficiencyPct: z.number().finite().min(1).max(100).optional(),
    basis: Basis, note: Text.optional(),
  })
  .strict();
export type Rail = z.infer<typeof Rail>;

export const PinPoint = z.object({ ref: PartRef, pin: z.string().min(1).max(40) }).strict();
export type PinPoint = z.infer<typeof PinPoint>;
export const SIGNALS = ['power', 'ground', 'gpio', 'i2c', 'spi', 'uart', 'analog', 'pwm', 'usb', 'other'] as const;
export const Connection = z
  .object({
    id: Id, from: PinPoint, to: PinPoint, signal: z.enum(SIGNALS), net: z.string().max(40).optional(),
    status: z.enum(['provisional', 'reviewed']).default('provisional'), basis: Basis, note: Text.optional(),
  })
  .strict()
  .refine((c) => c.from.ref !== c.to.ref || c.from.pin !== c.to.pin, { message: 'A connection needs two different pins' });
export type Connection = z.infer<typeof Connection>;

export const BLOCK_KINDS = ['compute', 'input', 'display', 'sensor', 'power', 'comms', 'actuator', 'storage', 'mechanical', 'cooling', 'software'] as const;
export const Block = z
  .object({ id: Id, label: Short, kind: z.enum(BLOCK_KINDS), x: z.number().finite(), y: z.number().finite(), partRef: PartRef.optional(), basis: Basis.default('assumption'), note: Text.optional() })
  .strict();
export type Block = z.infer<typeof Block>;
export const BlockLink = z.object({ id: Id, from: Id, to: Id, kind: z.enum(['power', 'data', 'mechanical', 'thermal']), label: z.string().max(80).default('') }).strict();
export type BlockLink = z.infer<typeof BlockLink>;

const Dims = z.object({ l: Mm, w: Mm, h: Mm }).strict();
export const EnvelopeItem = z
  .object({ id: Id, item: Short, dims: Dims.partial(), basis: Basis, source: HttpUrl.optional(), measured: Dims.partial().optional(), note: Text.optional() })
  .strict()
  .refine(verifiedNeedsSource, verifiedMsg);
export type EnvelopeItem = z.infer<typeof EnvelopeItem>;

export const SIDES = ['front', 'back', 'left', 'right', 'floor', 'lid'] as const;
export const Enclosure = z
  .object({
    inner: z.object({ l: Mm.min(5), w: Mm.min(5), h: Mm.min(3) }).strict(),
    wall: z.number().min(0.8).max(20), floor: z.number().min(0.8).max(20), lid: z.number().min(0.8).max(20),
    /** Gap per side between mating printed parts. */
    fitGap: z.number().min(0).max(3), fitGapBasis: Basis,
    boards: z.array(z.object({
      id: Id, name: Short, l: Mm, w: Mm, x: Mm, y: Mm, standoff: z.number().min(0).max(50),
      postD: z.number().min(2).max(20), holeD: z.number().min(0).max(10),
      holes: z.array(z.object({ x: Mm, y: Mm }).strict()).max(12), basis: Basis, source: HttpUrl.optional(),
    }).strict()).max(12),
    cutouts: z.array(z.object({
      id: Id, name: Short, side: z.enum(SIDES), shape: z.enum(['rect', 'round']),
      /** Centre of the opening, measured from the inner lower-left corner of that face, seen from outside. */
      x: Mm, y: Mm, w: Mm.min(0.5), h: Mm.min(0.5), basis: Basis,
    }).strict()).max(60),
    vents: z.object({ side: z.enum(SIDES), count: z.number().int().min(0).max(40), slotW: z.number().min(0.8).max(20), slotH: z.number().min(2).max(300), pitch: z.number().min(1.6).max(60) }).strict().optional(),
    basis: Basis, note: Text.optional(),
  })
  .strict();
export type Enclosure = z.infer<typeof Enclosure>;

export const Risk = z
  .object({ id: Id, title: Short, area: z.enum(['electrical', 'mechanical', 'software', 'thermal', 'safety', 'supply', 'schedule']), likelihood: z.number().int().min(1).max(5), impact: z.number().int().min(1).max(5), mitigation: Text, status: z.enum(['open', 'mitigated', 'accepted', 'closed']), basis: Basis })
  .strict();
export type Risk = z.infer<typeof Risk>;

export const CheckItem = z
  .object({ id: Id, text: Text.min(1), method: z.enum(['inspection', 'calculation', 'simulation', 'tool', 'measurement']), expected: Text.optional(), status: z.enum(['pending', 'pass', 'fail', 'skipped']), evidenceId: z.string().max(60).optional(), note: Text.optional(), /** Written by an AI program. */ by: z.literal('ai').optional(),
    /** The next three are written by the gate alone. What a caller sends here counts for nothing. A fingerprint of the design that somebody looked at, */ holdsFor: z.string().max(64).optional(), /** why a check that had passed is open again, */ lapsed: z.string().max(400).optional(), /** and that nobody can know whether it still holds, so that the owner may say so once. */ askAgain: z.literal(true).optional() })
  .strict()
  // A physical check cannot be ticked without pointing at the evidence for it.
  .refine((c) => c.status !== 'pass' || c.method === 'inspection' || !!c.evidenceId, { message: 'A passed check needs linked evidence', path: ['evidenceId'] });
export type CheckItem = z.infer<typeof CheckItem>;

/** One step of a physical build. Only the owner can mark it as done; no program and no model can. */
export const Step = z.object({
  id: Id, title: Short, detail: Text, warning: Text.optional(), verify: Text.optional(), done: z.boolean().default(false),
  purpose: Text.optional(), parts: z.array(PartRef).max(40).optional(), tools: z.array(Short).max(20).optional(),
  /** Steps that have to be finished first. */
  needs: z.array(Id).max(20).optional(),
  connections: z.array(Id).max(60).optional(), view: z.enum(['assembly', 'exploded', 'architecture', 'electrical', 'fabrication', 'diagnostics']).optional(),
  measure: z.array(MeasureGoal).max(10).optional(), criteria: z.array(Text.min(1)).max(10).optional(), note: Text.optional(), basis: Basis.optional(),
}).strict();
export type Step = z.infer<typeof Step>;

/** Where a part is drawn on the table. This moves the picture only: it is no mechanical position and changes no dimension or wire. */
export const Placement = z.object({ ref: z.string().min(1).max(20), dx: z.number().finite().min(-600).max(600), dy: z.number().finite().min(-600).max(600), turn: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0) }).strict();
export type Placement = z.infer<typeof Placement>;

export const NOTE_KINDS = { note: 'Design note', question: 'Question', measurement: 'Measurement note', assembly: 'Assembly', clearance: 'Clearance', observation: 'Observation' } as const;
export type NoteKind = keyof typeof NOTE_KINDS;
export const Annotation = z.object({
  id: Id, kind: z.enum(Object.keys(NOTE_KINDS) as [NoteKind, ...NoteKind[]]), text: Text.min(1),
  /** What it is pinned to: a part, a connection, the enclosure, or the whole project. */
  on: z.enum(['project', 'part', 'connection', 'enclosure']), target: z.string().max(60).optional(),
  status: z.enum(['open', 'resolved']).default('open'), created: z.string().max(40), basis: Basis.default('user'),
}).strict().refine((a) => (a.on === 'part' || a.on === 'connection') === !!a.target, { message: 'A note on a part or a connection needs to say which one', path: ['target'] });
export type Annotation = z.infer<typeof Annotation>;

/** A stretch of the road ahead. The owner decides when it is finished. */
export const Milestone = z.object({ id: Id, title: Short, goal: Text, criteria: z.array(Text.min(1)).max(12), status: z.enum(['open', 'done']).default('open'), note: Text.optional(), basis: Basis.default('assumption') }).strict();
export type Milestone = z.infer<typeof Milestone>;

export const Concept = z
  .object({ id: Id, name: Short, summary: Text, pros: z.array(Text).max(12), cons: z.array(Text).max(12), parts: z.array(z.object({ name: Short, componentId: z.string().max(64).optional(), basis: Basis, note: Text.optional() }).strict()).max(30), facts: z.array(z.object({ label: Short, value: Short, basis: Basis }).strict()).max(16), status: z.enum(['candidate', 'selected', 'set-aside']) })
  .strict();
export type Concept = z.infer<typeof Concept>;

/** Which part took the place of which, and what was known about the old one. Results from before that moment describe the old design. */
export const Replacement = z.object({
  id: Id, ref: PartRef, at: z.string().max(40),
  from: z.object({ componentId: z.string().max(64).optional(), name: Short, typMa: z.number().optional(), peakMa: z.number().optional(), unitCost: z.number().optional(), note: Text.optional() }).strict(),
  to: z.object({ componentId: z.string().max(64), name: Short }).strict(),
  moved: z.array(z.object({ id: Id, was: z.string().max(40), now: z.string().max(40) }).strict()).max(200), dropped: z.array(z.string().max(200)).max(200),
}).strict();
export type Replacement = z.infer<typeof Replacement>;

export const FRAMEWORKS = ['pio-arduino', 'arduino', 'esp-idf', 'pico-sdk', 'micropython', 'portable-c'] as const;
export const Framework = z.enum(FRAMEWORKS);
export type Framework = z.infer<typeof Framework>;

export const ProjectDoc = z
  .object({
    schema: z.literal(DOC_VERSION),
    name: Short, summary: Text, intendedUse: Text,
    targetHardware: z.string().max(300),
    budget: z.object({ amount: z.number().finite().min(0).max(1e9).optional(), currency: z.string().regex(/^[A-Z]{3}$/) }).strict(),
    requirements: z.array(Requirement).max(300),
    architecture: z.object({ electrical: z.array(Claim).max(100), software: z.array(Claim).max(100), mechanical: z.array(Claim).max(100) }).strict(),
    unknowns: z.array(Claim).max(100),
    concepts: z.array(Concept).max(12),
    blocks: z.array(Block).max(80), links: z.array(BlockLink).max(200),
    parts: z.array(ProjectPart).max(200), rails: z.array(Rail).max(24), connections: z.array(Connection).max(1000),
    envelope: z.array(EnvelopeItem).max(80), enclosure: Enclosure.nullable(),
    firmware: z.object({ framework: Framework, board: z.string().max(80) }).strict().nullable(),
    risks: z.array(Risk).max(100), checks: z.array(CheckItem).max(200), steps: z.array(Step).max(200),
    references: z.array(z.object({ id: Id, title: Short, url: HttpUrl, note: Text.optional() }).strict()).max(200),
    // Added in 1.0. Older documents do not have these, see upgradeDoc.
    placement: z.array(Placement).max(200).default([]), annotations: z.array(Annotation).max(300).default([]), circuits: z.array(Circuit).max(30).default([]), milestones: z.array(Milestone).max(30).default([]),
    // Added in 1.1.
    replacements: z.array(Replacement).max(100).default([]),
    // Added in 1.4 to 1.7: where things sit, what is planned on the bench, and how it is made.
    mechanical: Mechanical.default(emptyMechanical), lab: Lab.default(emptyLab), fab: Fab.default(emptyFab),
  })
  .strict()
  .superRefine((d, ctx) => {
    const dup = (path: string, xs: string[]) => {
      const seen = new Set<string>();
      xs.forEach((x, i) => { if (seen.has(x)) ctx.addIssue({ code: 'custom', message: `"${x}" is used twice`, path: [path, i] }); seen.add(x); });
    };
    dup('parts', d.parts.map((p) => p.ref));
    for (const k of ['requirements', 'rails', 'connections', 'blocks', 'links', 'risks', 'checks', 'steps', 'concepts', 'envelope', 'unknowns', 'annotations', 'circuits', 'milestones'] as const) dup(k, d[k].map((x) => x.id));
    const refs = new Set(d.parts.map((p) => p.ref));
    d.connections.forEach((c, i) => { for (const e of [c.from, c.to]) if (!refs.has(e.ref)) ctx.addIssue({ code: 'custom', message: `Connection refers to ${e.ref}, which is not in the parts list`, path: ['connections', i] }); });
    const rails = new Set(d.rails.map((r) => r.id));
    d.parts.forEach((p, i) => { if (p.railId && !rails.has(p.railId)) ctx.addIssue({ code: 'custom', message: `${p.ref} uses a rail that does not exist`, path: ['parts', i, 'railId'] }); });
    d.rails.forEach((r, i) => { if (r.inputRailId && (!rails.has(r.inputRailId) || r.inputRailId === r.id)) ctx.addIssue({ code: 'custom', message: `${r.name} has an invalid input rail`, path: ['rails', i, 'inputRailId'] }); });
    dup('placement', d.placement.map((p) => p.ref));
    const steps = new Map(d.steps.map((x) => [x.id, x.needs ?? []]));
    d.steps.forEach((x, i) => {
      for (const n of x.needs ?? []) if (!steps.has(n)) ctx.addIssue({ code: 'custom', message: `Step "${x.title}" waits for a step that does not exist`, path: ['steps', i, 'needs'] });
      // A step that waits for itself, directly or in a circle, could never start.
      const seen = new Set<string>(); const todo = [...(x.needs ?? [])]; while (todo.length) { const n = todo.pop()!; if (n === x.id) { ctx.addIssue({ code: 'custom', message: `Step "${x.title}" waits for itself`, path: ['steps', i, 'needs'] }); break; } if (!seen.has(n)) { seen.add(n); todo.push(...(steps.get(n) ?? [])); } }
    });
    const blocks = new Set(d.blocks.map((b) => b.id));
    d.links.forEach((l, i) => { if (!blocks.has(l.from) || !blocks.has(l.to)) ctx.addIssue({ code: 'custom', message: 'Link refers to a missing block', path: ['links', i] }); });
  });
export type ProjectDoc = z.infer<typeof ProjectDoc>;

export function emptyDoc(name: string, summary = ''): ProjectDoc {
  return {
    schema: DOC_VERSION, name, summary, intendedUse: '', targetHardware: '', budget: { currency: 'INR' },
    requirements: [], architecture: { electrical: [], software: [], mechanical: [] }, unknowns: [], concepts: [],
    blocks: [], links: [], parts: [], rails: [], connections: [], envelope: [], enclosure: null, firmware: null,
    risks: [], checks: [], steps: [], references: [], placement: [], annotations: [], circuits: [], milestones: [], replacements: [], mechanical: emptyMechanical(), lab: emptyLab(), fab: emptyFab(),
  };
}
/** Gives documents written by an older version the fields that were added since. Nothing else about them changes. */
/** Stops at a design that no page could show: a list that is missing, or an entry in it that is nothing. What a value means is looked at when it is stored. */
export function whole(d: ProjectDoc): void { if (!d || typeof d !== 'object' || typeof d.name !== 'string') throw new Error('This design has no name'); for (const [k, v] of Object.entries(emptyDoc('x'))) { const l = (d as unknown as Record<string, unknown>)[k]; if (Array.isArray(v) && (!Array.isArray(l) || l.some((x) => x === null || x === undefined))) throw new Error(`The list ${k} is damaged`); } if (d.connections.some((c) => !c.from?.ref || !c.to?.ref)) throw new Error('A wire is damaged'); }
export function upgradeDoc(raw: unknown): ProjectDoc { const d = raw as ProjectDoc; return { ...d, placement: d.placement ?? [], annotations: d.annotations ?? [], circuits: d.circuits ?? [], milestones: d.milestones ?? [], replacements: d.replacements ?? [], mechanical: d.mechanical ?? emptyMechanical(), lab: d.lab ?? emptyLab(), fab: d.fab ?? emptyFab() }; }

/** What kind of proof a piece of evidence is. Ordered from weakest to strongest claim about the physical world. */
export const LEVELS = {
  analytical: { label: 'Calculated', says: 'A formula was evaluated. Nothing was built or simulated.' },
  static: { label: 'Rule check', says: 'Stored design data was checked against rules. Nothing was powered.' },
  simplified: { label: 'Simplified model', says: 'A reduced model written for ALCHEMAX ran. Real parts will differ.' },
  simulator: { label: 'Circuit simulator', says: 'A real simulator ran on an idealised circuit. No hardware was involved.' },
  geometry: { label: 'Geometry export', says: 'A solid model was computed. Fit is unproven until it is printed and measured.' },
  toolrun: { label: 'Engineering tool', says: 'An external tool ran and this is what it reported.' },
  hosttest: { label: 'Host test', says: 'Code ran on this computer, not on the target board.' },
  measured: { label: 'Measured', says: 'A person measured real hardware and recorded the result.' },
} as const;
export type Level = keyof typeof LEVELS;

/** Which kinds of proof can settle a check of each method. Inspection needs a person, not evidence. */
export const PROOF_FOR: Record<'inspection' | 'calculation' | 'simulation' | 'tool' | 'measurement', Level[]> = { measurement: ['measured'], tool: ['toolrun', 'hosttest', 'simulator', 'geometry'], simulation: ['simulator', 'simplified'], calculation: ['analytical', 'static', 'simulator'], inspection: [] };

export const BASIS_INFO: Record<Basis, { label: string; says: string }> = {
  verified: { label: 'Verified spec', says: 'Read from a manufacturer or engineering document that is linked here. Nobody measured it.' },
  reported: { label: 'Reported', says: 'Stated by a shop or another third party, not by the maker. Look for the maker\'s document before you rely on it.' },
  user: { label: 'Your requirement', says: 'You stated this.' },
  calculated: { label: 'Calculated', says: 'Computed by ALCHEMAX from other values in this project.' },
  assumption: { label: 'Assumption', says: 'A default or rule of thumb. Replace it when you know better.' },
  ai: { label: 'AI suggestion', says: 'Proposed by a language model. Not checked by anyone yet.' },
  unknown: { label: 'Unknown', says: 'Nobody has established this yet.' },
};
