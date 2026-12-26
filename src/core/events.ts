// Typed engineering events. The pixel laboratory only ever animates from these records.
import { z } from 'zod';

export const ENGINEERS = {
  chip: { name: 'Chip', job: 'Firmware and microcontrollers', home: 'embedded', color: '#5fdbe6' },
  volt: { name: 'Volt', job: 'Electrical design, wiring and power', home: 'electronics', color: '#f4bd4f' },
  flux: { name: 'Flux', job: 'Schematics and PCB engineering', home: 'electronics', color: '#d878b0' },
  bolt: { name: 'Bolt', job: 'Mechanical design and fabrication', home: 'fabrication', color: '#f08a4b' },
  scout: { name: 'Scout', job: 'Components, datasheets and research', home: 'archive', color: '#6fcf97' },
  probe: { name: 'Probe', job: 'Validation, simulation and test evidence', home: 'simulation', color: '#a99bf5' },
} as const;
export type EngineerId = keyof typeof ENGINEERS;
export const ENGINEER_IDS = Object.keys(ENGINEERS) as EngineerId[];

export const ROOMS = {
  electronics: { name: 'Electronics Laboratory', about: 'Breadboards, scopes and bench supplies. Wiring and PCB work happens here.', page: 'electronics' },
  embedded: { name: 'Embedded Systems Laboratory', about: 'Programming stations and test fixtures. Firmware is written and compiled here.', page: 'firmware' },
  fabrication: { name: 'Fabrication Laboratory', about: 'Printers, a mill and the assembly table. Enclosures and boards are prepared here.', page: 'fabrication' },
  robotics: { name: 'Robotics Laboratory', about: 'Arms, motors and moving prototypes. Actuators stay locked until you authorise them.', page: 'components' },
  simulation: { name: 'Simulation Chamber', about: 'Waveforms, models and test rigs. Calculations and ngspice runs happen here.', page: 'experiments' },
  archive: { name: 'Research Archive', about: 'Datasheets, part records and engineering notebooks.', page: 'components' },
  intelligence: { name: 'Intelligence Core', about: 'Local models, MCP connections and the log of what they asked for.', page: 'intelligence' },
  vault: { name: 'Prototype Vault', about: 'Your inventions, their revisions and their artifacts.', page: 'projects' },
} as const;
export type RoomId = keyof typeof ROOMS;
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[];

export const TASK_KINDS = {
  'project.create': { engineer: 'scout', room: 'vault', label: 'Open a project file' },
  'invention.draft': { engineer: 'scout', room: 'archive', label: 'Draft an invention' },
  'component.research': { engineer: 'scout', room: 'archive', label: 'Look up components' },
  'validation.run': { engineer: 'volt', room: 'electronics', label: 'Check the electrical design' },
  'power.budget': { engineer: 'volt', room: 'electronics', label: 'Work out the power budget' },
  'firmware.create': { engineer: 'chip', room: 'embedded', label: 'Set up a firmware project' },
  'firmware.build': { engineer: 'chip', room: 'embedded', label: 'Compile firmware' },
  'firmware.hosttest': { engineer: 'chip', room: 'embedded', label: 'Run logic tests on this computer' },
  'pcb.generate': { engineer: 'flux', room: 'electronics', label: 'Write KiCad files' },
  'pcb.check': { engineer: 'flux', room: 'electronics', label: 'Run KiCad rule checks' },
  'pcb.export': { engineer: 'flux', room: 'fabrication', label: 'Export board files' },
  'enclosure.export': { engineer: 'bolt', room: 'fabrication', label: 'Build the enclosure model' },
  'simulation.run': { engineer: 'probe', room: 'simulation', label: 'Run a simulation' },
  'revision.create': { engineer: 'probe', room: 'vault', label: 'Seal a revision' },
  'model.propose': { engineer: 'scout', room: 'intelligence', label: 'Ask the local model' },
  'device.scan': { engineer: 'chip', room: 'robotics', label: 'List connected devices' },
  'demo.pass': { engineer: 'probe', room: 'simulation', label: 'Demonstration run' },
  'demo.fail': { engineer: 'probe', room: 'simulation', label: 'Demonstration failure' },
} as const satisfies Record<string, { engineer: EngineerId; room: RoomId; label: string }>;
export type TaskKind = keyof typeof TASK_KINDS;

