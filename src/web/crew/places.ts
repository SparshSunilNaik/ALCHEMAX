// Which places suit which engineer. Works from the kinds of parts in a scene, so it holds for any project.
import type { EngineerId, TaskKind } from '../../core/events.ts';
import { TRAY, type Scene, type Shape } from '../../core/scene.ts';
import type { ToolId } from '../table/layout.ts';
import type { Job, Spot } from './director.ts';

/** Parts an engineer likes to be near, best first. */
const LIKES: Record<EngineerId, Shape[]> = {
  chip: ['mcu', 'sbc', 'chip', 'package'], volt: ['supply', 'regulator', 'connector', 'hub', 'motor'], flux: ['storage', 'board', 'breadboard', 'chip', 'sensor', 'mcu', 'sbc'], bolt: ['keyboard', 'motor', 'fan', 'cooler', 'generic', 'breadboard'], scout: ['screen', 'sensor', 'generic', 'storage', 'keyboard'], probe: ['knob', 'keyswitch', 'led', 'button', 'resistor', 'capacitor', 'cooler'],
};
/** Where each kind of job happens: the instrument that shows it, and the kind of part it is about, if there is one. */
const WORK: Record<TaskKind, { tool: ToolId; on?: Shape[] | 'tray' }> = {
  'project.create': { tool: 'notes' }, 'invention.draft': { tool: 'notes' }, 'component.research': { tool: 'parts' }, 'validation.run': { tool: 'rules' }, 'power.budget': { tool: 'power', on: ['supply', 'regulator'] },
  'firmware.create': { tool: 'compiler', on: ['mcu', 'sbc'] }, 'firmware.build': { tool: 'compiler', on: ['mcu', 'sbc'] }, 'firmware.hosttest': { tool: 'compiler', on: ['mcu', 'sbc'] }, 'pcb.generate': { tool: 'pins' }, 'pcb.check': { tool: 'rules' }, 'pcb.export': { tool: 'pins' }, 'enclosure.export': { tool: 'size', on: 'tray' },
  'look.power': { tool: 'power', on: ['supply', 'regulator'] }, 'look.rules': { tool: 'rules' }, 'look.pins': { tool: 'pins', on: ['mcu', 'sbc'] }, 'look.wiring': { tool: 'pins', on: ['mcu', 'sbc'] }, 'look.sizes': { tool: 'size', on: 'tray' }, 'look.fit': { tool: 'pins' }, 'look.parts': { tool: 'parts' }, 'change.review': { tool: 'rules' }, 'change.wiring': { tool: 'pins', on: ['mcu', 'sbc'] }, 'change.electrical': { tool: 'power', on: ['supply', 'regulator'] }, 'change.mechanical': { tool: 'size', on: 'tray' }, 'change.firmware': { tool: 'compiler', on: ['mcu', 'sbc'] }, 'change.tests': { tool: 'waves' },
  'simulation.run': { tool: 'waves' }, 'revision.create': { tool: 'notes' }, 'circuit.run': { tool: 'waves' }, 'proposal.make': { tool: 'notes' }, 'model.propose': { tool: 'activity' }, 'device.scan': { tool: 'serial' }, 'demo.pass': { tool: 'waves' }, 'demo.fail': { tool: 'waves' },
};
/** The part a job is about. Null when the job belongs to another project, or is about the design as a whole. */
export function focusOf(j: Pick<Job, 'kind' | 'project'>, scene: Scene | null, project: string | null): { part: string | null; tool: ToolId } {
  const w = WORK[j.kind]; if (!scene || j.project !== project || !w.on) return { part: null, tool: w.tool };
  if (w.on === 'tray') return { part: scene.tray ? TRAY : null, tool: w.tool };
  for (const s of w.on) { const p = scene.parts.find((x) => x.shape === s && (s !== 'sbc' || !scene.parts.some((q) => q.shape === 'mcu'))); if (p) return { part: p.id, tool: w.tool }; }
  return { part: null, tool: w.tool };
}
/** Who comes over to look when the owner picks a part. */
export const fanOf = (shape: Shape): EngineerId[] => (Object.keys(LIKES) as EngineerId[]).filter((id) => LIKES[id].includes(shape)).sort((a, b) => LIKES[a].indexOf(shape) - LIKES[b].indexOf(shape));
const EDGE: Record<EngineerId, number> = { chip: 0, volt: 1, flux: 2, bolt: 3, scout: 4, probe: 5 };
export const homesOf = (id: EngineerId, scene: Scene | null): Spot[] => {
  const parts = LIKES[id].flatMap((s) => scene?.parts.filter((p) => p.shape === s).map((p) => p.id) ?? []); const own = [...new Set(parts)].slice(0, 3).flatMap((p) => [`part:${p}`, `part:${p}:2`]);
  return [...(id === 'bolt' && scene?.tray ? [`part:${TRAY}`] : []), ...own, `edge:${EDGE[id]}`];
};
export const workSpots = (j: Job, scene: Scene | null, project: string | null): Spot[] => { const f = focusOf(j, scene, project); return [...(f.part ? [`part:${f.part}`, `part:${f.part}:2`] : []), `tool:${f.tool}`, ...[2, 3, 1, 4, 0, 5].map((i) => `edge:${i}`)]; };
