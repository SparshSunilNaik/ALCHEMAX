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
    for (const d of r.data as { name: string; values: unknown[] }[]) data[d.name.toLowerCase()] = d.values.map((v) => (typeof v === 'number' ? v : NaN));
    runs.push({ ok: r.numPoints > 0, points: r.numPoints, data, errors: (sim.getError() ?? []).slice(0, 10) });
    if (!runs.at(-1)!.ok) break;
  }
  const version = /ngspice-([\d.]+)/.exec(sim.getInitInfo() ?? '')?.[1] ?? 'unknown';
  write(JSON.stringify(many ? { version, runs } : { version, ...runs[0] }), () => process.exit(0));
} catch (e) {
  const errors = [String((e as Error).message ?? e)];
  write(JSON.stringify(many ? { version: 'unknown', runs: [{ ok: false, points: 0, data: {}, errors }] } : { ok: false, errors }), () => process.exit(1));
}
