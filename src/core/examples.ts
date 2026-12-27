// The way from an idea to a simulation, for the example projects. Every state is read from the project, so a step is only "there" when it really is.
import type { CheckReport } from './checks.ts';
import type { Lifted } from './lift.ts';
import type { ProjectDoc } from './project.ts';
import type { WiringTab } from './talk.ts';
import { kindOf } from './verdict.ts';
import type { Lookup } from './wiring.ts';

export const EXAMPLES = {
  resistors: { name: 'Resistor network', shows: 'Voltage, current and what a load does to a divider.', try: 'Simulate this circuit' },
  rc: { name: 'Charging a capacitor', shows: 'A voltage that rises over time, with a real curve.', try: 'Show me the voltage over time' },
  led: { name: 'LED indicator', shows: 'Why a light needs a resistor, and what a button does.', try: 'Explain why an LED needs a resistor' },
  display: { name: 'Controller with a display', shows: 'Which pins speak I2C, and which are free.', try: 'Can U1 and DS1 communicate using I2C?' },
  temperature: { name: 'Temperature monitor', shows: 'Two devices on one bus, a warning light and a button.', try: 'Explain this circuit like I am a beginner' },
  desk: { name: 'Desk console', shows: 'One input, three voltages, and what is still unknown.', try: 'Show me the power rails' },
} as const;
export type ExampleId = keyof typeof EXAMPLES;
export const EXAMPLE_IDS = Object.keys(EXAMPLES) as [ExampleId, ...ExampleId[]];

/** The question that suits an example best. Null for every other project. */
export const tryOf = (name: string): string | undefined => { const x = EXAMPLE_IDS.find((i) => name.includes(EXAMPLES[i].name)); return x && EXAMPLES[x].try; };

export interface PathStep { id: 'idea' | 'circuit' | 'connections' | 'checks' | 'simulation'; name: string; state: 'there' | 'open' | 'not possible'; says: string; tab?: WiringTab; part?: 'overview' | 'table' }
const n = (x: number, w: string) => `${x} ${w}${x === 1 ? '' : 's'}`;
/** Where a project stands on the way from an idea to a simulation. "There" means that something is on record, never that it is right. */
export function pathOf(doc: ProjectDoc, lookup: Lookup, report: CheckReport, lifted: Pick<Lifted, 'elements' | 'missing' | 'left' | 'pins' | 'ready'>, ran: { outcome: string; now: 'same' | 'changed' | null } | null): PathStep[] {
  const live = doc.parts.filter((p) => p.status !== 'rejected'); const exact = live.filter((p) => lookup(p.componentId)).length; const count = (k: string) => report.findings.filter((f) => kindOf(f) === k).length; const [bad, maybe, gap] = [count('incompatible'), count('possible'), count('missing')];
  return [
    { id: 'idea', name: 'Idea', state: doc.requirements.length ? 'there' : 'open', says: doc.requirements.length ? `${n(doc.requirements.length, 'requirement')} written down` : 'Nothing written down yet', part: 'overview' },
    { id: 'circuit', name: 'Parts', state: live.length ? 'there' : 'open', says: live.length ? `${n(live.length, 'part')}, ${exact === live.length ? 'each an exact one' : `${live.length - exact} of them not a real product yet`}` : 'No parts yet', part: 'table' },
    { id: 'connections', name: 'Connections', state: doc.connections.length ? 'there' : 'open', says: doc.connections.length ? `${n(doc.connections.length, 'wire')}, ${doc.connections.filter((c) => c.status !== 'provisional').length} compared with the datasheets by you` : 'No wires yet', tab: 'diagram' },
    { id: 'checks', name: 'Checks', state: doc.connections.length ? 'there' : 'open', says: !doc.connections.length ? 'Nothing to check yet' : `${bad ? n(bad, 'conflict') : 'No conflict found by the rules'}${maybe ? `, ${n(maybe, 'warning')}` : ''}${gap ? `, ${n(gap, 'open question')}` : ''}`, tab: 'table' },
    { id: 'simulation', name: 'Simulation', state: ran && ran.now !== 'changed' ? 'there' : lifted.elements.length ? 'open' : 'not possible', says: ran ? (ran.now === 'changed' ? 'Ran for an earlier wiring' : 'Ran with ngspice, with ideal parts') : !lifted.elements.length ? 'Chips are not simulated, and nothing simpler is wired here' : lifted.missing.length ? `Needs ${n(lifted.missing.length, 'answer')} from you first` : lifted.ready ? `Ready to run${lifted.left.length ? `, without ${n(lifted.left.length, 'part')}` : ''}` : lifted.pins.length ? 'Choose what a pin gives out first' : 'It has no source yet', tab: 'sim' },
  ];
}
