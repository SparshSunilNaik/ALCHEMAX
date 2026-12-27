// Bounded models. "analytical" evaluates a formula, "simplified" steps a small model, "ngspice" hands a netlist to the real simulator.
import { si, UnitError, type Unit } from './units.ts';
import type { Level } from './project.ts';

export type SimEngine = 'analytical' | 'simplified' | 'ngspice';
export const ENGINE_LEVEL: Record<SimEngine, Level> = { analytical: 'analytical', simplified: 'simplified', ngspice: 'simulator' };
export interface Param { key: string; label: string; unit: Unit | '' | '°C' | 'bit' | 'baud'; def: number; min: number; max: number; int?: boolean; help?: string }
export interface Series { name: string; unit: string; points: [number, number][]; step?: boolean }
export interface SimResult { series: Series[]; xLabel: string; xUnit: string; /** Equal distances on this axis mean equal factors, as with frequencies. */ xLog?: boolean; table: { label: string; value: string }[]; explain: string; assumptions: string[] }
export interface SimModel {
  id: string; name: string; about: string; engines: SimEngine[]; params: Param[]; text?: { key: string; label: string; def: string };
  run: (p: Record<string, number>, text: string, engine: 'analytical' | 'simplified') => SimResult;
  netlist?: (p: Record<string, number>) => string;
  fromSpice?: (p: Record<string, number>, v: Record<string, number[]>) => SimResult;
}

