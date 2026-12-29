import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect } from 'vitest';
import { CatalogPart, type Pin } from '../src/core/catalog.ts';
import { runChecks } from '../src/core/checks.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { Engine } from '../src/server/engine.ts';

const SRC = 'https://example.com/datasheet.pdf';
type In = Record<string, unknown>;
const pin = (name: string, role: Pin['role'], x: Partial<Pin> = {}) => ({ name, role, ...x });
const V = (o: object) => ({ ...o, basis: 'verified', src: SRC });
const make = (id: string, family: string, x: In): CatalogPart => CatalogPart.parse({ id, family, name: x.name ?? id, manufacturer: 'Test', mpn: id, summary: 'A part made up for tests', confidence: 'partial', pinsBasis: 'verified', pinsSrc: SRC, ...x });
/** Invented parts with round numbers, so every expected value can be worked out by hand. */
export const PARTS: CatalogPart[] = [
  make('mcu3', 'esp32-board', { ratings: { supplyV: V({ min: 3, max: 3.6 }), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 3.6 }), gpioMaxMa: V({ max: 20 }), supplyMa: V({ typ: 50, max: 100 }) }, pins: [pin('3V3', 'power-in'), pin('GND', 'ground'), pin('IO1', 'signal', { dir: 'io', fns: ['gpio', 'adc', 'i2c-sda', 'i2c-scl', 'uart-tx', 'uart-rx', 'spi-cs', 'spi-sck'] }), pin('IO2', 'signal', { dir: 'io', fns: ['gpio', 'i2c-sda', 'i2c-scl', 'spi-cs', 'spi-sck', 'uart-tx', 'uart-rx'] }), pin('IO3', 'signal', { dir: 'io', fns: ['gpio'] }), pin('BOOT', 'signal', { dir: 'io', fns: ['gpio'], strap: true, caution: 'Selects the boot mode' }), pin('FLASH', 'signal', { dir: 'io', fns: ['gpio'], reserved: true }), pin('TX', 'signal', { dir: 'io', fns: ['gpio', 'uart-tx'] })] }),
  make('mcu5', 'arduino-board', { ratings: { supplyV: V({ min: 4.5, max: 5.5 }), logicV: V({ typ: 5 }), ioMaxV: V({ max: 5.5 }), supplyMa: V({ typ: 40, max: 80 }) }, pins: [pin('5V', 'power-in'), pin('GND', 'ground'), pin('D1', 'signal', { dir: 'io', fns: ['gpio'] }), pin('D2', 'signal', { dir: 'io', fns: ['gpio'] }), pin('A0', 'signal', { dir: 'io', fns: ['gpio', 'adc'] })] }),
  make('i2cdev', 'sensor', { interfaces: ['i2c'], i2cAddresses: [0x40, 0x41], ratings: { supplyV: V({ min: 3, max: 5.5 }), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 3.6 }), busPullupOhm: V({ typ: 10000 }), supplyMa: V({ typ: 1, max: 2 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('SDA', 'signal', { dir: 'io', fns: ['i2c-sda'] }), pin('SCL', 'signal', { dir: 'in', fns: ['i2c-scl'] })] }),
  make('spidev', 'display', { interfaces: ['spi'], ratings: { supplyV: V({ min: 3, max: 3.6 }), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 3.6 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('SCK', 'signal', { dir: 'in', fns: ['spi-sck'] }), pin('CS', 'signal', { dir: 'in', fns: ['spi-cs'] })] }),
  make('uartdev', 'sensor', { interfaces: ['uart'], ratings: { supplyV: V({ min: 3, max: 5.5 }), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 3.6 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('TXD', 'signal', { dir: 'out', fns: ['uart-tx'] }), pin('RXD', 'signal', { dir: 'in', fns: ['uart-rx'] })] }),
  make('ldo', 'regulator', { ratings: { supplyV: V({ min: 4, max: 12 }), outputMaxMa: V({ max: 500 }), dropoutV: V({ max: 1 }), thetaJaCW: V({ typ: 100 }), tjMaxC: V({ max: 125 }) }, pins: [pin('IN', 'power-in'), pin('GND', 'ground'), pin('OUT', 'power-out')] }),
  make('buck', 'regulator', { name: 'Buck converter', ratings: { supplyV: V({ min: 4, max: 12 }), outputMaxMa: V({ max: 500 }) }, pins: [pin('IN', 'power-in'), pin('GND', 'ground'), pin('OUT', 'power-out')] }),
  make('led', 'led', { ratings: { forwardV: V({ typ: 2 }) }, pins: [pin('A', 'passive'), pin('K', 'passive')] }),
  make('res', 'passive', { name: 'Resistor 330', ratings: { resistanceOhm: V({ typ: 330 }) }, pins: [pin('1', 'passive'), pin('2', 'passive')] }),
  make('motor', 'motor', { ratings: { supplyV: V({ min: 3, max: 6 }) }, pins: [pin('M+', 'power-in'), pin('M-', 'ground')] }),
  make('conn', 'connector', { pins: [pin('1', 'passive'), pin('2', 'passive')] }),
  make('mystery', 'sensor', { ratings: { supplyV: { basis: 'unknown' } }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('OUT', 'signal', { dir: 'out' })] }),
];
export const lookup = (id: string | undefined) => PARTS.find((p) => p.id === id);
let n = 0;
/** parts: "U1=mcu3@r3", wires: "U1.GND-U2.GND:ground" */
export function design(o: { parts: string[]; wires?: string[]; rails?: In[] }, tweak: (d: ProjectDoc) => void = () => {}): ProjectDoc {
  const d = { ...emptyDoc('Test'), rails: (o.rails ?? [{ id: 'r3', name: '3.3 V bench supply', volts: 3.3, maxMa: 1000 }, { id: 'r5', name: '5 V bench supply', volts: 5, maxMa: 1000 }]).map((r) => ({ basis: 'user', source: 'external', conversion: 'none', ...r })),
    parts: o.parts.map((s) => { const [, ref, id, rail] = /^(\w+)=([\w-]*)(?:@(\w+))?$/.exec(s)!; return { ref, name: ref, ...(id ? { componentId: id } : {}), ...(rail ? { railId: rail } : {}), basis: 'user' }; }),
    connections: (o.wires ?? []).map((s) => { const [, a, ap, b, bp, sig, net] = /^(\w+)\.([^-]+?)-(\w+)\.([^:]+):(\w+)(?:\/(\w+))?$/.exec(s)!; return { id: `c${++n}`, from: { ref: a, pin: ap }, to: { ref: b, pin: bp }, signal: sig, ...(net ? { net } : {}), basis: 'user' }; }) };
  const doc = ProjectDoc.parse(d); tweak(doc); return ProjectDoc.parse(doc);
}
export const check = (...a: Parameters<typeof design>) => runChecks(design(...a), lookup);
export const found = (r: ReturnType<typeof runChecks>, rule: string) => r.findings.filter((f) => f.rule === rule);

