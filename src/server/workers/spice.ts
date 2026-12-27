// Runs one netlist in real ngspice (WebAssembly). Started with Node's permission model: no writes, no child processes.
import { Simulation } from 'eecircuit-engine';
let text = '';
for await (const c of process.stdin) text += c;
// The engine prints progress to stdout; keep that channel for the result only.
const write = process.stdout.write.bind(process.stdout);
console.log = console.warn = console.info = () => {};
// One netlist as plain text, or a JSON list of them for a sweep. A sweep reuses the started engine.
const many = text.startsWith('['); const lists = many ? (JSON.parse(text) as string[]) : [text];
try {
  const sim = new Simulation();
  await sim.start();
  const runs: { ok: boolean; points: number; data: Record<string, number[]>; errors: string[] }[] = [];
  for (const l of lists) {
    sim.setNetList(l);
    const r = await sim.runSim();
    const data: Record<string, number[]> = {};
    const said = (sim.getError() ?? []).filter((e) => e.trim());
    // After a failed run the engine still holds the numbers of the run before, so a number of points alone proves nothing.
    const failed = said.some((e) => /^\s*error|aborted|too small|no writable vector|could not be simulated|unable to find|unknown (?:model|subckt|parameter)/i.test(e));
    // Answers to a sine have a real and an imaginary part. The second one gets a name of its own.
    if (!failed) for (const d of r.data as { name: string; values: unknown[] }[]) { const n = d.name.toLowerCase(); const cx = typeof d.values[0] === 'object'; data[n] = d.values.map((v) => (typeof v === 'number' ? v : (v as { real?: number } | null)?.real ?? NaN)); if (cx && n !== 'frequency') data[`${n}#i`] = d.values.map((v) => (v as { img?: number } | null)?.img ?? NaN); }
    runs.push({ ok: !failed && r.numPoints > 0, points: failed ? 0 : r.numPoints, data, errors: said.slice(0, 40).map((e) => e.trim().slice(0, 300)) });
    if (!runs.at(-1)!.ok) break;
  }
  const version = /ngspice-([\d.]+)/.exec(sim.getInitInfo() ?? '')?.[1] ?? 'unknown';
  write(JSON.stringify(many ? { version, runs } : { version, ...runs[0] }), () => process.exit(0));
} catch (e) {
  const errors = [String((e as Error).message ?? e)];
  write(JSON.stringify(many ? { version: 'unknown', runs: [{ ok: false, points: 0, data: {}, errors }] } : { ok: false, errors }), () => process.exit(1));
}
