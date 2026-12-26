// Turns an intent into a plan. Only this file decides which tools run, and it knows the project, the library and the conversation.
// When something is missing it asks one question. When something is not possible it says what is.
import { isController, ratingText, type CatalogPart } from './catalog.ts';
import { CannotChange, hostsFor, workOut, type ChangeWish } from './change.ts';
import type { Finding } from './checks.ts';
import { identify } from './owned.ts';
import { ambiguity, names, searchLibrary } from './identity.ts';
import { brief } from './explain.ts';
import { findPart } from './find.ts';
import { draftIdea, setUp } from './idea.ts';
import { NUMBER, readNumber, spelledOut, twoMeanings } from './numbers.ts';
import { AIMS, LEARN_IDS, type Intent, type PLACES } from './intent.ts';
import type { OwnedRow } from './owned.ts';
import type { PlanInput, PlanStep } from './plan.ts';
import type { Records } from './records.ts';
import { choose, PICKED, refer, referFinding, type Said } from './refer.ts';
import { checkParams, SIM_MODELS } from './sim.ts';
import { and, type Block, type Button, type Choice } from './talk.ts';
import { topic } from './learn.ts';
import { tidy, type World } from './wish.ts';

export interface PlanWorld extends World {
  projectId: string | null; /** Of the design as it is now. */ version: number; said: Said; findings: Finding[]; owned: OwnedRow[];
  revisions: { number: number; label: string }[]; /** The newest revision that differs from the design as it is now. */ before: number | null;
  undo: string | null; redo: string | null; /** A local model that may answer open questions. */ model: string | null; /** The newest draft of this conversation that is no project yet. */ draft: { id: string; idea: string; board: string | null; also: string[] | null } | null; /** The newest proposal that still waits. */ waiting: { id: string; title: string } | null;
}
/** Answers to earlier questions, by the place they belong to. A project part is kept as its reference, a library part as its id. */
export type Got = Record<string, string>;
export type Planned =
  | { kind: 'plan'; says: string; plan: PlanInput; refs: string[] }
  | { kind: 'ask'; says: string; ask: string; slot: string; options: Choice[]; got: Got }
  | { kind: 'answer'; says: string; blocks: Block[]; refs: string[]; /** Opened at once. It changes nothing. */ go?: Button['do'] };

class Ask extends Error { slot: string; options: Choice[]; constructor(ask: string, slot: string, options: Choice[]) { super(ask); this.slot = slot; this.options = options; } }
class Stop extends Error { blocks: Block[]; constructor(blocks: Block[]) { super(''); this.blocks = blocks; } }
const say = (text: string, ...buttons: Button[]): Block[] => [{ t: 'say', text }, ...(buttons.length ? [{ t: 'do' as const, buttons }] : [])];
const step = (id: string, tool: string, title: string, input: Record<string, unknown> = {}, x: Partial<PlanStep> = {}): PlanInput['steps'][number] => ({ id, tool, title, input, ...x });
const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const Q = (label: string, text = label): Button => ({ label, do: { act: 'say', text } });

export const EXAMPLES: { title: string; items: string[] }[] = [
  { title: 'Ask', items: ['Why does this display need its own supply?', 'Show the connections of the ESP32', 'What is still unknown?', 'Can I connect the BME280 to the Raspberry Pi 5?'] },
  { title: 'Change', items: ['Replace the Raspberry Pi 5 with my Raspberry Pi 3', 'Remove the NVMe storage', 'Add a rotary encoder', 'Make the enclosure smaller'] },
  { title: 'Start', items: ['I want a small desk device that shows the time and the weather. I have an ESP32.', 'What can I build with my parts?'] },
  { title: 'Look up', items: ['Research the BME688', 'Compare the BME280 and the SHT45', 'Which parts are missing?'] },
];
export const helpBlocks = (open: boolean): Block[] => [{ t: 'say', text: `Write what you want in your own words. ${open ? 'I look at the open project, work things out from its records and prepare changes.' : 'Describe an idea, ask about a part, or open a project to work on it.'} A change always waits for your decision.` }, ...EXAMPLES.filter((e) => open || e.title !== 'Change').map((e): Block => ({ t: 'do', buttons: e.items.map((x) => Q(x)) }))];

