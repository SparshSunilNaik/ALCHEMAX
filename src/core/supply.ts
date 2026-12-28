// How high the voltage at a supply pin can get, and who says so. One answer for every rule that compares a voltage with what a part stands.
// It walks back from the pin over the wires and through everything that conducts, to every source that can reach it. Each kind of thing on the way does one documented thing to a voltage, and where nothing is on record, the answer is that nobody knows: a label is no proof, a resistor is no limiter, and a switch is closed.
import { batteryWord, cell, mainsRecord, regulatedName } from './battery.ts';
import type { Basis, CatalogPart, Pin } from './catalog.ts';
import type { ProjectDoc, ProjectPart, Rail } from './project.ts';
import { between, passes } from './reach.ts';
import { buildNets, pinsOf, type Lookup, type Net, type NetPin } from './wiring.ts';

/** How far the highest voltage of a source is known. `documented`: a number from a record or from the owner. `accepted`: no number for the top, but the thing is regulated equipment by its whole name, or a converter on a board. `nominal`: only a label or a usual value. `unknown`: nothing that could be compared. */
export type Standing = 'documented' | 'accepted' | 'nominal' | 'unknown';
export interface Feed {
  /** The source as a person would point at it. */ what: string; ref?: string;
  /** The voltage it is called by. */ nominal?: number; /** The highest voltage on record. With `settable` it is what the source can be set to. */ top?: number;
  standing: Standing; battery: boolean; /** A source with a range of outputs, such as 5 to 20 V. */ settable?: boolean;
  /** Parts that the voltage passes on its way to the pin. */ via: string[]; /** What is missing, in a sentence for the owner. Empty when the top is documented. */ missing: string;
  /** Two records that cannot both be true. */ contradiction?: string;
  /** A highest voltage that somebody reported without a document, or that came with a file from elsewhere. It can show that a part gets too much. It can never show that a part is safe. */ claimed?: number;
  /** A plug or socket on the wire. It may bring a voltage in or only take one out, and the design does not say which. So it is asked about where the part has little room above what the wire is called by, and not otherwise. */ plug?: boolean;
  /** A pin of a board with about the voltage of what feeds the board: the highest voltage that it gives if it only hands that on. The record does not say whether it does. */ handed?: number;
}
export interface PinCeiling { ref: string; pin: string; /** Wires, or the supply that the part was assigned to. */ by: 'wire' | 'supply'; net?: Net; feeds: Feed[] }
export interface Verdict { ref: string; pin: string; severity: 'error' | 'unknown'; title: string; explain: string; calc?: string; action: string; refs: string[]; connections: string[]; feed: Feed; limit: number }

/** Room that a part needs above the voltage a supply is called by, when nobody has established how high that supply gets. A lithium cell is 4.2 V when full and is called 3.7 V, which is 14 % more. Other cells and sources go higher. */
export const ROOM = 1.2; /** What a part with only a usual voltage on record is taken to stand: the tolerance that the rules already accept for "the same voltage". */ export const USUAL = 1.05;
/* Only a document or the owner makes a highest voltage firm. What a shop reported, or what a file from elsewhere says, is heard and not relied on. */ const firm = (b: Basis | undefined) => b === 'verified' || b === 'user'; const said = (b: Basis | undefined) => firm(b) || b === 'reported'; const near = (a: number, b: number, by = 0.2) => Math.abs(a - b) <= Math.abs(b) * by; const v2 = (v: number) => `${Math.round(v * 100) / 100} V`;
/** A pin that carries a battery by its name, whatever feeds the board. */ const BAT_PIN = /^(?:v?bat+|vbatt?|batt?(?:ery)?|lipo|li-?ion|cell)\b|[_ -](?:bat+|lipo)$/i;
/** USB equipment gives 5 V. Under such a name another voltage is something else. */ const USB_NAME = /\busb\b|\bv ?(?:bus|usb)\b|\btype[- ]?c\b|\bpower ?banks?\b|\bphone chargers?\b|\bpoe\b/i; const nameFits = (name: string, volts: number) => regulatedName(name) && (!USB_NAME.test(name) || (volts >= 4.4 && volts <= 5.3));