const G = (n: number) => { if (!Number.isFinite(n)) throw new UnitError('netlist value is not finite'); return n.toExponential(9); };
/** Deterministic noise, so a recorded run can be reproduced from its inputs. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const THERMAL_V = 0.025852; // kT/q at 300 K

export const SIM_MODELS: SimModel[] = [
  {
    id: 'divider', name: 'Resistor divider', about: 'Two resistors that scale a voltage down, with an optional load.', engines: ['analytical', 'ngspice'],
    params: [
      { key: 'vin', label: 'Input voltage', unit: 'V', def: 5, min: 0, max: 60 },
      { key: 'r1', label: 'Top resistor R1', unit: 'Ω', def: 10000, min: 1, max: 1e8 },
      { key: 'r2', label: 'Bottom resistor R2', unit: 'Ω', def: 20000, min: 1, max: 1e8 },
      { key: 'rl', label: 'Load to ground', unit: 'Ω', def: 1e8, min: 1, max: 1e9, help: 'Leave very large for "nothing connected".' },
    ],
    run: ({ vin, r1, r2, rl }) => {
      const rb = 1 / (1 / r2! + 1 / rl!);
      const vo = (vin! * rb) / (r1! + rb);
      const i = vin! / (r1! + rb);
      const pts: [number, number][] = Array.from({ length: 61 }, (_, k) => { const x = (vin! * k) / 60; return [x, (x * rb) / (r1! + rb)]; });
      return {
        series: [{ name: 'Output', unit: 'V', points: pts }], xLabel: 'Input voltage', xUnit: 'V',
        table: [{ label: 'Output voltage', value: si(vo, 'V', 4) }, { label: 'Unloaded output', value: si((vin! * r2!) / (r1! + r2!), 'V', 4) }, { label: 'Current drawn', value: si(i, 'A') }, { label: 'Heat in R1', value: si(i * i * r1!, 'W') }, { label: 'Source resistance seen by the load', value: si(1 / (1 / r1! + 1 / r2!), 'Ω') }],
        explain: 'The output is the input times R2 / (R1 + R2). Any load sits in parallel with R2 and pulls the output down, so a divider makes a good signal scaler and a poor power supply.',
        assumptions: ['Resistors are exactly their marked value. Real 5 % parts move the output by a few percent.'],
      };
    },
    netlist: ({ vin, r1, r2, rl }) => `* ALCHEMAX resistor divider\nV1 in 0 DC ${G(vin!)}\nR1 in out ${G(r1!)}\nR2 out 0 ${G(r2!)}\nRL out 0 ${G(rl!)}\n.dc V1 0 ${G(vin!)} ${G(vin! / 60)}\n.end\n`,
    fromSpice: ({ vin }, v) => {
      const x = v['v(in)'] ?? v['v-sweep'] ?? []; const y = v['v(out)'] ?? [];
      return { series: [{ name: 'Output', unit: 'V', points: x.map((a, i) => [a, y[i]!]) }], xLabel: 'Input voltage', xUnit: 'V', table: [{ label: `Output at ${vin} V in`, value: si(y.at(-1) ?? NaN, 'V', 4) }, { label: 'Current drawn', value: si(Math.abs((v['i(v1)'] ?? []).at(-1) ?? NaN), 'A') }], explain: 'ngspice swept the input from zero and solved the circuit at each point.', assumptions: ['Ideal resistors and an ideal source.'] };
    },
  },
  {
    id: 'rc', name: 'RC timing', about: 'A capacitor charging through a resistor. The basis of delays, filters and debouncing.', engines: ['analytical', 'ngspice'],
    params: [
      { key: 'v', label: 'Step voltage', unit: 'V', def: 3.3, min: 0.01, max: 60 },
      { key: 'r', label: 'Resistor', unit: 'Ω', def: 10000, min: 1, max: 1e8 },
      { key: 'c', label: 'Capacitor', unit: 'F', def: 1e-7, min: 1e-12, max: 0.1 },
      { key: 'th', label: 'Threshold', unit: 'V', def: 2.31, min: 0, max: 60, help: 'Voltage at which an input reads high, often 70 % of the supply.' },
    ],
    run: ({ v, r, c, th }) => {
      const tau = r! * c!;
      const pts: [number, number][] = Array.from({ length: 121 }, (_, k) => { const t = (6 * tau * k) / 120; return [t, v! * (1 - Math.exp(-t / tau))]; });
      const t = th! < v! ? -tau * Math.log(1 - th! / v!) : NaN;
      return {
        series: [{ name: 'Capacitor', unit: 'V', points: pts }], xLabel: 'Time', xUnit: 's',
        table: [{ label: 'Time constant τ', value: si(tau, 's') }, { label: `Time to reach ${th} V`, value: Number.isFinite(t) ? si(t, 's', 4) : 'never reached' }, { label: 'Peak current', value: si(v! / r!, 'A') }, { label: 'Low-pass corner', value: si(1 / (2 * Math.PI * tau), 'Hz') }],
        explain: 'After one time constant the capacitor reaches 63 % of the step, after five it is above 99 %. τ is simply R × C.',
        assumptions: ['The source has no resistance and the capacitor does not leak.', 'Ceramic capacitors lose capacitance under DC bias, so real delays are often shorter.'],
      };
    },
    netlist: ({ v, r, c }) => { const tau = r! * c!; return `* ALCHEMAX RC step\nV1 in 0 PULSE(0 ${G(v!)} 0 ${G(tau / 1e5)} ${G(tau / 1e5)} ${G(tau * 100)} ${G(tau * 200)})\nR1 in out ${G(r!)}\nC1 out 0 ${G(c!)} IC=0\n.tran ${G(tau / 40)} ${G(tau * 6)} 0 ${G(tau / 40)} UIC\n.end\n`; },
    fromSpice: ({ v, r, c, th }, o) => {
      const t = o.time ?? []; const y = o['v(out)'] ?? [];
      let cross = NaN;
      for (let i = 1; i < t.length; i++) if (y[i - 1]! < th! && y[i]! >= th!) { cross = t[i - 1]! + ((th! - y[i - 1]!) / (y[i]! - y[i - 1]!)) * (t[i]! - t[i - 1]!); break; }
      const ideal = th! < v! ? -r! * c! * Math.log(1 - th! / v!) : NaN;
      return { series: [{ name: 'Capacitor', unit: 'V', points: t.map((a, i) => [a, y[i]!]) }], xLabel: 'Time', xUnit: 's', table: [{ label: `Time to reach ${th} V`, value: Number.isFinite(cross) ? si(cross, 's', 4) : 'not reached in 6 τ' }, { label: 'Formula says', value: Number.isFinite(ideal) ? si(ideal, 's', 4) : 'never reached' }, { label: 'Voltage after 6 τ', value: si(y.at(-1) ?? NaN, 'V', 4) }], explain: 'ngspice stepped the circuit through time. Compare its crossing time with the formula to see that both agree.', assumptions: ['Ideal resistor and capacitor.'] };
    },
  },
  {
    id: 'led', name: 'LED current', about: 'Choosing the resistor that keeps an LED, and the pin driving it, alive.', engines: ['analytical', 'ngspice'],
    params: [
      { key: 'vs', label: 'Supply or pin voltage', unit: 'V', def: 3.3, min: 0, max: 60 },
      { key: 'vf', label: 'LED forward voltage', unit: 'V', def: 1.85, min: 0.5, max: 5, help: 'From the LED datasheet, at its test current.' },
      { key: 'it', label: 'Datasheet test current', unit: 'A', def: 0.02, min: 0.0001, max: 1 },
      { key: 'r', label: 'Series resistor', unit: 'Ω', def: 330, min: 1, max: 1e6 },
      { key: 'lim', label: 'Pin or LED current limit', unit: 'A', def: 0.012, min: 0.0001, max: 5 },
    ],
    run: ({ vs, vf, r, lim }) => {
      const i = Math.max(0, (vs! - vf!) / r!);
      const pts: [number, number][] = [];
      for (let k = 0; k <= 60; k++) { const rr = r! * 10 ** (-0.7 + (1.7 * k) / 60); pts.push([rr, Math.max(0, (vs! - vf!) / rr)]); }
      return {
        series: [{ name: 'LED current', unit: 'A', points: pts }], xLabel: 'Series resistor', xUnit: 'Ω',
        table: [{ label: 'LED current', value: si(i, 'A') }, { label: 'Within the limit', value: i <= lim! ? 'yes' : `no, ${si(i - lim!, 'A')} over` }, { label: 'Smallest safe resistor', value: vs! > vf! ? si((vs! - vf!) / lim!, 'Ω') : 'LED stays off' }, { label: 'Heat in the resistor', value: si(i * i * r!, 'W') }],
        explain: 'The LED takes its forward voltage and the resistor takes the rest. Ohm\'s law on that remainder gives the current.',
        assumptions: ['Forward voltage is treated as constant. It is a little lower at small currents, so the real current is slightly higher.', 'A GPIO pin sags under load, which lowers the current.'],
      };
    },
    netlist: ({ vs, vf, it, r }) => {
      // One-point fit of the Shockley equation with n = 2.
      const is = it! / (Math.exp(vf! / (2 * THERMAL_V)) - 1);
      return `* ALCHEMAX LED and resistor\nV1 in 0 DC ${G(vs!)}\nR1 in a ${G(r!)}\nD1 a 0 LEDFIT\n.model LEDFIT D(IS=${G(is)} N=2)\n.dc V1 0 ${G(vs!)} ${G(vs! / 80)}\n.end\n`;
    },
    fromSpice: ({ lim }, v) => {
      const x = v['v(in)'] ?? v['v-sweep'] ?? []; const i = (v['i(v1)'] ?? []).map((a) => -a);
      const last = i.at(-1) ?? NaN;
      return { series: [{ name: 'LED current', unit: 'A', points: x.map((a, k) => [a, i[k]!]) }], xLabel: 'Supply voltage', xUnit: 'V', table: [{ label: 'LED current', value: si(last, 'A') }, { label: 'LED voltage', value: si((v['v(a)'] ?? []).at(-1) ?? NaN, 'V') }, { label: 'Within the limit', value: last <= lim! ? 'yes' : 'no' }], explain: 'ngspice solves the real exponential curve of a diode, so the LED voltage shifts with current instead of staying fixed.', assumptions: ['The diode curve is fitted through one datasheet point with an ideality factor of 2. It is not a manufacturer model.'] };
    },
  },
  {
    id: 'debounce', name: 'Button debounce', about: 'What a mechanical contact really does in its first milliseconds, and how firmware ignores it.', engines: ['simplified'],
    params: [
      { key: 'bounce', label: 'Contact bounce time', unit: 's', def: 0.004, min: 0, max: 0.05 },
      { key: 'window', label: 'Debounce window', unit: 's', def: 0.01, min: 0.0005, max: 0.1 },
      { key: 'poll', label: 'Firmware poll period', unit: 's', def: 0.001, min: 0.0001, max: 0.02 },
      { key: 'seed', label: 'Random seed', unit: '', def: 7, min: 1, max: 1e6, int: true },
    ],
    run: ({ bounce, window: win, poll, seed }) => {
      const r = rng(seed!); const press = 0.01; const end = 0.08; const release = 0.05;
      const edges: [number, number][] = [[0, 1]];
      const chatter = (t0: number, final: number) => { let t = t0; let v = final; edges.push([t, v]); while (bounce! > 0) { t += (0.05 + r() * 0.25) * bounce!; if (t >= t0 + bounce!) break; v = 1 - v; edges.push([t, v]); } if (v !== final) edges.push([t0 + bounce!, final]); };
      chatter(press, 0); chatter(release, 1);
      const raw = (t: number) => { let v = 1; for (const [et, ev] of edges) { if (et <= t) v = ev; else break; } return v; };
      let stable = 1, cand = 1, since = 0, rawPresses = 0, events = 0, last = 1; let firstAt = NaN;
      const deb: [number, number][] = [];
      for (let k = 0; k * poll! <= end; k++) {
        const t = k * poll!; const v = raw(t);
        if (last === 1 && v === 0) rawPresses++;
        last = v;
        if (v !== cand) { cand = v; since = t; }
        if (cand !== stable && t - since >= win!) { stable = cand; if (stable === 0) { events++; if (Number.isNaN(firstAt)) firstAt = t; } }
        deb.push([t, stable]);
      }
      const rp: [number, number][] = [...edges, [end, edges.at(-1)![1]]];
      return {
        series: [{ name: 'Pin level', unit: '', points: rp, step: true }, { name: 'Debounced', unit: '', points: deb, step: true }], xLabel: 'Time', xUnit: 's',
        table: [{ label: 'Presses a naive loop counts', value: String(rawPresses) }, { label: 'Presses after debouncing', value: String(events) }, { label: 'Added delay', value: Number.isFinite(firstAt) ? si(firstAt - press, 's') : 'press missed' }],
        explain: events === 1 ? 'The debouncer waits until the level has been steady for the whole window, then reports one press.' : events === 0 ? 'The window is longer than the press, so the press was missed. Shorten it.' : 'The window is shorter than the bounce, so extra presses leak through. Lengthen it.',
        assumptions: ['Bounce is random chatter with a fixed total length. Real switches vary; look for a bounce time in the datasheet.', 'Input is active low with a pull-up.'],
      };
    },
  },
  {
    id: 'sensor', name: 'Sensor sampling', about: 'Noise, ADC steps and averaging on a slow analog signal.', engines: ['simplified'],
    params: [
      { key: 'mid', label: 'Signal centre', unit: 'V', def: 1.6, min: 0, max: 5 },
      { key: 'amp', label: 'Signal swing', unit: 'V', def: 0.4, min: 0, max: 5 },
      { key: 'noise', label: 'Noise, peak', unit: 'V', def: 0.05, min: 0, max: 2 },
      { key: 'vref', label: 'ADC reference', unit: 'V', def: 3.3, min: 0.5, max: 5.5 },
      { key: 'bits', label: 'ADC resolution', unit: 'bit', def: 10, min: 4, max: 16, int: true },
      { key: 'avg', label: 'Samples averaged', unit: '', def: 8, min: 1, max: 64, int: true },
      { key: 'seed', label: 'Random seed', unit: '', def: 3, min: 1, max: 1e6, int: true },
    ],
    run: ({ mid, amp, noise, vref, bits, avg, seed }) => {
      const r = rng(seed!); const N = 200; const lsb = vref! / 2 ** bits!; const raw: [number, number][] = []; const filt: [number, number][] = []; const buf: number[] = []; let clipped = 0, e1 = 0, e2 = 0;
      for (let k = 0; k < N; k++) {
        const t = k / 100; const truth = mid! + amp! * Math.sin(2 * Math.PI * 0.5 * t); const v = truth + (r() * 2 - 1) * noise!;
        const code = Math.max(0, Math.min(2 ** bits! - 1, Math.floor(v / lsb))); if (v < 0 || v > vref!) clipped++;
        const q = code * lsb; raw.push([t, q]); buf.push(q); if (buf.length > avg!) buf.shift(); const f = buf.reduce((a, b) => a + b, 0) / buf.length; filt.push([t, f]);
        e1 += (q - truth) ** 2; e2 += (f - truth) ** 2;
      }
      return {
        series: [{ name: 'ADC reading', unit: 'V', points: raw }, { name: 'Averaged', unit: 'V', points: filt }], xLabel: 'Time', xUnit: 's',
        table: [{ label: 'One ADC step', value: si(lsb, 'V') }, { label: 'Error of raw reading (RMS)', value: si(Math.sqrt(e1 / N), 'V') }, { label: 'Error after averaging (RMS)', value: si(Math.sqrt(e2 / N), 'V') }, { label: 'Samples outside the ADC range', value: String(clipped) }],
        explain: 'Averaging trades speed for calm: more samples remove more noise but make the reading lag behind the signal. Past some point the lag costs more than the noise did.',
        assumptions: ['100 samples per second, uniform noise, a perfect ADC. Real ADCs also have offset and non-linearity.'],
      };
    },
  },
  {
    id: 'serial', name: 'Serial command dialogue', about: 'A tiny command parser on a pretend device, with real UART timing arithmetic.', engines: ['simplified'],
    params: [{ key: 'baud', label: 'Baud rate', unit: 'baud', def: 115200, min: 300, max: 4e6, int: true }, { key: 'think', label: 'Device reply delay', unit: 's', def: 0.002, min: 0, max: 1 }],
    text: { key: 'script', label: 'Commands, one per line', def: 'PING\nLED ON\nLED?\nTEMP?\nLED MAYBE' },
    run: ({ baud, think }, text) => {
      const lines = text.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 20); let led = false; let t = 0; const byte = 10 / baud!; const table: { label: string; value: string }[] = []; const pts: [number, number][] = [[0, 0]];
      for (const l of lines) {
        const c = l.slice(0, 64).toUpperCase();
        const reply = c === 'PING' ? 'PONG' : c === 'LED ON' ? ((led = true), 'OK') : c === 'LED OFF' ? ((led = false), 'OK') : c === 'LED?' ? `LED ${led ? 'ON' : 'OFF'}` : c === 'TEMP?' ? 'ERR NO SENSOR' : 'ERR UNKNOWN COMMAND';
        t += (c.length + 1) * byte + think! + (reply.length + 1) * byte; pts.push([t, table.length + 1]); table.push({ label: `Host: ${c}`, value: `Device: ${reply}` });
      }
      table.push({ label: 'Whole dialogue', value: si(t, 's') }, { label: 'One byte on the wire', value: si(byte, 's') });
      return { series: [{ name: 'Commands answered', unit: '', points: pts, step: true }], xLabel: 'Time', xUnit: 's', table, explain: 'Each byte costs ten bit times: a start bit, eight data bits and a stop bit. The device model only knows PING, LED ON, LED OFF, LED? and TEMP?.', assumptions: ['8N1 framing, no lost bytes. The replies come from a small script and no firmware runs.'] };
    },
  },
];
export const simModel = (id: string) => SIM_MODELS.find((m) => m.id === id);

export function checkParams(m: SimModel, input: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of m.params) {
    const v = input[p.key] ?? p.def;
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new UnitError(`${p.label} must be a number`);
    if (v < p.min || v > p.max) throw new UnitError(`${p.label} must be between ${si(p.min, p.unit)} and ${si(p.max, p.unit)}`);
    if (p.int && !Number.isInteger(v)) throw new UnitError(`${p.label} must be a whole number`);
    out[p.key] = v;
  }
  for (const k of Object.keys(input)) if (!m.params.some((p) => p.key === k)) throw new UnitError(`${m.name} has no input called ${k}`);
  return out;
}