const VALUE = new RegExp(`(${NUMBER})\\s*([pnuµmkKM])?\\s*(ohms?|Ω|volts?|V|F|farads?|baud)(?![a-z])`, 'g');
/** A value in the request that can mean two things, such as "1,000 ohm". */
export const unclearValue = (text: string): string | undefined => [...spelledOut(text).matchAll(VALUE)].map((m) => m[1]!).find((x) => readNumber(x) === null);
const ALTERNATING = /\b(?:ac|vac|mains|alternating|wall socket|power outlet|hz|hertz|rms|vrms)\b|\dvac\b|\d\s*hz\b|~|\u223c/i;
/** What a question about a voltage says beside one voltage and one part. */
const more = (all: string, part: string): string | undefined => { const rest = all.replace(/(?<![\w.,])\d+(?:[.,]\d+)*\s*v(?:olts?|dc)?\b/i, ' ').split(part).join(' '); return (/\b(?:revers\w*|backwards?|polarity|swapped|wrong way|upside)\b/i.exec(part) ?? /[^\s,;?]*\d[^\s,;?]*(?:\s?[a-zµΩ]{1,5}\b)?|\b(?:revers\w*|backwards?|polarity|swapped|wrong way|upside|minus|negative|output|signal|gpio|pins?|data|half|double|twice|(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|twenty-four|thirty|forty|fifty|hundred|thousand)(?:[- ]\w+)?)\b/i.exec(rest))?.[0].trim(); };
/** Reads the numbers of a simulation request. What is not said keeps the value of the model and is named as assumed. */
export function readSimulation(text: string): { model: (typeof SIM_MODELS)[number]; params: Record<string, number>; engine: 'analytical' | 'simplified' | 'ngspice'; /** Something with a number in it that was not used. */ odd?: string } | null {
  const full = spelledOut(text); text = full.replace(/\b[A-Za-z]{1,5}\d\b/g, '#');
  const l = text.toLowerCase(); const id = /\bled\b/.test(l) ? 'led' : /\bdivider\b/.test(l) ? 'divider' : /\brc\b|\bcapacitor\b|\bcharging\b|\bfilter\b/.test(l) ? 'rc' : /\bbounc|\bdebounc/.test(l) ? 'debounce' : /\bsensor\b|\badc\b|\bsampl/.test(l) ? 'sensor' : /\bserial\b|\buart\b/.test(l) ? 'serial' : null; const model = SIM_MODELS.find((m) => m.id === id); if (!model) return null;
  const K: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6 }; const nums = [...text.matchAll(VALUE)].map((m) => ({ v: Number(((readNumber(m[1]!) ?? NaN) * (m[2] ? K[m[2]]! : 1)).toPrecision(9)), u: /^(?:ohm|Ω)/.test(m[3]!) ? 'Ω' : /^v/i.test(m[3]!) ? 'V' : /^f/i.test(m[3]!) ? 'F' : 'baud' }));
  const take: Record<string, [string, string][]> = { led: [['Ω', 'r'], ['V', 'vs']], divider: [['V', 'vin'], ['Ω', 'r1'], ['Ω', 'r2']], rc: [['V', 'v'], ['Ω', 'r'], ['F', 'c']], serial: [['baud', 'baud']] }; const params: Record<string, number> = {}; const nums0 = [...nums]; for (const [u, k] of take[model.id] ?? []) { const i = nums.findIndex((n) => n.u === u); if (i >= 0) params[k] = nums.splice(i, 1)[0]!.v; }
  // Values are taken in the order they are said. Words that give one of them another meaning end the attempt, except for the names of the two resistors of a divider.
  const says = nums0.length ? /\b(?:forward|drop|output|out|vout|threshold|series|parallel|minus|negative|load(?:ed)?|tolerance|two|three|four|five|six|both|each|double|twice|half|between|per|not|without|reversed?|current)\b|[-\u2212\u2013]\s+\d|[\u00bc-\u00be\u2150-\u215e]/i.exec(full)?.[0] : undefined; let named: string | undefined;
  const LABEL = /\b(?:R1|R2|upper|lower|top|bottom|first|second)\b/gi; const labels = model.id === 'divider' ? full.match(LABEL) ?? [] : []; if (labels.length) { delete params.r1; delete params.r2; const at = [...full.matchAll(new RegExp(`\\b(R1|R2|upper|lower|top|bottom|first|second)(?: resistor)?(?: R[12])?(?: of| is| =|:|,| with)? ?(${NUMBER})\\s*([kKM])?\\s*(?:ohms?|Ω)(?![a-z])`, 'gi'))]; for (const m of at) { const key = /^(?:R1|upper|top|first)$/i.test(m[1]!) ? 'r1' : 'r2'; const v = readNumber(m[2]!); if (v === null || key in params) named = m[0]; else params[key] = Number((v * (m[3] ? K[m[3]]! : 1)).toPrecision(9)); } if (at.length !== nums0.filter((n) => n.u === 'Ω').length || labels.length > at.length + (full.match(/(?:upper|lower|top|bottom)(?: resistor)? R[12]/gi) ?? []).length) named = labels[0]; }
  // A number that is not used would be missed by whoever reads the answer. Names such as R1 or GPIO5 are no values.
  const left = text.replace(VALUE, ' ').replace(/\b(?:ngspice|spice)[\s-]*\d+/gi, ' '); const odd = says ?? named ?? /[^\s,;]*\d[^\s,;]*(?:\s+(?:\d[^\s,;]*|[a-zA-Zµ%Ω°]{1,5}\b))?/.exec(left)?.[0] ?? (nums.length ? `${nums[0]!.v} ${nums[0]!.u}` : undefined);
  // A bare "3.3 V" on an RC circuit also moves the threshold, which is stated as a share of it.
  if (model.id === 'rc' && params.v) params.th = +(params.v * 0.7).toPrecision(4); return { model, params, ...(odd ? { odd } : {}), engine: /\bspice\b|\bngspice\b/.test(l) && model.engines.includes('ngspice') ? 'ngspice' : model.engines[0]! };
}

/** Puts words that answer an open question into the place that was asked about. */
export function fulfilled(i: Intent, slot: string, text: string): Intent | null {
  const t = text.trim().replace(/[.!?]+$/, '').slice(0, 160); if (!t) return null; const k = /^about(\d)$/.exec(slot)?.[1]; if (k !== undefined) { const about = [...i.about]; about[Math.min(Number(k), about.length)] = t; return { ...i, about: about.slice(0, 6) }; } return slot === 'to' ? { ...i, to: t } : slot === 'purpose' && i.text ? { ...i, text: `${i.text.replace(/[\s.]+$/, '')}. It should ${t.replace(/^(?:it (?:should|must|has to) |to )/i, '')}.` } : null;
}

export class Planner {
  protected w: PlanWorld; protected got: Got; private spec = (ref: string) => this.w.parts.find((p) => p.id === this.w.doc?.parts.find((x) => x.ref === ref)?.componentId);
  constructor(w: PlanWorld, got: Got = {}) { this.w = w; this.got = got; }
  protected name(ref: string) { const p = this.w.doc!.parts.find((x) => x.ref === ref)!; return `${ref}, ${brief(p.name)}`; }
  protected project(): { project: string } { if (!this.w.projectId || !this.w.doc) throw new Stop(say('This needs an open project. Open one, or describe what you want to build.', { label: 'Open the projects', do: { act: 'open', place: 'projects' } })); return { project: this.w.projectId }; }
  /** The parts of the design that a phrase stands for. */
  protected refs(slot: string, phrase: string): string[] {
    const has = this.got[slot]; if (has && this.w.doc?.parts.some((p) => p.ref === has && p.status !== 'rejected')) return [has]; this.project(); const f = refer(phrase, this.w, this.w.said);
    if (f.kind === 'parts') return f.refs; if (f.kind === 'which') throw new Ask(f.ask, slot, f.refs.map((r) => ({ id: r, name: this.name(r) }))); if (f.kind === 'none') { const near = this.w.doc!.parts.filter((p) => p.status !== 'rejected').slice(0, 40); if (/^Which part/.test(f.ask) && near.length && near.length <= 14) throw new Ask(f.ask, slot, near.map((p) => ({ id: p.ref, name: this.name(p.ref) }))); throw new Stop(say(f.ask, Q('Show all parts', 'Which parts are missing?'))); }
    throw new Stop(say('That is not a single part. Say which part you mean, or pick it on the table.'));
  }
  protected one(slot: string, phrase: string): string { const r = this.refs(slot, phrase); if (r.length === 1) return r[0]!; throw new Ask(`${r.length} parts are meant by "${phrase}". Which one?`, slot, r.map((x) => ({ id: x, name: this.name(x) }))); }
  /** The exact library part that a phrase stands for. */
  protected part(slot: string, phrase: string): CatalogPart {
    const nth = PICKED.exec(phrase.trim())?.[1]?.toLowerCase(); const shown = this.w.said.options.map((o) => this.w.parts.find((p) => p.id === o.id)).filter((p): p is CatalogPart => !!p);
    if (nth && !this.got[slot]) {
      if (!shown.length) throw new Stop(say('I have not shown a list of parts to choose from yet. Name the part.')); const list = and(shown.map((p) => brief(p.name))); if (/^cheap/.test(nth)) throw new Stop(say(`No price is on record for ${list}, so I cannot say which one costs less. Name the one you want.`));
      if (/^(?:small|larg|big)/.test(nth)) { const known = shown.filter((p) => p.dims && p.dims.basis !== 'unknown'); if (known.length < shown.length) throw new Stop(say(`Not every size is on record for ${list}. Name the one you want.`)); const by = [...known].sort((a, b) => a.dims!.l * a.dims!.w - b.dims!.l * b.dims!.w); return /^small/.test(nth) ? by[0]! : by.at(-1)!; }
      const id = choose(phrase, this.w.said.options); const p = shown.find((x) => x.id === id); if (p) return p; throw new Stop(say(`The last list had ${shown.length} parts: ${list}. Name the one you want.`));
    }
    const has = this.got[slot]; if (has?.startsWith('name:')) throw this.unknown(has.slice(5)); const known = has && this.w.parts.find((p) => p.id === has); if (known) return known;
    const f = findPart(phrase, this.w.parts, this.w.owned); if (f.kind === 'part') return f.part; if (f.kind === 'which') throw new Ask(f.how ? `${f.ask} ${f.how}` : f.ask, slot, f.options); throw this.unknown(f.name);
  }
  protected unknown(name: string): Stop { return new Stop(say(`Your library has no documents of ${name} yet, so nothing about it can be compared or planned. Look for its data sheet first. When you have approved what it says, ask again.`, { label: `Look for ${name}`, do: { act: 'say', text: `Research ${name}` }, main: true })); }
  /** A part of the design, or one from the library. */
  protected either(slot: string, phrase: string): { part: CatalogPart; ref: string | null } {
    const has = this.got[slot]; if (has && this.w.doc?.parts.some((p) => p.ref === has)) { const s = this.spec(has); if (s) return { part: s, ref: has }; }
    if (!has && this.w.doc) { const f = refer(phrase, this.w, this.w.said); if (f.kind === 'parts' && f.refs.length === 1) { const s = this.spec(f.refs[0]!); if (s) return { part: s, ref: f.refs[0]! }; throw new Stop(say(`${this.name(f.refs[0]!)} is not an exact part yet, so its documents are not known.`)); } if (f.kind === 'none' && !f.phrase) throw new Ask(f.ask, slot, []); /* A name that fits several parts of the open design means one of those, not one of the library. */ if (f.kind === 'which' && f.refs.every((r) => this.spec(r))) throw new Ask(f.ask, slot, f.refs.map((r) => ({ id: r, name: `${r}, ${brief(this.name(r).replace(/^\w+, /, ''))}` }))); }
    return { part: this.part(slot, phrase), ref: null };
  }
  protected plan(says: string, steps: PlanInput['steps'], refs: string[] = []): Planned { return { kind: 'plan', says, plan: { goal: says.slice(0, 200), steps }, refs }; }

