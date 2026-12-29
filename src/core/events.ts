// Typed engineering events. The engineers only ever go to work because of these records.
import { z } from 'zod';

export const ENGINEERS = {
  chip: { name: 'Chip', job: 'Firmware and microcontrollers', color: '#72d6e8' },
  volt: { name: 'Volt', job: 'Electrical design, wiring and power', color: '#e8b96f' },
  flux: { name: 'Flux', job: 'Schematics and PCB engineering', color: '#d59ac6' },
  bolt: { name: 'Bolt', job: 'Mechanical design and fabrication', color: '#e39a6c' },
  scout: { name: 'Scout', job: 'Components, datasheets and research', color: '#83c7aa' },
  probe: { name: 'Probe', job: 'Validation, simulation and test evidence', color: '#a899ef' },
} as const;
export type EngineerId = keyof typeof ENGINEERS;
export const ENGINEER_IDS = Object.keys(ENGINEERS) as EngineerId[];

/** A label from version 0.9.0 that every stored event carries. It stays so that old history can still be read. The interface does not use it. */
export const ROOM_IDS = ['electronics', 'embedded', 'fabrication', 'robotics', 'simulation', 'archive', 'intelligence', 'vault'] as const;
export type RoomId = (typeof ROOM_IDS)[number];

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
  'circuit.run': { engineer: 'probe', room: 'simulation', label: 'Run a circuit experiment' },
  'proposal.make': { engineer: 'scout', room: 'archive', label: 'Work out a proposal' },
  // Work for a conversation. The kind says what is really worked on, and that decides who does it.
  'look.power': { engineer: 'volt', room: 'electronics', label: 'Add up the power' },
  'look.rules': { engineer: 'probe', room: 'electronics', label: 'Go through the rules' },
  'look.pins': { engineer: 'chip', room: 'electronics', label: 'Read the pins' },
  'look.wiring': { engineer: 'flux', room: 'electronics', label: 'Follow the wires' },
  'look.sizes': { engineer: 'bolt', room: 'fabrication', label: 'Compare the sizes' },
  'look.fit': { engineer: 'probe', room: 'electronics', label: 'Compare two parts' },
  'look.parts': { engineer: 'scout', room: 'archive', label: 'Compare parts' },
  'change.review': { engineer: 'probe', room: 'electronics', label: 'Compare before and after' },
  'change.wiring': { engineer: 'flux', room: 'electronics', label: 'Work out wires' },
  'change.electrical': { engineer: 'volt', room: 'electronics', label: 'Work out electrical repairs' },
  'change.mechanical': { engineer: 'bolt', room: 'fabrication', label: 'Work out the build' },
  'change.firmware': { engineer: 'chip', room: 'embedded', label: 'Plan the firmware' },
  'change.tests': { engineer: 'probe', room: 'simulation', label: 'Plan the measurements' },
  'device.scan': { engineer: 'chip', room: 'robotics', label: 'List connected devices' },
  'demo.pass': { engineer: 'probe', room: 'simulation', label: 'Demonstration run' },
  'demo.fail': { engineer: 'probe', room: 'simulation', label: 'Demonstration failure' },
} as const satisfies Record<string, { engineer: EngineerId; room: RoomId; label: string }>;
export type TaskKind = keyof typeof TASK_KINDS;

export const TaskStatus = z.enum(['queued', 'running', 'succeeded', 'failed', 'cancelled']);
export type TaskStatus = z.infer<typeof TaskStatus>;

const id = z.string().min(1).max(80);
const n = z.number().int().min(0);
const task = { taskId: id, kind: z.enum(Object.keys(TASK_KINDS) as [TaskKind, ...TaskKind[]]), engineer: z.enum(ENGINEER_IDS as [EngineerId, ...EngineerId[]]), room: z.enum(ROOM_IDS), title: z.string().max(300), /** The provider that asked for it, when that was not the owner. */ by: z.string().max(40).optional() };

