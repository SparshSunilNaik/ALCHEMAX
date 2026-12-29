// The everyday words for parts. A record says "Active Cooler", and people say "the fan", "that noisy thing" or "the second button".
// The result is always a reference that exists in the open design. When a phrase fits several parts, all of them come back and nobody picks one here.
import { foreign } from './listed.ts';
import type { CatalogPart } from './catalog.ts';
import { words } from './identity.ts';
import type { ProjectPart } from './project.ts';
import { mentioned, spelled, type World } from './wish.ts';

type Test = (p: ProjectPart, s: CatalogPart | undefined, text: string) => boolean;
/** A part without an entry in the library is known by its name only. */
const LIKE: Record<string, RegExp> = { fan: /\b(?:fans?|coolers?|blowers?|heat-?sinks?)\b/i, power: /\b(?:suppl(?:y|ies)|psu|chargers?|adapt[eo]rs?|power bricks?)\b/i, display: /\b(?:displays?|screens?|oled|lcd|tft)\b/i, led: /\b(?:leds?|lights?|lamps?|indicators?)\b/i, button: /\b(?:buttons?|switch(?:es)?|keys?)\b/i, encoder: /\b(?:encoders?|knobs?)\b/i, motor: /\b(?:motors?|servos?)\b/i, sensor: /\b(?:sensors?|thermometers?|probes?)\b/i, regulator: /\b(?:regulators?|converters?|ldo|buck)\b/i, connector: /\b(?:connectors?|jacks?|sockets?|headers?)\b/i };
const fam = (...f: string[]): Test => (p, s) => (s ? f.includes(s.family) : f.some((x) => !!LIKE[x] && LIKE[x].test(/* The last word of a name is the thing. A "button cell" is no button, and a "fan grill" is no fan. */ p.name.replace(/\s*[,(;].*$|\s+(?:for|with|from|by|to)\s.*$/i, '').trim().split(/\s+/).slice(-1)[0]?.replace(/^(?:sink)s?$/i, 'heatsink') ?? ''))); const says = (re: RegExp): Test => (_p, _s, t) => re.test(t); const either = (...l: Test[]): Test => (p, s, t) => l.some((x) => x(p, s, t));
const BOARDS = ['esp32-board', 'arduino-board', 'rp2-board']; const COMPUTERS = ['raspberry-pi', 'computer']; const HAT = /\bhat\b|\bm\.2\b|\bnvme/i;
/** What a word can stand for. Kinds of parts, not names of one project. */
const NOUNS: [RegExp, Test][] = [
  [/^(?:screens?|displays?|monitors?|lcds?|touch-?screens?)$/, fam('display')], [/^oleds?$/, (p, s, t) => fam('display')(p, s, t) && /oled/i.test(t)], [/^(?:leds?|lights?|lamps?|bulbs?|indicators?|diodes?)$/, fam('led')],
  [/^(?:buttons?|keys?|switch(?:es)?|pushbuttons?)$/, fam('button')], [/^(?:knobs?|dials?|encoders?|wheels?|rotar(?:y|ies)|twist(?:y|er)|twisty-?thing)$/, fam('encoder')], [/^(?:fans?|coolers?|cooling|heat-?sinks?|ventilators?|blowers?)$/, fam('fan')],
  [/^(?:psus?|chargers?|adapters?|adaptors?|suppl(?:y|ies)|bricks?|plugs?|wall-?warts?)$/, fam('power')], [/^(?:computers?|brains?|processors?|cpus?|sbcs?|mainboards?|motherboards?|pcs?)$/, (p, s, t) => fam(...COMPUTERS)(p, s, t) && !HAT.test(t)], [/^(?:pis?|rpis?|raspberr(?:y|ies)|raspi)$/, (p, s, t) => fam(...COMPUTERS)(p, s, t) && !HAT.test(t)],
  [/^(?:esps?|esp-?32s?)$/, fam('esp32-board')], [/^arduinos?$/, fam('arduino-board')], [/^picos?$/, fam('rp2-board')], [/^(?:microcontrollers?|mcus?)$/, fam(...BOARDS)], [/^controllers?$/, fam(...BOARDS, ...COMPUTERS)], [/^(?:boards?)$/, fam(...BOARDS, ...COMPUTERS)],
  [/^(?:storage|ssds?|nvmes?|drives?|disks?|discs?|hats?)$/, says(/\bnvme|\bssd\b|\bstorage\b|\bm\.2\b|\bhat\b/i)], [/^keyboards?$/, says(/\bkeyboard\b/i)], [/^(?:mouse|mice)$/, says(/\bmouse\b/i)], [/^hubs?$/, says(/\bhub\b/i)], [/^(?:cameras?|webcams?)$/, says(/\bcamera\b/i)], [/^(?:speakers?|buzzers?)$/, says(/\bspeaker|\bbuzzer/i)], [/^(?:batter(?:y|ies)|cells?|accus?)$/, says(/\bbatter|\bcell\b|li-?po/i)],
  [/^resistors?$/, says(/\bresistor\b|Ω|\bohm/i)], [/^capacitors?$|^caps?$/, says(/\bcapacitor\b/i)], [/^(?:regulators?|converters?|step-?downs?|bucks?|ldos?)$/, fam('regulator')], [/^(?:motors?|servos?)$/, fam('motor')], [/^(?:sensors?|probes?|thermometers?|thermistors?)$/, fam('sensor')], [/^(?:connectors?|jacks?|sockets?|headers?)$/, fam('connector')], [/^(?:temperature|humidity|pressure|light|motion|gas|air)$/, () => false],
];
const SMALLER = /^(?:small|smaller|smallest|little|littler|tiny|mini|wee)$/; const BIGGER = /^(?:big|bigger|biggest|large|larger|largest|huge|giant)$/; const NTH: Record<string, number> = { first: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2, fourth: 3, '4th': 3 }; const MANY = /^(?:both|all|every|two|three|four|these|those|pair)$/;
const DROP = new Set('the a an this that these those my our your its his her of for on in at with one ones thing things thingy part parts piece bit stuff module unit device from me us it is main whole entire old new existing current other extra damn bloody silly stupid poor lovely noisy loud ugly nice cool fancy cheap expensive just whole actual said same very really bright dim red green blue white black'.split(' '));
/** Words that say something exact. A part that does not have them is not meant. */
const EXACT = /\d|^(?:temperature|humidity|pressure|motion|gas|air|hdmi|spi|i2c|usb|wifi|bluetooth|rgb|tft|e-?ink|waveshare|adafruit|pololu|noctua|numeric|numpad|wireless)$/;
const alive = (w: World) => (w.doc?.parts ?? []).filter((p) => p.status !== 'rejected'); const spec = (w: World, p: ProjectPart) => w.parts.find((x) => x.id === p.componentId);
const facts = (w: World, p: ProjectPart) => `${p.name.replace(/\s+for\s.*$/i, '')} ${p.role} ${w.labels?.find((l) => l.ref === p.ref)?.label ?? ''}`;
const byRef = (a: string, b: string) => a.replace(/\d+/, '').localeCompare(b.replace(/\d+/, '')) || Number(/\d+/.exec(a)?.[0]) - Number(/\d+/.exec(b)?.[0]);
export const isNoun = (t: string) => NOUNS.some(([re]) => re.test(t));
const plural = (t: string) => /s$/.test(t) && !/(?:ss|us|is)$/.test(t);

/** The parts that a short phrase means. "The small screen" is the smaller one of two when both sizes are on record. */
export function nounRefs(phrase: string, w: World, spoken: string[] = []): string[] {
  const live = alive(w); const t = phrase.toLowerCase().replace(/[’`]/g, "'").replace(/'s\b/g, '').match(/[a-z0-9][a-z0-9.+-]*/g)?.map((x) => x.replace(/[.-]+$/, '')) ?? []; if (!t.length || t.length > 8) return [];
  const heads = t.filter((x) => isNoun(x)); if (!heads.length) return []; let hits = live.filter((p) => { const s = spec(w, p); const f = facts(w, p); return heads.every((h) => NOUNS.some(([re, ok]) => re.test(h) && ok(p, s, f))); });
  // An "NVMe adapter" adapts storage. It is not the wall adapter.
  if (!hits.length && heads.length > 1 && /^adapt[eo]rs?$/.test(heads.at(-1)!)) { const l = heads.slice(0, -1); hits = live.filter((p) => l.every((h) => NOUNS.some(([re, ok]) => re.test(h) && ok(p, spec(w, p), facts(w, p))))); }
  // "Keyboard light" or "display board": the last word is the thing, the one before only describes it.
  if (!hits.length && heads.length > 1) { const h = heads.at(-1)!; hits = live.filter((p) => NOUNS.some(([re, ok]) => re.test(h) && ok(p, spec(w, p), facts(w, p)))); }
  const rest = t.filter((x) => !isNoun(x) && !DROP.has(x) && !SMALLER.test(x) && !BIGGER.test(x) && !(x in NTH) && !MANY.test(x)); for (const x of rest) { const l = hits.filter((p) => words(facts(w, p)).includes(x)); if (l.length) hits = l; else if (EXACT.test(x)) return []; } /* "The blue LED" is the one that is called so, when there is one. */ if (hits.length > 1) for (const x of t.filter((y) => /^(?:red|green|blue|white|black|yellow|orange|new|old|extra|main)$/.test(y))) { const l = hits.filter((p) => words(p.name).includes(x)); if (l.length) hits = l; }
  if (/\bmain\b/.test(phrase.toLowerCase()) && hits.length > 1) { const l = hits.filter((p) => /\bmain\b/i.test(p.role)); if (l.length) hits = l; } if (hits.length === 1 && t.some((x) => x === 'second' || x === '2nd') && t.includes('board')) { const l = live.filter((p) => fam(...BOARDS, ...COMPUTERS)(p, spec(w, p), '') && !HAT.test(facts(w, p))); if (l.length > 1) hits = l; }
  const refs = hits.map((p) => p.ref).sort(byRef); if (refs.length < 2) return refs;
  const nth = t.find((x) => x in NTH); if (nth !== undefined && refs[NTH[nth]!]) return [refs[NTH[nth]!]!]; if (t.includes('other') && refs.length === 2) { const known = spoken.find((r) => refs.includes(r)); if (known) return refs.filter((r) => r !== known); }
  const want = t.some((x) => SMALLER.test(x)) ? 1 : t.some((x) => BIGGER.test(x)) ? -1 : 0; if (want) { const size = hits.map((p) => { const d = spec(w, p)?.dims; return d && d.basis !== 'unknown' ? { r: p.ref, a: d.l * d.w } : null; }); if (size.every((x) => x)) { const s = (size as { r: string; a: number }[]).sort((a, b) => (a.a - b.a) * want); if (s[0]!.a !== s[1]!.a) return [s[0]!.r]; } }
  /* What is known only by its name steps back behind a part that the library knows as such a thing, unless both are meant. */ if (!t.some((x) => MANY.test(x)) && !plural(t.at(-1)!)) { const l = hits.filter((p) => spec(w, p)).map((p) => p.ref).sort(byRef); if (l.length) return l; }
  return refs;
}
/** Does the phrase mean all the parts it fits, or only one of them? */
export const meansAll = (phrase: string) => { const t = phrase.toLowerCase().match(/[a-z0-9-]+/g) ?? []; return t.some((x) => MANY.test(x)) || plural(t.at(-1) ?? ''); };

/** Do these words describe this part and nothing else? Every one has to be on its record, in its kind, or a value that it has. "The fan connector" is not the fan. */
export function describes(phrase: string, w: World, ref: string): boolean {
  const p = alive(w).find((x) => x.ref === ref); if (!p) return false; const s = spec(w, p); const f = facts(w, p); const own = new Set(words(`${p.ref} ${f} ${s ? `${s.name} ${s.manufacturer} ${s.family}` : ''}`)); const near = (a: number, b: number | undefined) => b !== undefined && Math.abs(a - b) <= Math.abs(b) * 0.001;
  const rest = phrase.toLowerCase().replace(/(\d+(?:[.,]\d+)?) ?(k|m)?(?:ohms?|\u03a9)\b/g, (t, n: string, k: string) => (near(Number(n.replace(',', '.')) * (k === 'k' ? 1e3 : k === 'm' ? 1e6 : 1), p.ohms ?? s?.ratings.resistanceOhm?.typ) ? ' ' : t)).replace(/(\d+(?:[.,]\d+)?) ?v(?:olts?)?\b/g, (t, n: string) => { const v = Number(n.replace(',', '.')); return [...(p.pins ?? []), ...(s?.pins ?? [])].some((x) => x.role === 'power-out' && near(v, x.volts)) || w.doc!.rails.some((r) => r.partRef === ref && near(v, Number(r.volts))) || new RegExp(`(?<![\\d.])${n.replace(/[.,]/, '[.,]')} ?v`, 'i').test(`${p.name} ${p.role} ${s?.name ?? ''}`) ? ' ' : t; });
  return (rest.match(/[a-z0-9][a-z0-9.+-]*/g) ?? []).every((x) => DROP.has(x) || SMALLER.test(x) || BIGGER.test(x) || own.has(x) || (x === 'push' && s?.family === 'button') || NOUNS.some(([re, ok]) => re.test(x) && (ok(p, s, f) || (/^(?:regulators?|converters?|step-?downs?|bucks?)$/.test(x) && s?.family === 'power' && w.doc!.rails.some((r) => r.partRef === ref && r.source === 'regulator')))));
}

const ARTICLE = /^(?:the|a|an|my|our|your|its|this|that|these|those)$/;
export interface Spot { phrase: string; at: number; end: number; kind: 'part' | 'enclosure' | 'project'; refs: string[]; all: boolean }
/** "A bigger screen" speaks of the screen and wants something else. "The bigger screen" is one of two. */
const WANTS = (l: string[]) => l.some((x) => /^(?:small|bigg|larg|tini|wid|narrow|slimm|thinn|tall|short|cheap|bett|nic|new|fast|strong|quiet)er$|^(?:different|another|other|more|less)$/.test(x)) && !l.some((x) => /^(?:the|that|this|my|our|its|those|these)$/.test(x));
const CASE = /^(?:enclosure|housing|case|casing|box|shell|chassis)$/; const WHOLE = /^(?:project|design|device|deck|cyberdeck|machine|build|setup|system|gadget|circuit|thing|everything|invention|prototype|rig)$/;
const BETWEEN = /^(?:from|to|off|on|onto|of|for|in|into|at|with|by|near|behind|under|via|through)$/;
/** Everything in a sentence that stands for something of the open design. */
export function spot(text: string, w: World, spoken: string[] = []): Spot[] {
  if (!w.doc) return []; const tok = [...text.matchAll(/[A-Za-z0-9][A-Za-z0-9.+"-]*/g)].slice(0, 90).map((m) => ({ t: m[0].replace(/[."-]+$/, ''), at: m.index, end: m.index + m[0].replace(/[."-]+$/, '').length })); const out: Spot[] = []; const low = tok.map((x) => x.t.toLowerCase());
  const codes = new Set(alive(w).map((p) => p.ref.toLowerCase())); const verb = (i: number) => { const a = low[i - 1] ?? ''; const b = low[i + 1] ?? ''; const x = low[i]!; /* "The warning light to IO16": described by its own name, with an article in front, it is the part. */ if (b === 'to') { let k = i - 1; while (k > 0 && !ARTICLE.test(low[k]!) && (isNoun(low[k]!) || alive(w).some((p) => words(facts(w, p)).includes(low[k]!)))) k--; if (k < i - 1 && k >= 0 && /^(?:the|this|that|my|a|an|our)$/.test(low[k]!)) return false; } if (/^(?:switch|plug|light|drive|display|fan|power|key)$/.test(x) && /^(?:it|the|to|into|in|on|off|this|that|my|up|me|them|a)$/.test(b) && !/^(?:the|this|that|my|a|an|our|second|first|other|little|small|big)$/.test(a)) return true; if (x === 'light' && /^(?:night|day|ambient|natural|sun|very|too|so)$/.test(a)) return true; if (x === 'drive' && /^(?:to|can|could|will|should)$/.test(a)) return true; if (/^(?:supply|power)$/.test(x) && b === 'rail') return true; return (x === 'fan' && b === 'of') || (x === 'cooling' && /^(?:is|be)$/.test(a)); };
  const other = foreign(text, w); for (let i = 0; i < tok.length; i++) {
    /* The whole name of another part of the library. */ if (other.some((o) => tok[i]!.at >= o.at && tok[i]!.at < o.end)) continue; let hit: Spot | null = null;
    for (let n = Math.min(6, tok.length - i); n > 0 && !hit; n--) {
      const j = i + n - 1; const head = low[j]!; const phrase = text.slice(tok[i]!.at, tok[j]!.end); if (/[,;:!?]/.test(phrase) || /\.\s/.test(phrase)) continue; /* "Display from ESP32" and "button on display" are two things. "Rotary Encoder with Switch" is the name of one. */ const split = low.slice(i + 1, j).some((x, k) => BETWEEN.test(x) && low.slice(i, i + 1 + k).some((y) => !DROP.has(y) && !SMALLER.test(y) && !BIGGER.test(y) && !(y in NTH) && !MANY.test(y))); const base = { phrase, at: tok[i]!.at, end: tok[j]!.end }; if (split) { const said = ` ${words(phrase).filter((x, k) => k || !ARTICLE.test(x)).join(' ')} `; const own = alive(w).filter((p) => [p.name, spec(w, p)?.name ?? ''].some((x) => ` ${words(x).join(' ')} `.includes(said))); if (own.length === 1) hit = { ...base, kind: 'part', refs: [own[0]!.ref], all: false }; continue; }
      if (n === 1 && codes.has(head)) hit = { ...base, kind: 'part', refs: [alive(w).find((p) => p.ref.toLowerCase() === head)!.ref], all: false };
      // The words before the thing have to describe it. "Remove the fan" is not the name of a part.
      // An article only stands at the front: "switch the light" is a verb and a part.
      else if (!low.slice(i + 1, j + 1).some((x) => ARTICLE.test(x)) && !WANTS(low.slice(i, j)) && low.slice(i, j).every((x) => DROP.has(x) || SMALLER.test(x) || BIGGER.test(x) || x in NTH || MANY.test(x) || isNoun(x) || alive(w).some((p) => words(facts(w, p)).includes(x))) && !/^(?:is|it|for|on|in|at|with|from|of|just|very|really|me|us)$/.test(low[i]!)) {
        if (CASE.test(head)) hit = { ...base, kind: 'enclosure', refs: [], all: false }; else if (WHOLE.test(head) && !(head === 'thing' && n > 1 && low.slice(i, j).some(isNoun))) { if (head !== 'thing' || /\b(?:whole|entire|the|this)\b/i.test(phrase)) hit = { ...base, kind: 'project', refs: [], all: false }; }
        else if ((isNoun(head) || (/^(?:thing|one|part|board|module|piece|unit)s?$/.test(head) && n > 1 && low.slice(i, j).some(isNoun))) && !verb(j)) { const r = nounRefs(phrase, w, spoken); /* "The fan and all buttons" are two names. "The rotary encoder and switch" is one part. */ const two = phrase.split(/\s(?:and|or|but|plus|not)\s|\s*\/\s*/i); if (r.length && !(two.length > 1 && (r.length > 1 || two.some((t) => { const q = nounRefs(t, w, spoken); return q.length === 1 && !r.includes(q[0]!); })))) hit = { ...base, kind: 'part', refs: r, all: meansAll(phrase) }; }
        else if (/\d/.test(head) && ((head.length > 2 && /[a-z]/.test(head)) || (/^\d$/.test(head) && /\b(?:pi|pico|uno)\s*\d$/i.test(phrase) && /* "Is the voltage at the Pi 5 V?" is about 5 V and not about a Pi 5. */ !/^\s*(?:k?v|volts?|vdc|m?a|m?amps?|milliamps?|m?w|watts?|mm|cm|ohms?|\u03a9|%|\u00b0c?|degrees|hours?|h)\b/i.test(text.slice(tok[j]!.end))))) { const r = mentioned(spelled(phrase), w); if (r.length) hit = { ...base, kind: 'part', refs: r, all: false }; }
      }
    }
    // "Raspberry Pi 3" is not the Raspberry Pi 5 of the design, and "Pi Zero" is none either.
    if (hit?.kind === 'part') { const k = tok.findIndex((y) => y.at >= hit!.end); const next = k > 0 && /^\s?$/.test(text.slice(hit.end, tok[k]!.at)) ? low[k]! : ''; if (next && /\b(?:pi|pico|uno|esp|esp32|arduino|rpi)$/i.test(hit.phrase) && (/^(?:zero|pico|compute|cm\d|nano|mega|[a-z]?\d+[a-z+]*|s\d|c\d|model)$/.test(next)) && !hit.refs.some((r) => words(facts(w, alive(w).find((p) => p.ref === r)!)).includes(next))) hit = null; }
    if (hit) { out.push(hit); while (i + 1 < tok.length && tok[i + 1]!.at < hit.end) i++; }
  }
  return out;
}