  make(i: Intent): Planned {
    try { return this.of(i); }
    catch (e) { if (e instanceof Ask) return { kind: 'ask', says: 'One question first.', ask: e.message, slot: e.slot, options: e.options, got: this.got }; if (e instanceof Stop) return { kind: 'answer', says: '', blocks: e.blocks, refs: [] }; throw e; }
  }
  /** Fills in the answer to a question. Null means that the message is something else. */
  static answer(text: string, options: Choice[], slot: string, got: Got): Got | null { const id = choose(text, options); return id ? { ...got, [slot]: id } : null; }

  protected of(i: Intent): Planned {
    const w = this.w; const a = i.about[0]; const doc = w.doc;
    switch (i.kind) {
      case 'help': if (i.topic) return this.cannot(i.topic); return { kind: 'answer', says: '', blocks: helpBlocks(!!doc), refs: [] };
      case 'navigate': return this.navigate(i);
      case 'explain': return this.explain(i);
      case 'question': return this.question(i.text ?? '');
      case 'research': { const n = a ? (doc && /^(?:it|this|that|these|those)\b/i.test(a) ? this.either('about0', a).part.name : tidy(a)) : ''; if (n.length < 2) return { kind: 'answer', says: '', blocks: say('Which part should I look for? Give the name or the number printed on it.'), refs: [] }; return this.plan(`Look for ${n}`, [step('library', 'library_look', 'Look in your library', { query: n }), step('lists', 'research_search', 'Look in the product lists of makers and shops', { query: n }, { essential: false })]); }
      case 'compare': {
        let l = i.about.slice(0, 5); if (l.length === 1 && w.said.options.length > 1 && /^(?:them|these|those|both)$/i.test(l[0]!)) l = w.said.options.map((o) => o.id); if (l.length < 2) return { kind: 'answer', says: '', blocks: say('Name two parts to compare, for example "Compare the BME280 and the SHT45".'), refs: [] };
        const p = l.map((x, k) => this.either(`about${k}`, x)); const ids = [...new Set(p.map((x) => x.part.id))]; if (ids.length < 2) return { kind: 'answer', says: '', blocks: say(`Both names lead to the same part, ${p[0]!.part.name}.`), refs: [] };
        return this.plan(`Compare ${and(p.map((x) => brief(x.part.name)))}`, [step('compare', 'component_compare', 'Put their documented values side by side', { ids }), ...(ids.length === 2 ? [step('fit', 'fit_look', 'See whether they go together', { a: ids[0], b: ids[1] }, { essential: false, show: false })] : [])], p.flatMap((x) => (x.ref ? [x.ref] : [])));
      }
      case 'compatibility': {
        // "Can I use a 12 V supply?" does not say for what.
        if (!a && i.to && /^\d/.test(i.to) && doc) { if (!this.got.about0) throw new Ask(`What should be fed with ${i.to}?`, 'about0', doc.parts.filter((p) => p.status !== 'rejected' && this.spec(p.ref)?.ratings.supplyV).map((p) => ({ id: p.ref, name: this.name(p.ref) }))); return this.of({ ...i, about: [this.got.about0] }); }
        if (a && i.to && /^(?:the |an? )?(?:mains|(?:wall |power )?(?:socket|outlet)s?)\b/i.test(i.to)) return this.volts(a, '0', 'mains'); if (!a || !i.to) { this.project(); return this.plan('Check whether the parts of this design go together', [step('check', 'findings_look', 'Compare all parts with the rules', this.project())]); } const volts = /^(?:an? |the )?(\d+(?:[.,]\d+)*)\s*v(?:olts?)?\b/i.exec(i.to); if (volts || /\b5 ?v\b/i.test(i.to)) { /* For 5 V there is a lesson with the values of this design. A part that is not in the design is looked up instead. */ const all = i.text ?? i.to; const here = !!doc && ['parts', 'which'].includes(refer(a, w, w.said).kind); const plain = !!volts && readNumber(volts[1]!) === 5 && !ALTERNATING.test(all) && new Set([...all.matchAll(/(\d+(?:[.,]\d+)*)\s*v(?:olts?|dc)?\b/gi)].map((m) => m[1])).size === 1 && !more(all, a); const known = findPart(a, w.parts, w.owned).kind !== 'none'; if (volts && !(plain && (here || !known))) return this.volts(a, volts[1]!, all); return this.explain({ ...i, kind: 'explain', topic: 'five-volt' }); } const [x, y] = [this.either('about0', a), this.either('to', i.to)]; if (x.part.id === y.part.id) return { kind: 'answer', says: '', blocks: say(`Both names lead to the same part, ${x.part.name}.`), refs: [] }; return this.plan(`Check whether ${brief(x.part.name)} and ${brief(y.part.name)} go together`, [step('fit', 'fit_look', 'Compare their documents', { a: x.part.id, b: y.part.id })], [x.ref, y.ref].filter((r): r is string => !!r)); }
      case 'power': { const refs = a ? this.refs('about0', a) : []; return this.plan(refs.length ? `Look at the power of ${and(refs)}` : 'Look at the power budget', [step('power', 'power_look', 'Add up the currents on each rail', { ...this.project(), refs })], refs); }
      case 'connections': { const refs = a ? i.about.flatMap((x, k) => this.refs(`about${k}`, x)).slice(0, 6) : []; return this.plan(refs.length ? `Show the connections of ${and(refs)}` : 'Show the connections', [step('wires', 'connections_look', 'Read the wiring', { ...this.project(), refs })], refs); }
      case 'dimensions': { const f = a ? refer(a, w, w.said) : { kind: 'project' as const }; const refs = f.kind === 'enclosure' || f.kind === 'project' ? [] : this.refs('about0', a!); return this.plan(refs.length ? `Look at the size of ${and(refs)}` : f.kind === 'enclosure' ? 'Look at the enclosure' : 'Look at the sizes', [step('sizes', 'sizes_look', 'Read the sizes on record', { ...this.project(), refs, enclosure: f.kind === 'enclosure' })], refs); }
      case 'check': if (i.topic === 'safe') { const refs = this.mentioned(i.text ?? ''); return this.plan('Look at what the rules know', [step('rules', 'findings_look', 'Go through every electrical rule', { ...this.project(), refs, safe: true })], refs); } return this.plan('Check the design with every rule', [step('check', 'validation_run', 'Run every electrical rule', this.project()), step('list', 'findings_look', 'Sort what was found', this.project(), { needs: ['check'] })]);
      case 'diagnose': {
        const t = i.text ?? ''; const named = /^explain the finding "(.+)"$/i.exec(t.trim())?.[1]; if (named) { const f = w.findings.find((x) => x.title.replaceAll('"', '') === named); return f ? this.plan(`Explain "${f.title}"`, [step('finding', 'finding_explain', 'Read the rule and its inputs', { ...this.project(), id: f.id })], f.refs) : { kind: 'answer', says: '', blocks: say('That finding is gone. The design has changed since it was shown.', Q('Check the design')), refs: [] }; }
        if (i.topic === 'repair') { const p = this.project(); return this.plan('Look for repairs', [step('list', 'findings_look', 'Go through what the rules found', p), step('plan', 'rule_propose', 'Work out repairs that rules can decide', { ...p, topic: 'fixes' })]); }
        if (i.topic === 'failed') return this.plan('Look for what failed', [step('rules', 'findings_look', 'Go through the broken rules', { ...this.project(), severity: 'error' }), step('runs', 'failures_look', 'Read the runs that failed', this.project())]);
        if (i.topic === 'unknown') return this.plan('Look for what is not known', [step('rules', 'findings_look', 'Go through the rules that could not decide', { ...this.project(), severity: 'unknown' })]);
        const refs = this.mentioned(t); if (doc) { const f = referFinding(t, w.findings, w.said, refs); if (f.one && /\b(?:warning|error|finding|unknown|marked|flagged|red)\b/i.test(t)) return this.plan(`Explain "${f.one.title}"`, [step('finding', 'finding_explain', 'Read the rule and its inputs', { ...this.project(), id: f.one.id })], f.one.refs); }
        return this.plan('Look for the cause', [step('look', 'trouble_look', 'Go through the rules and the usual causes', { ...(w.projectId ? { project: w.projectId } : {}), text: t, refs })], refs);
      }
      case 'missing': if (i.topic === 'list') return this.records('parts', 'Read the parts list'); return this.plan('Compare the parts list with what you own', [step('missing', 'missing_parts_inspect', 'Compare the design with your parts', this.project())]);
      case 'readiness': return this.plan('See where the project stands', [step('next', 'project_next_steps', 'Go through the records of the project', this.project())]);
      case 'revisions': { const p = this.project(); if (i.revision === undefined || i.revision === 'previous') { if (w.before === null) return { kind: 'answer', says: '', blocks: say(w.revisions.length ? 'The design is the same as in every stored revision.' : 'No revision is stored yet. One is stored by itself before every accepted change.'), refs: [] }; return this.compareWith(p.project, w.before); } if (!w.revisions.some((r) => r.number === i.revision)) return { kind: 'answer', says: '', blocks: say(`There is no revision ${i.revision}. ${w.revisions.length ? `The newest is ${w.revisions[0]!.number}.` : 'None is stored yet.'}`), refs: [] }; return this.compareWith(p.project, i.revision); }
      case 'simulate': { const odd = unclearValue(i.text ?? ''); if (odd && twoMeanings(odd)) { const t = i.text!; const two = [...new Set([odd.replace(/[.,]/g, ''), odd.replace(',', '.').replace(/\.?0+$/, '')])]; return { kind: 'answer', says: '', blocks: say(`"${odd}" can be read in two ways, so nothing was worked out. Which number do you mean?`, ...two.map((x) => Q(x, t.replaceAll(odd, x)))), refs: [] }; } const s = readSimulation(i.text ?? ''); if (!s) return { kind: 'answer', says: '', blocks: [{ t: 'say', text: 'I can run small models of single circuits, not a whole design. Say which one and give its values.' }, { t: 'do', buttons: [Q('Simulate an LED with 330 ohm at 3.3 V'), Q('Simulate a voltage divider with 10 kohm and 20 kohm at 5 V'), Q('Simulate an RC circuit with 10 kohm and 100 nF'), { label: 'Open the experiments', do: { act: 'open', place: 'experiments' } }] }], refs: [] }; if (s.odd) return { kind: 'answer', says: '', blocks: say(`I do not know what "${s.odd}" stands for in the model "${s.model.name}", so nothing was worked out. Write each value as a plain number with its unit, such as 4700 ohm or 3.3 V. In words this model takes ${({ led: 'one resistor and one voltage', divider: 'one voltage and two resistors, the upper one first', rc: 'one resistor, one capacitor and one voltage', serial: 'the speed in baud' } as Record<string, string>)[s.model.id] ?? 'no values'}. All others can be set under Experiments.`, { label: 'Open the experiments', do: { act: 'open', place: 'experiments' } }), refs: [] }; try { checkParams(s.model, s.params); } catch (e) { return { kind: 'answer', says: '', blocks: say(`${e instanceof Error ? e.message : 'A value does not fit the model.'} Nothing was worked out.`, { label: 'Open the experiments', do: { act: 'open', place: 'experiments' } }), refs: [] }; } const open = s.model.params.filter((p) => !(p.key in s.params) && p.key !== 'seed').map((p) => p.label.toLowerCase()); return this.plan(`Simulate: ${s.model.name.toLowerCase()}`, [step('sim', 'simulation_run', `Run the model "${s.model.name}"${open.length ? `, with usual values for ${and(open.slice(0, 4))}` : ''}`, { model: s.model.id, engine: s.engine, params: s.params, ...(w.projectId ? { project: w.projectId } : {}) })]); }
      case 'assembly': if (i.topic === 'list') return this.records('steps', 'Read the assembly steps'); // falls through
      case 'firmware': case 'tests': { const n = { assembly: 'the assembly', firmware: 'the firmware', tests: 'the measurements' }[i.kind]; return this.plan(`Plan ${n}`, [...(i.kind === 'tests' ? [step('open', 'checks_look', 'Read the checks that are still open', this.project())] : []), step('plan', 'rule_propose', `Work out ${n} from the parts and the wiring`, { ...this.project(), topic: i.kind })]); }
      case 'replace': { const p = this.project(); /* "Something weaker" is no part. The library is compared instead. */ if (a && i.to && /^(?:something|anything|another|a different|some other|other)\b/i.test(i.to)) return this.of({ kind: 'replace', about: i.about }); if (!a && !w.said.swap) return this.instead(i); const ref = a ? this.one('about0', a) : this.refs('about0', w.said.swap!)[0]!; if (!i.to) return this.plan(`Look for something that could replace ${ref}`, [step('others', 'alternatives_look', `Compare ${ref} with the parts in your library`, { ...p, ref })], [ref]); const to = this.part('to', i.to); if (doc!.parts.find((x) => x.ref === ref)!.componentId === to.id) return { kind: 'answer', says: '', blocks: say(`${ref} already is ${to.name}.`), refs: [ref] }; return this.plan(`Replace ${this.name(ref)}, with ${brief(to.name)}`, [step('compare', 'replacement_inspect', 'Compare wires, voltages, currents, size and firmware', { ...p, ref, componentId: to.id }), step('propose', 'replacement_propose', 'Prepare the change for your decision', { ...p, ref, componentId: to.id }, { needs: ['compare'] })], [ref]); }
      case 'undo': { this.project(); const l = i.redo ? w.redo : w.undo; return { kind: 'answer', says: '', blocks: l ? say(`${i.redo ? 'This would be done again' : 'This would be undone'}: ${l}. Evidence, readings and finished bench work stay.`, { label: i.redo ? 'Do it again' : 'Undo it', do: { act: i.redo ? 'redo' : 'undo', version: w.version }, main: true }) : say(i.redo ? 'There is nothing to do again.' : 'There is nothing to undo.'), refs: [] }; }
      case 'restore': { this.project(); const n = i.revision === 'previous' || i.revision === undefined ? w.before : i.revision; const r = w.revisions.find((x) => x.number === n); return { kind: 'answer', says: '', blocks: r ? say(`Revision ${r.number}, "${r.label}", would become the design again. What is there now is stored as a revision first.`, { label: `Go back to revision ${r.number}`, do: { act: 'restore', revision: r.number }, main: true }, Q('Compare it first', `Compare with revision ${r.number}`)) : say(w.revisions.length ? `There is no such revision. The newest is ${w.revisions[0]!.number}.` : 'No revision is stored yet.'), refs: [] }; }
      case 'decide': { const p = w.waiting; if (!p) return { kind: 'answer', says: '', blocks: say('No change is waiting for a decision.'), refs: [] }; return { kind: 'answer', says: '', blocks: [{ t: 'say', text: 'A decision is only made with the buttons, so that nothing changes by a misread word.' }, { t: 'proposal', id: p.id, title: p.title }], refs: [] }; }
      default: return this.more(i);
    }
  }
  private records(what: Records, says: string): Planned { return this.plan(says, [step('read', 'records_look', says, { ...this.project(), what })]); }
  /** A voltage is compared with what is on record for the supply input of a part. No answer ever calls it safe, and a value that nobody read in a document is not called documented. */
  private volts(a: string, said: string, all: string): Planned {
    const out = (text: string, ...b: Button[]): Planned => ({ kind: 'answer', says: '', refs, blocks: say(text, ...b, Q('Why does 5 V not belong on every pin?')) }); let refs: string[] = [];
    if (ALTERNATING.test(all)) return out('Do not connect it. Alternating current and mains voltage can kill you and destroy the part. The voltages on record here are direct current, and nothing here is planned with mains. Use an approved supply that is made for this.');
    const named = [...new Set([...all.matchAll(/(?<![\w.,])(\d+(?:[.,]\d+)*)\s*v(?:olts?|dc)?\b/gi)].map((m) => m[1]!))]; const x = this.either('about0', a); refs = x.ref ? [x.ref] : []; const n = brief(x.part.name); if (named.length > 1) return out(`You named ${and(named.map((q) => `${q} V`))}. Ask about one voltage at a time, so that no answer is taken for the other.`, ...named.slice(0, 3).map((q) => Q(`${q} V`, `Can I connect ${n} to ${q} V?`)));
    const v = readNumber(said); const r = x.part.ratings.supplyV; const io = x.part.ratings.ioMaxV; if (v === null) return out(`"${said}" can be read in two ways. Write the voltage as a plain number, such as 12 V.`);
    if (!r || r.basis === 'unknown' || (r.max ?? r.typ ?? r.min) === undefined) return out(`No document that was read gives the supply range of ${n}, so I cannot tell whether it takes ${said} V. Do not connect it before you know.`, Q(`Research ${n}`));
    const read = r.basis === 'verified'; const top = r.max ?? r.typ; const low = r.min ?? r.typ; const has = `${ratingText('supplyV', r)}${r.max === undefined ? ', and no highest value is on record' : r.limit === 'absolute' ? ', where the highest value is the one at which damage starts' : ''}`; const by = read ? '' : ` This value ${({ ai: 'was suggested by a language model', assumption: 'is an assumption', user: 'was typed in by you', reported: 'comes from somebody other than the maker', calculated: 'was calculated' } as Record<string, string>)[r.basis] ?? 'has no document'}. Compare it with the datasheet first.`;
    const pins = io && io.basis !== 'unknown' ? ` Its signal pins have a limit of their own: ${ratingText('ioMaxV', io)}.` : ''; const where = `on record for the supply input of ${n}: ${has}.${by}`;
    if (top === undefined) return out(`Do not connect it before you know more. Only the lowest voltage is ${where} How much it takes at most is not known, so ${said} V may destroy it.${pins}`);
    if (v > top * (r.max === undefined ? 1.02 : 1) || (r.limit === 'absolute' && v >= top * 0.9)) return out(`Do not connect it. ${said} V is ${v > top ? 'more than' : 'too close to'} what is ${where} It can be destroyed at once.${pins}`); if (low !== undefined && v < low * (r.min === undefined ? 0.98 : 1)) return out(`${said} V is less than what is ${where} It may not start, or work only now and then.${pins}`);
    // Something else in the question could change the answer, so it is not answered in part.
    const also = more(all, a); if (also) return out(`I can compare one voltage with the supply input of one part. Your question also says "${also}", and I cannot judge that. Do not connect it on the strength of this answer. What is ${where}${pins}`);
    return out(`${said} V lies within what is ${where} That is about this one input, and I cannot tell you that it is safe.${pins} The right pin, the current of the source and the polarity have to be right as well.`);
  }
  /** "Use a Raspberry Pi 4 instead" names only the new part. The one of the same kind in the design has to go. */
  private instead(i: Intent): Planned {
    if (!i.to) throw new Stop(say('Which part should be replaced?')); if (this.got.about0) return this.of({ ...i, about: [this.got.about0] }); const to = this.part('to', i.to); const live = this.w.doc!.parts.filter((x) => x.status !== 'rejected'); const same = live.filter((x) => { const s = this.spec(x.ref); return !!s && (isController(to) ? isController(s) : s.family === to.family); }); this.got = { ...this.got, to: to.id }; const twin = live.find((x) => x.componentId === to.id);
    if (twin) throw new Stop(say(`${this.name(twin.ref)} is in the design already, as ${twin.ref}.`)); if (!same.length) throw new Stop(say(`Nothing of the same kind as ${brief(to.name)} is in this design.`, Q(`Add it`, `Add ${to.name}`))); if (same.length === 1) return this.of({ ...i, about: [same[0]!.ref] }); throw new Ask(`Which part should ${brief(to.name)} take the place of?`, 'about0', same.map((x) => ({ id: x.ref, name: this.name(x.ref) })));
  }
  /** An honest no, with the nearest thing that is really there. */
  private cannot(what: string): Planned {
    const go = (label: string, place: (typeof PLACES)[number]): Button => ({ label, do: { act: 'open', place } }); const has = !!this.w.doc; const A: Record<string, Block[]> = {
      order: say('I cannot order anything, and no prices or shops are compared here. The parts list shows the exact models with a link to their makers.', ...(has ? [Q('Show the parts list'), Q('Find the missing parts')] : [])),
      price: say('No price is on record for any part, so I cannot say what this costs. The parts list shows the exact models. Prices have to come from a shop on the day you buy.', ...(has ? [Q('Show the parts list')] : [])),
      hardware: say('I never switch, flash or work on real hardware from a sentence. You do that by hand. I can show what to check before.', ...(has ? [Q('What should I test before assembling this?'), go('Open the firmware', 'firmware')] : [])),
      remove: say('A project is only archived on its own page, by you. The conversation cannot do that.', go('Open the projects', 'projects')), rename: say('The name of a project is changed on its own page. The name of a part is changed when you pick it on the table.', go('Open the projects', 'projects')),
      copy: say('A backup of everything is made in the settings, and one project is exported on its own page. Conversations and what you told me stay out of an exported project.', go('Open the settings', 'settings'), go('Open the projects', 'projects')),
      save: say('Every accepted change stores the design before it as a revision by itself. You can also store one yourself in the history of the project.', go('Open the revisions', 'revisions')),
      unknown: say('Every value here says where it comes from. Verified: a document or a reading says so. Calculated: worked out from other values. Assumed: a plan that nobody has checked. Provisional: a wire that is only planned. Unknown: no document that was read gives it. An unknown value is never counted as zero, and nothing that depends on it is called fine.', ...(has ? [Q('What is still unknown?')] : [])),
      thanks: say(has ? 'Good. Say what comes next whenever you like.' : 'Good. Describe an idea whenever you like.', ...(has ? [Q('What should I do next?')] : [])),
      print: say('Files for printing are made in the workshop, after you have looked at the sizes. Nothing is sent to a machine.', go('Open fabrication', 'fabrication'), ...(has ? [Q('What are the dimensions of the enclosure?')] : [])),
    }; return { kind: 'answer', says: '', blocks: A[what] ?? helpBlocks(has), refs: [] };
  }
  /** Requests that later parts of this file add. */
  protected more(i: Intent): Planned {
    const w = this.w; const doc = w.doc; if (doc) switch (i.kind) {
      case 'add': { const items = i.about.slice(0, 4).map((x, k) => { const m = /^(one|two|three|four|five|six|seven|eight|[1-8])\s+(?:more\s+|other\s+)?(.+)$/i.exec(x); const n = m ? NUMBERS[m[1]!.toLowerCase()] ?? Number(m[1]) : 1; const what = m && n > 1 ? m[2]!.replace(/([^s])s$/i, '$1') : m ? m[2]! : x; return { componentId: this.part(`about${k}`, what).id, qty: n }; }); if (!items.length) throw new Stop(say('What should be added? Name a part, for example "Add a rotary encoder".')); return this.change(`Add ${and(items.map((x) => `${x.qty > 1 ? `${x.qty} × ` : ''}${brief(this.w.parts.find((p) => p.id === x.componentId)!.name)}`))}`, { do: 'add', items, ...this.host(items.map((x) => x.componentId)) }); }
      case 'remove': { const refs = i.about.flatMap((x, k) => this.refs(`about${k}`, x)); const core = refs.find((r) => { const s = this.spec(r); return !!s && isController(s); }); if (core && refs.length === 1 && doc.parts.filter((p) => p.status !== 'rejected' && isController(this.spec(p.ref))).length === 1) throw new Stop(say(`${this.name(core)} is the only board that runs programs here. Without it the rest has nothing to answer to. Replace it instead, and I work out what changes.`, Q('What else could take its place?', `Replace ${core}`))); return this.change(`Leave out ${and(refs)}`, { do: 'remove', refs: refs.slice(0, 6) }, refs); }
      case 'connect': { if (!i.to) throw new Stop(say('Which two parts should be connected?')); const [a, b] = [this.one('about0', i.about[0]!), this.one('to', i.to)]; return this.change(`Connect ${a} and ${b}`, { do: 'connect', a, b }, [a, b]); }
      case 'disconnect': { const a = this.one('about0', i.about[0]!); const b = i.to ? this.one('to', i.to) : undefined; return this.change(`Take the wires ${b ? `between ${a} and ${b}` : `of ${a}`} away`, { do: 'disconnect', a, ...(b ? { b } : {}) }, [a, ...(b ? [b] : [])]); }
      case 'requirement': return this.plan('Write down a requirement', [step('propose', 'change_propose', 'Prepare it in your own words', { ...this.project(), change: { do: 'requirement', text: i.text ?? '' } })]);
      case 'requirements': if (i.topic === 'list') return this.records('requirements', 'Read the requirements'); return this.change('Look for missing requirements', { do: 'requirements' });
      case 'modify': return this.towards(i);
    }
    switch (i.kind) {
      case 'evidence': if (i.topic === 'list') return this.records('evidence', 'Read the evidence'); return { kind: 'answer', says: '', blocks: doc ? say('A reading becomes evidence when it is stored with the instrument, the points it was taken at and what you expected. The form for that is one click away. I never enter a reading by myself.', { label: 'Enter a reading', do: { act: 'open', place: 'readings' }, main: true }, Q('What should I measure next?')) : say('A reading belongs to a project. Open one first.', { label: 'Open the projects', do: { act: 'open', place: 'projects' } }), refs: [] };
      case 'create': return this.create(i.text ?? '');
      case 'own': return this.own(i.about);
      case 'add': if (!this.w.doc && this.w.draft) return this.create(`${this.w.draft.idea.replace(/[\s.]+$/, '')}. It has ${and(i.about.map((x) => `a ${x}`))}.`, this.w.draft); break;
      case 'architecture': return this.ways(i.to);
      default: if (!this.w.doc && this.w.draft && ['remove', 'replace', 'modify', 'connect', 'disconnect', 'requirement'].includes(i.kind)) return { kind: 'answer', says: '', blocks: say('This is still a draft. Create the project first, then say what to change. Or describe the idea again, and I draft it anew.'), refs: [] };
    }
    if (!w.doc) this.project(); return { kind: 'answer', says: '', blocks: [{ t: 'say', text: `I understood "${i.kind}", but I cannot do that from here.` }], refs: [] };
  }
  /** First the comparison, then the proposal. Both work from the same request. */
  private change(says: string, change: ChangeWish, refs: string[] = []): Planned { const look = (id: string | undefined) => this.w.parts.find((p) => p.id === id); try { workOut(this.w.doc!, change, this.w.parts, look); } catch (e) { if (e instanceof CannotChange) throw new Stop(say(e.message)); throw e; } const input = { ...this.project(), change }; return this.plan(says, [step('compare', 'change_look', 'Compare the design with and without the change', input), step('propose', 'change_propose', 'Prepare the change for your decision', input, { needs: ['compare'] })], refs); }
  /** The board a new part is wired to. It is only asked for when two boards could do it equally well. */
  private host(ids: string[]): { host?: string } {
    const w = this.w; const has = this.got.host; if (has && w.doc!.parts.some((p) => p.ref === has)) return { host: has }; const spec = ids.map((id) => w.parts.find((p) => p.id === id)!).find((s) => hostsFor(w.doc!, s, (id) => w.parts.find((p) => p.id === id)).length); if (!spec) return {}; const l = hostsFor(w.doc!, spec, (id) => w.parts.find((p) => p.id === id)); if (l.length === 1) return { host: l[0]!.ref };
    throw new Ask(`Which board should ${brief(spec.name)} be wired to?`, 'host', l.map((x) => ({ id: x.ref, name: this.name(x.ref), note: x.why })));
  }
  private towards(i: Intent): Planned {
    const doc = this.w.doc!; const aim = i.aim!; const a = i.about[0]; const f = a && !this.got.about0 ? refer(a, this.w, this.w.said) : null; const whole = !a || f?.kind === 'project'; const p = this.project();
    if (aim === 'simpler') return this.plan('Look for what could be left out', [step('fewer', 'simpler_look', 'Go through the parts and the requirements', p)]);
    if (aim === 'less-power' && whole) return this.plan('Look for what takes the most current', [step('savings', 'savings_look', 'Sort the parts by their known current', p)]);
    if (this.got.about0 === 'enclosure' || f?.kind === 'enclosure' || (whole && aim === 'smaller' && doc.enclosure && !this.got.about0)) return aim === 'smaller' ? this.change('Make the enclosure smaller', { do: 'shrink' }) : { kind: 'answer', says: '', blocks: say(aim === 'larger' ? 'How large it should be is yours to say. Enter the inner size on the fabrication page, and the rules check it.' : 'The enclosure has no price on record. Printing time and material are shown by your slicer.', { label: 'Open the fabrication page', do: { act: 'open', place: 'fabrication' } }), refs: [] };
    if (whole && !this.got.about0) throw new Ask(`What should ${aim === 'cheaper' ? 'cost less' : `be ${AIMS[aim]}`}?`, 'about0', doc.parts.filter((x) => x.status !== 'rejected' && x.componentId).slice(0, 14).map((x) => ({ id: x.ref, name: this.name(x.ref) })));
    const ref = this.one('about0', a ?? ''); if (!this.spec(ref)) throw new Stop(say(`${this.name(ref)} is not an exact part yet, so it cannot be compared with others.`)); return this.plan(`Look for something ${aim === 'less-power' ? 'that needs less than' : `${aim} than`} ${ref}`, [step('others', 'towards_look', 'Compare it with parts of the same kind', { ...p, ref, aim })], [ref]);
  }
  /** An idea becomes a draft. Nothing is asked that the draft can leave open, except for the exact board, because everything else depends on it. */
  private create(text: string, known?: { board: string | null; also: string[] | null }): Planned {
    const w = this.w; const board = this.got.board ?? known?.board ?? undefined; const answer = { ...(board ? { board } : {}), ...(known?.also ? { also: known.also } : {}) }; const s = setUp(text, w.parts, w.owned, answer);
    if (s.which) throw new Ask(`There are several boards called ${s.which.title}. Which one do you have? ${s.which.how}`, 'board', [...s.which.options.map((o) => { const p = w.parts.find((x) => identify(o.name, [x]).kind === 'exact'); return { id: p?.id ?? `name:${o.name}`, name: o.name, note: `${o.tell}${p ? '' : ' Its documents are not in your library yet.'}` }; }), { id: 'open', name: 'I cannot tell yet', note: 'The draft leaves it open. Pins and power stay unknown until you know.' }]);
    const d = draftIdea(text, w.parts, w.owned, answer); if (!d.doc.parts.length && !/\. It should /.test(text)) throw new Ask('I do not see yet what it does. What should it show, sense, move or connect to?', 'purpose', []);
    const input = { text, ...answer }; const look = [...new Set(d.doc.parts.filter((p) => !p.componentId && !/not chosen$/.test(p.name) && !ambiguity(p.name)).map((p) => p.name))].slice(0, 2);
    return this.plan(`Draft "${d.doc.name}"`, [step('read', 'idea_read', 'Read what it should do and what you have', input), step('draft', 'idea_draft', 'Choose parts and plan the wiring by rules', input, { needs: ['read'] }), step('check', 'draft_check', 'Run the electrical rules on the draft', {}, { needs: ['draft'], essential: false }), ...look.map((n, k) => step(`docs${k}`, 'research_search', `Look for documents of ${n}`, { query: n }, { essential: false }))]);
  }
  /** Other ways to build what was drafted, or other main boards for a project. With a name, that way is drafted. */
  private ways(to: string | undefined): Planned {
    const w = this.w; if (!w.doc && !w.draft) return { kind: 'answer', says: '', blocks: say('Describe the idea first, for example "I want a small desk device that shows the time and the weather". Then I can compare ways to build it.'), refs: [] };
    if (!w.draft) { const ref = w.doc!.parts.find((p) => p.status !== 'rejected' && isController(w.parts.find((x) => x.id === p.componentId)))?.ref; if (!ref) return { kind: 'answer', says: '', blocks: say('This project has no main board yet, so there is nothing to compare it with. Add one, or describe the idea anew.'), refs: [] }; return to ? this.of({ kind: 'replace', about: [ref], to } as Intent) : this.plan(`Look for other boards that could carry the project instead of ${ref}`, [step('others', 'alternatives_look', `Compare ${ref} with the boards in your library`, { ...this.project(), ref })], [ref]); }
    const answer = { ...(w.draft.board ? { board: w.draft.board } : {}), ...(w.draft.also ? { also: w.draft.also } : {}) };
    if (to) { const whole = w.parts.find((p) => p.name.toLowerCase() === to.toLowerCase()); const [a, ...b] = whole ? [to] : to.split(/\s+(?:with|and|plus)\s+(?:an? |the |my )?/i); const x = this.part('to', a!); if (!isController(x)) return { kind: 'answer', says: '', blocks: say(`${x.name} cannot carry a design by itself. Name a main board.`), refs: [] }; return this.create(w.draft.idea, { board: x.id, also: b.slice(0, 3).map((n, k) => this.part(`also${k}`, n).id) }); }
    return this.plan('Compare ways to build it', [step('ways', 'ways_look', 'Draft each way in full and put them side by side', { text: w.draft.idea, ...answer })]);
  }
  private own(names: string[]): Planned {
    const w = this.w; const l = names.map((n) => { const f = findPart(n, w.parts, []); return f.kind === 'part' ? { name: f.part.name, componentId: f.part.id } : { name: n }; }); const news = l.filter((x) => !w.owned.some((o) => ('componentId' in x && x.componentId === o.doc.componentId) || o.doc.name.toLowerCase() === x.name.toLowerCase()));
    return { kind: 'answer', says: '', blocks: news.length ? say(`${and(news.map((x) => x.name))} ${news.length > 1 ? 'are' : 'is'} not on the list of your parts yet.${news.some((x) => !('componentId' in x)) ? ' Which exact model it is can be settled there later.' : ''}`, { label: 'Write it down', do: { act: 'own', items: news }, main: true }, Q('What can I build with my parts?')) : say(`${and(l.map((x) => x.name))} ${l.length > 1 ? 'are' : 'is'} on the list of your parts already.`, Q('What can I build with my parts?')), refs: [] };
  }
  private compareWith(project: string, n: number): Planned { return this.plan(`Compare the design with revision ${n}`, [step('compare', 'revision_compare', `Compare revision ${n} with now`, { project, from: n })]); }
  protected mentioned(t: string): string[] { if (!this.w.doc) return []; const m = /\b((?:this|that|the|my)\s+(?!warning|error|finding|project|design)[\w-]+(?:\s+(?:one|display|board|sensor|component|part|module|encoder|supply|cooler))?|[A-Z]{1,4}\d{1,3})\b/.exec(t); if (!m) return []; const f = refer(m[1]!, this.w, this.w.said); return f.kind === 'parts' ? f.refs : []; }