export const TaskStatus = z.enum(['queued', 'running', 'succeeded', 'failed', 'cancelled']);
export type TaskStatus = z.infer<typeof TaskStatus>;

const id = z.string().min(1).max(80);
const n = z.number().int().min(0);
const task = { taskId: id, kind: z.enum(Object.keys(TASK_KINDS) as [TaskKind, ...TaskKind[]]), engineer: z.enum(ENGINEER_IDS as [EngineerId, ...EngineerId[]]), room: z.enum(ROOM_IDS as [RoomId, ...RoomId[]]), title: z.string().max(300) };

export const EVENT_PAYLOADS = {
  'task.queued': z.object(task).strict(),
  'task.running': z.object(task).strict(),
  'task.succeeded': z.object({ ...task, summary: z.string().max(600) }).strict(),
  'task.failed': z.object({ ...task, summary: z.string().max(600) }).strict(),
  'task.cancelled': z.object({ ...task, summary: z.string().max(600) }).strict(),
  'project.created': z.object({ name: z.string(), origin: z.string() }).strict(),
  'project.imported': z.object({ name: z.string(), files: n }).strict(),
  'project.updated': z.object({ areas: z.array(z.string()) }).strict(),
  'project.stage': z.object({ from: z.string(), to: z.string() }).strict(),
  'project.archived': z.object({ archived: z.boolean() }).strict(),
  'project.trusted': z.object({ trusted: z.boolean() }).strict(),
  'requirements.updated': z.object({ total: n, accepted: n }).strict(),
  'component.added': z.object({ ref: z.string(), name: z.string(), componentId: z.string().optional() }).strict(),
  'component.removed': z.object({ ref: z.string(), name: z.string() }).strict(),
  'wiring.changed': z.object({ added: n, removed: n, total: n }).strict(),
  'calculation.completed': z.object({ what: z.string(), evidenceId: id.optional() }).strict(),
  'calculation.failed': z.object({ what: z.string(), reason: z.string().max(600) }).strict(),
  'firmware.files.changed': z.object({ path: z.string() }).strict(),
  'firmware.build.started': z.object({ tool: z.string() }).strict(),
  'firmware.build.succeeded': z.object({ tool: z.string(), evidenceId: id }).strict(),
  'firmware.build.failed': z.object({ tool: z.string(), evidenceId: id.optional(), reason: z.string().max(600) }).strict(),
  'pcb.check.completed': z.object({ check: z.string(), violations: n, evidenceId: id }).strict(),
  'enclosure.exported': z.object({ artifactId: id, evidenceId: id }).strict(),
  'simulation.completed': z.object({ model: z.string(), engine: z.string(), evidenceId: id }).strict(),
  'artifact.generated': z.object({ artifactId: id, path: z.string() }).strict(),
  'diagnostic.recorded': z.object({ title: z.string() }).strict(),
  'measurement.recorded': z.object({ measurementId: id, name: z.string(), verdict: z.enum(['pass', 'fail', 'recorded']) }).strict(),
  'validation.warning': z.object({ errors: n, warnings: n, unknowns: n, evidenceId: id }).strict(),
  'revision.created': z.object({ number: n, label: z.string() }).strict(),
  'revision.restored': z.object({ number: n }).strict(),
  'mcp.call': z.object({ tool: z.string(), ok: z.boolean(), client: z.string(), detail: z.string().max(300).optional() }).strict(),
  'settings.changed': z.object({ key: z.string(), value: z.string() }).strict(),
} as const;
export type EventType = keyof typeof EVENT_PAYLOADS;
export type EventPayload<T extends EventType> = z.infer<(typeof EVENT_PAYLOADS)[T]>;
export const ACTORS = ['owner', 'system', 'mcp', 'model'] as const;
export type Actor = (typeof ACTORS)[number];

export type LabEvent = { [T in EventType]: { seq: number; at: string; projectId: string | null; actor: Actor; type: T; payload: EventPayload<T> } }[EventType];
