// Runs one netlist in real ngspice (WebAssembly). Started with Node's permission model: no writes, no child processes.
import { Simulation } from 'eecircuit-engine';
let text = '';
for await (const c of process.stdin) text += c;
// The engine prints progress to stdout; keep that channel for the result only.
const write = process.stdout.write.bind(process.stdout);
console.log = console.warn = console.info = () => {};
try {
  const sim = new Simulation();
  await sim.start();
  sim.setNetList(text);
  const r = await sim.runSim();
  const version = /ngspice-([\d.]+)/.exec(sim.getInitInfo() ?? '')?.[1] ?? 'unknown';
  const errors = sim.getError() ?? [];
  const data: Record<string, number[]> = {};
  for (const d of r.data as { name: string; values: unknown[] }[]) data[d.name.toLowerCase()] = d.values.map((v) => (typeof v === 'number' ? v : NaN));
  write(JSON.stringify({ ok: r.numPoints > 0, version, points: r.numPoints, data, errors: errors.slice(0, 10) }), () => process.exit(0));
} catch (e) {
  write(JSON.stringify({ ok: false, errors: [String((e as Error).message ?? e)] }), () => process.exit(1));
}