  private navigate(i: Intent): Planned {
    const p = i.place!; const lab = ['power', 'rules', 'pins', 'datasheet', 'build', 'readings', 'notes', 'proposals', 'activity', 'exploded', 'architecture', 'electrical', 'assembly', 'requirements', 'revisions', 'electronics', 'firmware', 'fabrication']; if (lab.includes(p)) this.project(); const ref = i.about[0] && this.w.doc ? this.refs('about0', i.about[0])[0] : undefined; const go: Button['do'] = { act: 'open', place: p, ...(ref ? { ref } : {}) };
    return { kind: 'answer', says: '', blocks: say(`Opened ${{ builds: 'what you can build with your parts', owned: 'your parts', build: 'the assembly steps', rules: 'the rules', studio: 'the Invention Studio' }[p as string] ?? p}.`, { label: 'Open it again', do: go }), refs: ref ? [ref] : [], go };
  }
  private explain(i: Intent): Planned {
    const w = this.w; const a = i.about[0]; const project = w.projectId && w.doc ? { project: w.projectId } : {};
    if (a === 'the last proposal') { const id = w.said.proposal; if (!id) return { kind: 'answer', says: '', blocks: say('No proposal was made in this conversation.'), refs: [] }; return this.plan('Explain the last proposal', [step('why', 'proposal_explain', 'Read the proposal and its reasons', { ...this.project(), id })]); }
    if (a === 'the last simulation') return this.plan('Explain the last simulation', [step('sim', 'evidence_look', 'Read the stored result', { ...this.project(), kind: 'simulation' })]);
    if (i.topic && LEARN_IDS.has(i.topic) && topic(i.topic)) { let refs: string[] = []; if (a && w.doc) { const f = refer(a, w, w.said); if (f.kind === 'which') throw new Ask(f.ask, 'about0', f.refs.map((r) => ({ id: r, name: this.name(r) }))); refs = this.got.about0 ? [this.got.about0] : f.kind === 'parts' ? f.refs : []; } else if (/\b(?:this|here|it)\b/i.test(i.text ?? '') && w.said.selected) refs = [w.said.selected]; return this.plan(`Explain "${topic(i.topic)!.title}"`, [step('topic', 'topic_explain', w.doc ? 'Read the lesson and the matching values of this project' : 'Read the lesson', { ...project, topic: i.topic, refs, long: !!i.long })], refs); }
    if (a && w.doc) {
      const f = this.got.about0 ? { kind: 'parts' as const, refs: [this.got.about0] } : refer(a, w, w.said);
      if (f.kind === 'parts') return f.refs.length === 1 ? this.plan(`Explain ${this.name(f.refs[0]!)}`, [step('part', 'part_explain', 'Read its record, its wires and its findings', { ...this.project(), ref: f.refs[0] })], f.refs) : this.plan(`Show ${and(f.refs)}`, [step('wires', 'connections_look', 'Read their wiring', { ...this.project(), refs: f.refs.slice(0, 6) })], f.refs);
      if (f.kind === 'which') throw new Ask(f.ask, 'about0', f.refs.map((r) => ({ id: r, name: this.name(r) }))); if (f.kind === 'enclosure') return this.plan('Look at the enclosure', [step('sizes', 'sizes_look', 'Read the sizes on record', { ...this.project(), refs: [], enclosure: true })]); if (f.kind === 'project') return this.plan('See where the project stands', [step('next', 'project_next_steps', 'Go through the records of the project', this.project())]);
      if (/^Which part/.test(f.ask)) this.refs('about0', a);
    }
    if (a) { const said = tidy(a).toLowerCase(); const t = said.length > 2 && [...LEARN_IDS].map((x) => topic(x)!).find((x) => x.title.toLowerCase() === said || x.title.toLowerCase().includes(said) && said.length > 5); if (t) return this.explain({ ...i, topic: t.id, about: [] }); const p = this.got.about0 ? this.w.parts.find((x) => x.id === this.got.about0) : undefined; const f = p ? { kind: 'part' as const, part: p } : a.split(/\s+/).length <= 6 ? findPart(a, w.parts, w.owned) : { kind: 'none' as const, name: a }; const sure = (x: CatalogPart) => names(x.name, a) || searchLibrary(a, [x], () => '')[0]?.exact; if (f.kind === 'part' && (p || sure(f.part))) return this.plan(`Explain ${f.part.name}`, [step('part', 'component_explain', 'Read its record in the library', { id: f.part.id })]); }
    return this.question(i.text ?? a ?? '');
  }
  private question(text: string): Planned {
    const w = this.w; if (text.trim().length < 3) return { kind: 'answer', says: '', blocks: helpBlocks(!!w.doc), refs: [] };
    if (w.model) return this.plan('Answer an open question', [step('model', 'question_answer', `Ask ${w.model} on this computer`, { ...(w.projectId && w.doc ? { project: w.projectId } : {}), question: text.slice(0, 1500) })]);
    return { kind: 'answer', says: '', blocks: [{ t: 'say', text: 'I could not match this with anything I can work out by rules, and no local model is switched on to answer open questions. Try it with the name of a part, or with one of these.' }, { t: 'do', buttons: [...(w.doc ? [Q('What is still unknown?'), Q('Explain the power budget'), Q('Check the design')] : [Q('What can I build with my parts?')]), Q('What can I ask?'), { label: 'Set up a local model', do: { act: 'open', place: 'intelligence' } }] }], refs: [] };
  }
}