const dirs: string[] = []; const open: Engine[] = [];
export function tmp() { const d = mkdtempSync(join(tmpdir(), 'alchemax-test-')); dirs.push(d); return d; }
export function engine(o: { toolPath?: string; dir?: string } = {}) { const e = new Engine(o.dir ?? tmp(), o.toolPath === undefined ? {} : { toolPath: o.toolPath }); open.push(e); return e; }
afterEach(() => { for (const e of open.splice(0)) try { e.close(); } catch { /* closed by the test */ } for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
/** An edit by the owner who has read what does not go together and wants it anyway. For tests that need a mistake in the design. */
export function insist(s: Engine['store'], id: string, change: (d: ProjectDoc) => ProjectDoc) { try { return s.updateDoc(id, null, change); } catch (e) { const l = (e as { data?: { stops?: { key: string }[] } }).data?.stops; if (!l) throw e; return s.updateDoc(id, null, change, 'owner', { seen: l.map((x) => x.key) }); } }
/** A design without its marks of origin, for comparing one that travelled as a file. */
export const bare = <T>(v: T): unknown => JSON.parse(JSON.stringify(v, (k, x) => (/^(?:basis|\w+Basis|measured)$/.test(k) ? undefined : x)));
/** Something that may not take long. Another program can hold up the computer for a moment, so the best of three tries counts. The limit is the same for each, and what is always slow fails three times. */
export function within(ms: number, work: () => unknown, what?: string) { let best = Infinity; for (let i = 0; i < 3 && best >= ms; i++) { const t = performance.now(); work(); best = Math.min(best, performance.now() - t); } expect(best, what).toBeLessThan(ms); }
