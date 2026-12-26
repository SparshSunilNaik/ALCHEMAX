// How the workspace is arranged. Kept in this browser, separately for each project. Anything unreadable falls back to the default.
export const VIEWS = [['assembly', 'Assembly'], ['exploded', 'Exploded'], ['architecture', 'Architecture'], ['electrical', 'Electrical'], ['fabrication', 'Fabrication'], ['diagnostics', 'Diagnostics']] as const;
export type ViewId = (typeof VIEWS)[number][0];
export const TOOLS = ['power', 'volts', 'pins', 'scope', 'serial', 'compiler', 'parts', 'datasheet', 'size', 'waves', 'rules', 'notes', 'compare', 'activity', 'build', 'readings', 'proposals'] as const;
export type ToolId = (typeof TOOLS)[number];
/** What the table shows besides the parts. Only relationships that the project really has are ever drawn. */
export const LAYERS = [['labels', 'Names'], ['notes', 'Pinned notes'], ['size', 'Dimensions'], ['power', 'Power'], ['data', 'Data'], ['mech', 'Mechanical'], ['marks', 'Findings'], ['crew', 'Engineers']] as const;
export type LayerId = (typeof LAYERS)[number][0];
export type Layers = Record<LayerId, boolean>;
export interface Layout { view: ViewId; t: number; yaw: number; side: boolean; sideW: number; tool: ToolId | null; toolH: number; talk: TalkId; talkW: number; layers: Layers; hide: string[]; only: string | null }
/** The conversation: closed, beside the table, or instead of it. */
export const TALKS = ['shut', 'open', 'full'] as const; export type TalkId = (typeof TALKS)[number];
export type Mode = 'living' | 'focus';
export const DEFAULT: Layout = { view: 'exploded', t: 1, yaw: 30, side: true, sideW: 312, tool: null, toolH: 250, talk: 'shut', talkW: 400, layers: { labels: true, notes: true, size: false, power: false, data: false, mech: false, marks: false, crew: true }, hide: [], only: null };
/** How lively the engineers are. "still" shows only where they are and how a job ended. */
export const PACES = [['stroll', 'Stroll about'], ['stay', 'Stay where they are'], ['still', 'Do not move at all']] as const;
export type Pace = (typeof PACES)[number][0];
const PACE = 'alchemax.pace';
export const readPace = (): Pace => { try { const v = localStorage.getItem(PACE); return PACES.find(([k]) => k === v)?.[0] ?? 'stroll'; } catch { return 'stroll'; } };
export const savePace = (p: Pace) => { try { localStorage.setItem(PACE, p); } catch { /* private mode */ } };
const KEY = 'alchemax.table'; const MODE = 'alchemax.mode';

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
export function clean(x: unknown): Layout {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return { view: VIEWS.some(([v]) => v === o.view) ? (o.view as ViewId) : DEFAULT.view, t: num(o.t, 0, 1, DEFAULT.t), yaw: num(o.yaw, 12, 62, DEFAULT.yaw), side: typeof o.side === 'boolean' ? o.side : DEFAULT.side, sideW: num(o.sideW, 260, 560, DEFAULT.sideW), tool: TOOLS.includes(o.tool as ToolId) ? (o.tool as ToolId) : null, toolH: num(o.toolH, 140, 620, DEFAULT.toolH), talk: TALKS.includes(o.talk as TalkId) ? (o.talk as TalkId) : DEFAULT.talk, talkW: num(o.talkW, 320, 720, DEFAULT.talkW), layers: Object.fromEntries(LAYERS.map(([k]) => { const v = (o.layers as Record<string, unknown> | undefined)?.[k]; return [k, typeof v === 'boolean' ? v : DEFAULT.layers[k]]; })) as Layers, hide: Array.isArray(o.hide) ? o.hide.filter((x): x is string => typeof x === 'string' && x.length < 40).slice(0, 200) : [], only: typeof o.only === 'string' ? o.only.slice(0, 40) : null };
}
const all = (): Record<string, unknown> => { try { const j: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return j && typeof j === 'object' && !Array.isArray(j) ? (j as Record<string, unknown>) : {}; } catch { return {}; } };
export const readLayout = (project: string): Layout => { const a = all(); return clean(Object.hasOwn(a, project) ? a[project] : null); };
export function saveLayout(project: string, l: Layout | null) { try { const a = Object.entries(all()).filter(([k]) => k !== project).slice(-40); if (l) a.push([project, l]); localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(a))); } catch { /* private mode: the layout lasts until the page closes */ } }
export const readMode = (): Mode => { try { return localStorage.getItem(MODE) === 'focus' ? 'focus' : 'living'; } catch { return 'living'; } };
export const saveMode = (m: Mode) => { try { localStorage.setItem(MODE, m); } catch { /* private mode */ } };