export class Supply {
  private doc: ProjectDoc; private lookup: Lookup; readonly nets: Net[]; private byPart = new Map<string, Net[]>(); private parts: Map<string, ProjectPart>;
  constructor(doc: ProjectDoc, lookup: Lookup, nets?: Net[]) {
    this.doc = doc; this.lookup = lookup; this.nets = nets ?? buildNets(doc, lookup); this.parts = new Map(doc.parts.filter((p) => p.status !== 'rejected').map((p) => [p.ref, p]));
    for (const n of this.nets) for (const p of n.pins) { const l = this.byPart.get(p.ref) ?? []; if (!l.includes(n)) l.push(n); this.byPart.set(p.ref, l); }
  }
  private rail(id: string | undefined): Rail | undefined { return id ? this.doc.rails.find((r) => r.id === id) : undefined; }
  /** Every output is worked out once. A circle of boards that feed each other ends at the board that is being asked about, with its label and nothing more. */ private memo = new Map<string, Feed>();
  private output(q: Pick<NetPin, 'ref' | 'pin' | 'part' | 'spec' | 'info'>, seen: Set<string>): Feed {
    const k = `${q.ref}\n${q.pin}`; const had = this.memo.get(k); if (had) return had; const cuts = this.cuts; let f = this.output0(q, seen); const b = q.spec?.ratings.outputV?.basis;
    /* A highest voltage that is only reported can convict and cannot acquit. */ if (b === 'reported' && f.ref === q.ref && (f.standing === 'documented' || f.standing === 'accepted')) { const { top, ...rest } = f; f = { ...rest, standing: 'nominal', ...(top !== undefined ? { claimed: top } : {}), missing: `What ${q.part.name} gives out at most is only reported, and no document is named for it.` }; }
    /* Only an answer that no circle cut short is kept. Otherwise the answer would depend on where the asking began. */ if (this.cuts === cuts) this.memo.set(k, f); return f;
  }