export const EVENT_PAYLOADS = {
  'task.queued': z.object(task).strict(),
  'task.running': z.object(task).strict(),
  'task.succeeded': z.object({ ...task, summary: z.string().max(600) }).strict(),
  'task.failed': z.object({ ...task, summary: z.string().max(600) }).strict(),
  'task.cancelled': z.object({ ...task, summary: z.string().max(600) }).strict(),
  'project.created': z.object({ name: z.string(), origin: z.string() }).strict(),
  'project.imported': z.object({ name: z.string(), files: n }).strict(),
  'project.updated': z.object({ areas: z.array(z.string()), /** Whether the circuit is another one now. Older entries do not say. */ electrical: z.boolean().optional(), /** The same for the settings of the firmware and for the case with its sizes. */ firmware: z.boolean().optional(), enclosure: z.boolean().optional() }).strict(),
  'design.clash': z.object({ way: z.string().max(20), titles: z.array(z.string()).max(20), more: z.number().int() }).strict(),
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
  'measurement.recorded': z.object({ measurementId: id, name: z.string(), verdict: z.enum(['pass', 'fail', 'unclear', 'recorded']), /** Which part stood where, so that a later confirmation speaks of the right one. */ design: z.record(z.string().max(40), z.string().max(200)).optional(), /** Since 1.3 everything the reading stands on. */ subject: z.object({ v: z.literal(2), of: z.string().max(20), on: z.record(z.string().max(400), z.string().max(64)), never: z.string().max(400).optional() }).strict().optional() }).strict(),
  'validation.warning': z.object({ errors: n, warnings: n, unknowns: n, evidenceId: id }).strict(),
  'revision.created': z.object({ number: n, label: z.string() }).strict(),
  'revision.restored': z.object({ number: n }).strict(),
  'measurement.withdrawn': z.object({ measurementId: id, name: z.string(), reason: z.string().max(600) }).strict(),
  /** Only the owner says that a check failed or passed. The log keeps it, so that an older design cannot make a failure forgotten. */ 'check.marked': z.object({ checkId: z.string().max(60), text: z.string().max(300), state: z.enum(['passed', 'failed']), /** What the pass stands on. */ holdsFor: z.string().max(200).optional() }).strict(),
  'design.undone': z.object({ label: z.string().max(200), redo: z.boolean() }).strict(),
  'proposal.created': z.object({ proposalId: id, title: z.string(), items: n, source: z.string(), /** Since 1.7 the kinds of its items, so that the right engineer takes note. Older entries do not say. */ kinds: z.array(z.string().max(40)).max(40).optional() }).strict(),
  /** Something that a workbench of 1.4 to 1.7 really worked out, besides a task or a proposal. `synthetic` says that the numbers were made up by the program. */ 'bench.work': z.object({ what: z.enum(['solid', 'bom', 'program', 'telemetry']), synthetic: z.boolean().optional(), n: n.optional() }).strict(),
  /** A program took back its own proposal, or handed in another version of it. The owner did not decide anything. */ 'proposal.withdrawn': z.object({ proposalId: id, title: z.string(), why: z.string(), replacedBy: z.string().nullable() }).strict(),
  'proposal.decided': z.object({ proposalId: id, title: z.string(), accepted: z.array(z.string()), rejected: z.array(z.string()), left: n, revision: n.nullable() }).strict(),
  'assembly.step': z.object({ stepId: z.string().nullable(), title: z.string(), action: z.enum(['started', 'done', 'reopened', 'failed', 'observation', 'paused', 'resumed']) }).strict(),
  'serial.opened': z.object({ port: z.string(), baud: n }).strict(),
  'serial.closed': z.object({ port: z.string(), lines: n, reason: z.string().max(200) }).strict(),
  'project.verified': z.object({ files: n, damaged: n }).strict(),
  'data.backed-up': z.object({ projects: n, files: n }).strict(),
  'research.document': z.object({ dossierId: id, title: z.string().max(300), facts: n, missing: n }).strict(),
  'part.saved': z.object({ partId: z.string().max(80), name: z.string().max(200), missing: n, updated: z.boolean() }).strict(),
  'part.replaced': z.object({ ref: z.string().max(8), from: z.string().max(200), to: z.string().max(200), wires: n, kept: n, touches: z.array(z.enum(['size', 'firmware'])).optional() }).strict(),
  'owned.changed': z.object({ name: z.string().max(200), action: z.enum(['added', 'edited', 'removed', 'allocated', 'released', 'imported']) }).strict(),
  'mcp.call': z.object({ tool: z.string(), ok: z.boolean(), client: z.string(), detail: z.string().max(300).optional(), /** The task it belongs to, and for whom the owner made that task. */ session: id.optional(), provider: z.string().max(40).optional() }).strict(),
  'finding.state': z.object({ findingId: id, state: z.enum(['waiting', 'found', 'missing', 'unreachable']), provider: z.string().max(40), session: id.optional() }).strict(),
  'session.state': z.object({ sessionId: id, state: z.enum(['ready', 'active', 'paused', 'asking', 'done', 'failed', 'cancelled', 'expired', 'interrupted']), provider: z.string().max(40), /** The program has closed its connection, and the work is still open. */ left: z.boolean().optional() }).strict(),
  'settings.changed': z.object({ key: z.string(), value: z.string() }).strict(),
} as const;
export type EventType = keyof typeof EVENT_PAYLOADS;
export type EventPayload<T extends EventType> = z.infer<(typeof EVENT_PAYLOADS)[T]>;
export const ACTORS = ['owner', 'system', 'mcp', 'model'] as const;
export type Actor = (typeof ACTORS)[number];

export type LabEvent = { [T in EventType]: { seq: number; at: string; projectId: string | null; actor: Actor; type: T; payload: EventPayload<T> } }[EventType];