  /** What one output pin of a part can give at most. `seen` holds the parts whose own supply is being asked for, so that a circle ends. */
  private output0(q: Pick<NetPin, 'ref' | 'pin' | 'part' | 'spec' | 'info'>, seen: Set<string>): Feed {
    const sp = q.spec; const out = sp?.ratings.outputV; const label = q.info?.volts; const what = `${q.ref} ${q.pin}`.trim(); const many = (q.part.qty ?? 1) > 1;
    const bat = sp ? cell(q.part.name, sp) === 'yes' || batteryWord(q.part.name, sp.name) : batteryWord(q.part.name); const base = { what, ref: q.ref, battery: bat, via: [] as string[] }; const nominal = label ?? out?.typ ?? (out && out.min !== undefined && out.max !== undefined ? undefined : out?.max);
    if (out && said(out.basis)) {
      const range = out.min !== undefined && out.max !== undefined && out.max > out.min * 1.15; /* A battery stays one unless its numbers say that somebody can set it: no cell is 1.6 times its usual voltage when full. A power bank for 5 to 20 V is a source that can be set. */ const set = out.max !== undefined && out.max > (out.typ ?? out.min ?? out.max) * 1.6;
      if (many) return { ...base, nominal, ...(out.max !== undefined ? { top: out.max } : {}), standing: 'unknown', missing: `${q.part.qty} of ${q.part.name} stand behind it, and the design does not say whether they are in a row, which adds their voltages.` };
      if (bat && !set) return out.max !== undefined ? { ...base, nominal: nominal ?? out.max, top: out.max, standing: 'documented', missing: '' } : { ...base, nominal, standing: 'unknown', missing: `The record of ${q.part.name} gives no full voltage, only the one it is called by. A battery is fuller than that.` };
      if (range || set) return { ...base, battery: false, nominal: label ?? out.typ ?? out.min, top: out.max!, standing: 'nominal', settable: true, missing: `${q.part.name} can give ${out.min} to ${out.max} V. What it is set to is no record of the design.` };
      if (out.max !== undefined) return { ...base, nominal: nominal ?? out.max, top: out.max, standing: 'documented', missing: '' };
      /* One usual voltage and no range: that is what a fixed regulator is. For anything else it is only what it is called by. */ if (out.typ !== undefined && sp!.family === 'regulator') return { ...base, nominal: out.typ, top: out.typ, standing: 'documented', missing: '' };
      /* Regulated equipment by the whole name of its record, or a mains supply by its record: a wall adapter, a USB supply. Its usual voltage is taken as what it holds. */ if (regulatedName(sp!.name) || (out.typ !== undefined && mainsRecord(sp!))) return { ...base, nominal, standing: 'accepted', missing: '' };
      return { ...base, nominal, standing: 'nominal', missing: `The record of ${q.part.name} gives a usual voltage and no highest one.` };
    }
    if (bat) return { ...base, nominal, standing: 'unknown', missing: `How high ${q.part.name} gets when it is full is not on record.` };
    if (label === undefined) return { ...base, ...(nominal !== undefined ? { nominal } : {}), standing: 'unknown', missing: `No voltage is on record for ${what}.` };
    if (sp && !out && regulatedName(sp.name)) return { ...base, nominal: label, standing: 'accepted', missing: '' };
    if (q.info?.regulated && sp && firm(sp.pinsBasis as Basis)) return { ...base, nominal: label, top: label, standing: 'documented', missing: '' };
    /* A voltage printed beside a pin of a board. Whether the board makes it or only hands on what it gets is no field of a record today. So it is asked what feeds the board. */
    if (seen.has(q.ref)) { this.cuts++; return { ...base, nominal: label, standing: 'nominal', missing: `${what} is labelled ${v2(label)}. A label says what is meant, and not how high it gets.` }; }
    const feeds = this.ofPart(q.part, new Set([...seen, q.ref])); const same = feeds.filter((f) => f.nominal !== undefined && near(f.nominal, label));
    if (same.length) { /* The record does not say whether the board holds this voltage or only hands on what it gets. Both are possible, so the higher of the two counts, and it is an error for nobody: where what it may hand on is too much, that is asked. */ const w = worst(same); const tops = same.flatMap((f) => (f.top !== undefined ? [f.top] : f.claimed !== undefined ? [f.claimed] : f.handed !== undefined ? [f.handed] : [])); const known = same.every((f) => f.standing === 'documented' || f.standing === 'accepted'); const handed = tops.length ? Math.max(label, ...tops) : undefined;
      return { what: `${what}, which may hand on ${w.what}`, ref: q.ref, battery: w.battery || bat, nominal: label, standing: known ? 'accepted' : w.standing === 'unknown' ? 'unknown' : 'nominal', via: [q.ref, ...w.via], ...(handed !== undefined ? { handed } : {}), ...(w.settable ? { settable: true, top: w.top } : {}), missing: `${what} has about the voltage of what feeds ${q.ref}. The record does not say whether the board holds ${v2(label)} there or only hands on what it gets${handed !== undefined && handed > label ? `, which is as high as ${v2(handed)}` : ''}. ${w.missing}`.trim() }; }
    /* Made on the board from another voltage: only when something with a voltage on record feeds the board, and never for a pin that carries a battery by its name. */ if (feeds.some((f) => f.nominal !== undefined) && !BAT_PIN.test(q.pin) && !bat) return { ...base, nominal: label, standing: 'accepted', missing: '' };
    if (feeds.length) return { ...base, battery: bat || BAT_PIN.test(q.pin), nominal: label, standing: BAT_PIN.test(q.pin) || bat ? 'unknown' : 'nominal', missing: BAT_PIN.test(q.pin) || bat ? `${what} carries a battery by its name, and a battery is fuller than the voltage it is called by.` : `${what} is labelled ${v2(label)}, and what feeds ${q.ref} has no voltage on record. A label says what is meant, and not how high it gets.` };
    return { ...base, nominal: label, standing: 'nominal', missing: `${what} is labelled ${v2(label)}, and nothing in the design says what feeds ${q.ref}. A label says what is meant, and not how high it gets.` };
  }
  /** A supply that parts are assigned to, with or without a part that makes it. */
  supply(r: Rail, seen = new Set<string>()): Feed {
    const src = r.partRef ? this.parts.get(r.partRef) : undefined; const base = { what: r.name, battery: batteryWord(r.name), via: [] as string[], nominal: Number(r.volts) };
    if (src) {
      const sp = this.lookup(src.componentId); const pins = pinsOf(src, this.lookup).pins.filter((p) => p.role === 'power-out'); const pin = pins.find((p) => p.volts !== undefined && near(p.volts, r.volts, 0.05)) ?? pins.find((p) => p.volts === undefined) ?? pins[0];
      if (pin || sp?.ratings.outputV) { const f = this.output({ ref: src.ref, pin: pin?.name ?? '', part: src, spec: sp, info: pin as Pin | undefined }, seen); const bat = f.battery || base.battery;
        /* A record that speaks of a lower voltage than the supply was entered with does not describe this supply. */ if (f.top !== undefined && f.top < Number(r.volts) * 0.95) return { ...f, what: `${r.name}, made by ${src.ref}`, nominal: Number(r.volts), battery: bat, standing: 'unknown', contradiction: `${r.name} is entered with ${v2(Number(r.volts))}, and the record of ${src.name} says that it gives at most ${v2(f.top)}. Both cannot be true.`, missing: `The record of ${src.name} does not describe this supply.` };
        if (bat && f.standing !== 'documented') return { ...f, what: `${r.name}, made by ${src.ref}`, nominal: Number(r.volts), battery: true, standing: 'unknown', missing: f.missing || `${r.name} is a battery by its name, and its full voltage is not on record.` };
        return { ...f, what: `${r.name}, made by ${src.ref}`, nominal: Number(r.volts), battery: bat }; }
      const bat = base.battery || batteryWord(src.name, sp?.name); if (bat) return { ...base, ref: src.ref, battery: true, standing: 'unknown', missing: `${src.name} is a battery by its name, and its full voltage is not on record.` };
      return regulatedName(sp ? sp.name : src.name) && nameFits(r.name, Number(r.volts)) ? { ...base, ref: src.ref, standing: 'accepted', missing: '' } : { ...base, ref: src.ref, standing: 'nominal', missing: `Nothing is on record about what ${src.name} gives out at most.` };
    }
    if (base.battery) return { ...base, standing: 'unknown', missing: `${r.name} is a battery by its name, and its full voltage is not on record.` };
    if (r.source === 'regulator') return { ...base, standing: 'nominal', missing: `${r.name} is said to come from a regulator, and no part is named that makes it.` };
    if (regulatedName(r.name) && !nameFits(r.name, Number(r.volts))) return { ...base, standing: 'nominal', missing: `${r.name} is called like USB equipment, which gives 5 V, and is entered with ${v2(Number(r.volts))}. So it is something else, and nothing says what.` };
    return regulatedName(r.name) ? { ...base, standing: 'accepted', missing: '' } : { ...base, standing: 'nominal', missing: `Nothing says what ${r.name} is: a regulated supply, a battery or something else. Name the part that makes it, or call it what it is, for example "USB 5 V" or "Bench supply".` };
  }
  /** Everything that feeds a part: what reaches its supply pins over wires, and otherwise the supply it was assigned to. */
  private fed = new Map<string, Feed[]>();
  /** How often a circle was cut. An answer that was worked out across a cut holds only for where the asking began, and is not kept. */ private cuts = 0; /** Work done, so that a tangle of circles ends with "nobody can say" and not with a wait. */ private steps = 0;
  private ofPart(p: ProjectPart, seen: Set<string>): Feed[] { const had = this.fed.get(p.ref); if (had) return had; const cuts = this.cuts; const l = this.ofPart0(p, seen); if (this.cuts === cuts) this.fed.set(p.ref, l); return l; }
  private ofPart0(p: ProjectPart, seen: Set<string>): Feed[] {
    const out: Feed[] = []; for (const n of this.byPart.get(p.ref) ?? []) if (n.kind !== 'ground') for (const q of n.pins) if (q.ref === p.ref && q.info?.role === 'power-in') out.push(...this.walk(n, p.ref, seen));
    if (out.length) return out; const r = this.rail(p.railId); return r && r.partRef !== p.ref ? [this.supply(r, seen)] : [];
  }
  /** Every source that reaches this net, over wires and through parts that conduct. Each net is looked at once, so the work grows with the number of wires and not faster. A way back ends at a source, at ground, at a capacitor or at a load. Where it ends at anything else and no source was found, that end is the answer: nobody knows what stands behind it. `ends` is switched off for a pin that gives a voltage out itself. */
  private walk(from: Net, forRef: string, seen: Set<string>, ends = true): Feed[] {
    if (++this.steps > 1500) return [{ what: 'the supply wiring', battery: false, standing: 'unknown', via: [], missing: 'The supply wiring of this design runs in so many circles that it was not followed to the end. So nobody can say how high this pin gets.' }];
    const out: Feed[] = []; const bare: Feed[] = []; const dead: Feed[] = []; const been = new Map<Net, { via: string[]; unknown: string[]; direct: boolean }>([[from, { via: [], unknown: [], direct: true }]]); const queue = [from];
    for (let i = 0; i < queue.length; i++) {
      const n = queue[i]!; const here = been.get(n)!;
      for (const q of n.pins) {
        if (q.ref === forRef || q.info?.role === 'ground') continue;
        /* Pins of one part that carry the same supply under one name, such as 5V.1 and 5V.2, are one piece of metal: what reaches one reaches the others. */ if (q.info && (q.info.role === 'power-in' || q.info.role === 'power-out') && /\.\d+$/.test(q.pin)) { const stem = q.pin.replace(/\.\d+$/, ''); for (const m of this.byPart.get(q.ref) ?? []) if (m !== n && m.kind !== 'ground' && !been.has(m) && m.pins.some((x) => x.ref === q.ref && x.pin !== q.pin && x.pin.replace(/\.\d+$/, '') === stem)) { been.set(m, { via: [...here.via, q.ref], unknown: here.unknown, direct: here.direct }); queue.push(m); } }
        const hand = (f: Feed): Feed => (here.unknown.length ? { ...f, via: [...here.via, ...f.via], standing: f.standing === 'documented' && f.top !== undefined ? 'nominal' : f.standing, missing: `${f.missing} What ${and(here.unknown)} ${here.unknown.length > 1 ? 'do' : 'does'} to a voltage is not on record.`.trim() } : { ...f, via: [...here.via, ...f.via] });
        if (q.info?.role === 'power-out') { out.push(hand(this.output(q, seen))); continue; }
        /* A battery is a source at whichever of its contacts the wire arrives, also when the record calls them plain contacts. */ if ((batteryWord(q.part.name, q.spec?.name) || (q.spec && cell(q.part.name, q.spec) === 'yes')) && q.info?.role !== 'power-in') { out.push(hand(this.output(q, seen))); continue; }
        if (q.spec?.family === 'connector' || (!q.spec && !q.info)) { /* A plug brings a voltage in from outside. The supply that names it says what, and otherwise nobody does. */ const r = this.doc.rails.find((x) => x.partRef === q.ref); if (r) out.push({ ...this.supply(r, seen), via: here.via }); else if (!q.spec && !q.info) { /* A part without any record on a supply wire. When nothing else feeds this pin, it is the source, and nothing is known about it. */ if (!this.doc.rails.some((x) => x.id === q.part.railId)) bare.push({ what: `${q.ref} ${q.pin}`, ref: q.ref, battery: batteryWord(q.part.name), standing: 'unknown', via: here.via, missing: `Nothing is on record about what ${q.part.name} gives out.` }); } else if (q.spec?.family === 'connector') out.push({ what: `${q.ref} ${q.pin}`, ref: q.ref, battery: batteryWord(q.part.name), standing: 'unknown', plug: !batteryWord(q.part.name), via: here.via, missing: `${q.part.name} brings a voltage in from outside, and the design does not say which.` }); continue; }
        /* A part without a record whose contacts the owner entered as plain ones conducts between them, as a switch or a jumper does. */ const plain = !q.spec && q.info?.role === 'passive'; const how = plain ? 'full' : passes(q);
        if (how === 'no' || how === 'outside') {
          /* Where the way ends. A load, an input and a capacitor end it for good. Anything else may have a source behind it that nobody recorded. */ const load = q.info?.role === 'power-in' || (q.info?.role === 'signal' && q.info.dir === 'in') || q.spec?.family === 'passive';
          /* A pin that a part drives gets no higher than the supply of that part. So the part is asked what feeds it. */ if (!load && q.spec && q.info?.role === 'signal' && (q.info.dir === 'out' || q.info.dir === 'io') && (seen.has(q.ref) ? (this.cuts++, false) : true)) { const own = this.ofPart(q.part, new Set([...seen, q.ref])); if (own.length) { for (const f of own) out.push(hand({ ...f, what: `${q.ref} ${q.pin}, which gets no higher than ${f.what}`, via: [q.ref, ...f.via] })); continue; } }
          /* A pin of the part that is asking, or of one on the way to it, is no unknown end: it is where the question came from. */ if (!load && (q.info || q.spec) && !seen.has(q.ref)) dead.push({ what: `${q.ref} ${q.pin}`, ref: q.ref, battery: false, standing: 'unknown', via: here.via, missing: `The way back from this pin ends at ${q.ref} ${q.pin}. What ${q.part.name} does to a voltage there, and what stands behind it, is not on record.` });
          continue;
        }
        for (const m of this.byPart.get(q.ref) ?? []) { if (m === n || m.kind === 'ground' || been.has(m)) continue; const l = m.pins.filter((x) => x.ref === q.ref).map((x) => (plain ? (x.info?.role === 'passive' ? 'full' : 'no') : between(q, x))); if (!l.some((x) => x !== 'no' && x !== 'outside')) continue; /* Nothing passive makes a voltage higher than it gets. Only of a part with a life of its own nobody can say that without a record. */ const full = plain || l.some((x) => x === 'full'); const sure = full || l.some((x) => x === 'part') || ['passive', 'led', 'button', 'encoder'].includes(q.spec?.family ?? ''); been.set(m, { via: [...here.via, q.ref], unknown: sure ? here.unknown : [...here.unknown, q.ref], direct: here.direct && full }); queue.push(m); }
      }
    }
    /* A source that was found does not answer for a way that ends at something nobody knows: both are said. */ return [...out, ...bare, ...(ends ? dead.slice(0, 3) : [])];
  }
  /** The ceiling at every pin that a source can reach and that has something to lose: every supply pin of every part, and every pin that gives a voltage out when another source stands on its wire. */
  ceilings(): PinCeiling[] {
    const out: PinCeiling[] = []; const wired = new Set<string>();
    for (const n of this.nets) { if (n.kind === 'ground') continue; for (const p of n.pins) { if (!this.parts.has(p.ref)) continue; if (p.info?.role === 'power-in') { const feeds = this.walk(n, p.ref, new Set([p.ref])); if (!feeds.length) continue; wired.add(p.ref); out.push({ ref: p.ref, pin: p.pin, by: 'wire', net: n, feeds }); }
      /* A pin that is recorded as an output, such as the 5V pin of a board, is fed like an input when another source stands on its wire. Then it is judged by its label and by what the board stands. */ else if (p.info?.role === 'power-out' && !p.spec?.ratings.outputV && !batteryWord(p.part.name, p.spec?.name) && n.pins.some((x) => x.ref !== p.ref && x.info?.role !== 'power-in' && x.info?.role !== 'ground')) { const feeds = this.walk(n, p.ref, new Set([p.ref]), false); if (feeds.length) out.push({ ref: p.ref, pin: p.pin, by: 'wire', net: n, feeds }); } } }
    for (const p of this.parts.values()) { if (wired.has(p.ref)) continue; const r = this.rail(p.railId); if (!r || r.partRef === p.ref) continue; const eats = pinsOf(p, this.lookup).pins.filter((x) => x.role === 'power-in'); const pin = eats.find((x) => x.volts !== undefined && near(x.volts, r.volts, 0.05)) ?? eats[0]; out.push({ ref: p.ref, pin: pin?.name ?? '', by: 'supply', feeds: [this.supply(r, new Set([p.ref]))] }); }
    return out;
  }
  /** What a part stands at this pin, from its records. Undefined when nothing is on record: then another rule says that the range is unknown. */
  limit(p: ProjectPart, pinName: string): { v: number; from: string } | undefined {
    const sp = this.lookup(p.componentId); const pin = pinsOf(p, this.lookup).pins.find((x) => x.name === pinName); if (pin?.maxV !== undefined) return { v: pin.maxV, from: `highest voltage of ${pinName}` };
    const label = pin?.volts; /* A pin that gives a voltage out stands its own label and the few percent that count as the same. The supply range of the part speaks of the pins that take a voltage in. */ if (pin?.role === 'power-out' && label !== undefined) return { v: label * USUAL, from: `voltage that ${pinName} gives out, with the 5 % that count as the same` };
    const r = sp?.ratings.supplyV; const usable = r && r.basis !== 'unknown' ? r : undefined;
    /* A part with several kinds of supply pins has its range for one of them. A pin whose label lies outside that range goes by its label. */ const fits = label === undefined || !usable || ((usable.max === undefined || label <= usable.max * USUAL) && (usable.min === undefined || label >= usable.min / USUAL) && (usable.max !== undefined || usable.min !== undefined || usable.typ === undefined || near(label, usable.typ, 0.06)));
    if (usable && fits) { if (usable.max !== undefined) return { v: usable.max, from: 'highest rated supply voltage' }; if (usable.typ !== undefined) return { v: usable.typ * USUAL, from: `usual supply voltage of ${usable.typ} V, with the 5 % that count as the same` }; }
    if (label !== undefined) return { v: label * USUAL, from: `voltage that ${pinName} is labelled with, with the 5 % that count as the same` };
    return undefined;
  }
  /** Where the ceiling is above what a part stands, or cannot be said and the part has too little room. Nothing for a pin that passes. */
  verdicts(): Verdict[] {
    const out: Verdict[] = [];
    for (const c of this.ceilings()) {
      const p = this.parts.get(c.ref)!; const lim = this.limit(p, c.pin); 
      if (!lim) { /* Nothing is on record about what the part stands. On a supply that is known, that is said, as it is for a part that was assigned to a supply. */ const sp = this.lookup(p.componentId); const eats = pinsOf(p, this.lookup).pins.find((x) => x.name === c.pin)?.role === 'power-in'; if (sp && eats && c.by === 'wire' && !['passive', 'connector', 'led', 'button'].includes(sp.family) && c.feeds.some((f) => f.nominal !== undefined)) out.push({ ref: c.ref, pin: c.pin, severity: 'unknown', title: `${c.ref} supply range is unknown`, explain: `Nothing is on record about the voltage that ${p.name} stands at ${c.pin}. It is wired to ${c.feeds[0]!.what}.`, action: 'Read the supply range in the datasheet and add it to the part.', refs: [c.ref], connections: c.net?.connections.map((x) => x.id) ?? [], feed: c.feeds[0]!, limit: 0 }); continue; } const conns = c.net?.connections.map((x) => x.id) ?? []; const at = c.pin ? `${c.ref} ${c.pin}` : c.ref;
      for (const f of c.feeds) {
        const refs = [...new Set([c.ref, ...(f.ref ? [f.ref] : []), ...f.via])]; const through = f.via.filter((x) => x !== f.ref); const way = through.length ? ` It gets there through ${and(through)}, which ${through.length > 1 ? 'pass' : 'passes'} the full voltage on: a switch is closed, and a resistor limits a current and not a voltage.` : ''; const stands = `${p.name} stands ${v2(lim.v)} there (${lim.from}).`;
        if (f.contradiction) { out.push({ ref: c.ref, pin: c.pin, severity: 'unknown', title: `${at}: two records about ${f.what} exclude each other`, explain: `${f.contradiction} So nobody can say how high it gets. ${stands}`, action: 'Correct the voltage of the supply, or name the part that really makes it.', refs, connections: conns, feed: f, limit: lim.v }); continue; }
        if (f.standing === 'documented' && f.top !== undefined) { /* The few percent by which a fixed supply may stand above its name are the tolerance that every rated part is made for. The rule about the path says so in a note. A battery is no such case. */ const tolerance = !f.battery && f.nominal !== undefined && f.nominal <= lim.v * 1.0001 && f.top <= f.nominal * USUAL * 1.0001; if (f.top > lim.v * 1.0001 && !tolerance) out.push({ ref: c.ref, pin: c.pin, severity: 'error', title: `${at} can get more voltage than it stands`, explain: `${f.what} gets as high as ${v2(f.top)}${f.battery ? ' when the battery is full' : ''}.${way} ${stands}`, calc: `${v2(f.top)} > ${v2(lim.v)}`, action: 'Put a regulator in between, or use a part that stands the highest voltage of this source.', refs, connections: conns, feed: f, limit: lim.v }); continue; }
        if (f.nominal !== undefined && f.nominal > lim.v * 1.0001) { out.push({ ref: c.ref, pin: c.pin, severity: 'error', title: `${at} can get more voltage than it stands`, explain: `${f.what} is ${v2(f.nominal)}.${way} ${stands}`, calc: `${v2(f.nominal)} > ${v2(lim.v)}`, action: 'Put a regulator in between, or use a part that stands this voltage.', refs, connections: conns, feed: f, limit: lim.v }); continue; }
        if (f.settable && f.top !== undefined && f.top > lim.v * 1.0001) { out.push({ ref: c.ref, pin: c.pin, severity: 'unknown', title: `${at} on a source that can give more than it stands`, explain: `${f.missing}${way} ${stands} Set to more than that, it destroys the part.`, calc: `up to ${v2(f.top)} > ${v2(lim.v)}`, action: 'Make sure, on the source itself, that it can never be set higher than the part stands. Then say so in a note.', refs, connections: conns, feed: f, limit: lim.v }); continue; }
        /* A top that is only reported, or that came with a file from elsewhere, is enough to say that a part gets too much. */ if (f.claimed !== undefined && f.claimed > lim.v * 1.0001) { out.push({ ref: c.ref, pin: c.pin, severity: 'error', title: `${at} can get more voltage than it stands`, explain: `${f.what} is reported to get as high as ${v2(f.claimed)}${f.battery ? ' when the battery is full' : ''}. No document is named for that, and it is still more than the part stands.${way} ${stands}`, calc: `${v2(f.claimed)} > ${v2(lim.v)}`, action: 'Put a regulator in between, or use a part that stands the highest voltage of this source.', refs, connections: conns, feed: f, limit: lim.v }); continue; }
        /* A pin of a board that may only hand on what the board gets, and what it gets is more than this part stands. Nobody recorded which of the two the pin does, so this is a question and no error. */ if (f.handed !== undefined && f.handed > lim.v * 1.0001) { out.push({ ref: c.ref, pin: c.pin, severity: 'unknown', title: `${at} on a board pin that may hand on more than it stands`, explain: `${f.missing}${way} ${stands}`, calc: `up to ${v2(f.handed)} > ${v2(lim.v)}`, action: 'Read in the documents of the board whether this pin is regulated. If it only hands on its supply, put a regulator in between.', refs, connections: conns, feed: f, limit: lim.v }); continue; }
        if (f.standing === 'accepted') continue;
        /* Every source is judged by what is on record about itself. One that has no voltage of its own is asked about, whatever else reaches the pin: another source cannot lend it a voltage. */ { const n = f.nominal ?? (f.plug ? Math.max(0, ...c.feeds.map((x) => x.nominal ?? 0)) || undefined : undefined); if (n !== undefined && lim.v >= n * ROOM * 0.9999) continue; }
        out.push({ ref: c.ref, pin: c.pin, severity: 'unknown', title: f.battery ? `${at} on a battery whose full voltage is not established` : `${at}: how high its supply can get is not on record`, explain: `${f.missing}${way} ${stands}${f.nominal !== undefined ? ` That is ${Math.max(0, Math.round((lim.v / f.nominal - 1) * 100))} % above the ${v2(f.nominal)} that the supply is called by.` : ''} Below 20 % of room this is asked. The 20 % are chosen for a lithium cell, which is 14 % fuller than its name. Other batteries and sources can go higher still.`, action: f.battery ? 'Read the full voltage of the battery in its data sheet and add it to the part. Four fresh NiMH cells have about 5.8 V, a lithium cell 4.2 V.' : 'Name the part that makes this supply and give its highest output voltage, or put a regulator with a documented output in between.', refs, connections: conns, feed: f, limit: lim.v });
      }
    }
    return out;
  }
}
const RANK: Record<Standing, number> = { unknown: 0, nominal: 1, accepted: 2, documented: 3 };
/** Of several things that may be handed on, the one that is known least well, and among equals the highest. */
const worst = (l: Feed[]): Feed => [...l].sort((a, b) => RANK[a.standing] - RANK[b.standing] || (b.top ?? b.nominal ?? 0) - (a.top ?? a.nominal ?? 0))[0]!;
const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** The verdicts of a design, for a caller that has no nets at hand. */
export const supplyVerdicts = (doc: ProjectDoc, lookup: Lookup, nets?: Net[]): Verdict[] => new Supply(doc, lookup, nets).verdicts();
export type { CatalogPart };
