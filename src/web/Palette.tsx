import { useEffect, useMemo, useRef, useState } from 'react';
import { TOPICS } from '../core/learn.ts';
import { free, type OwnedRow } from '../core/owned.ts';
import { rank, wishes, type Entry } from '../core/wish.ts';
import { api, appState, catalog, go, job, post, setCurrent, toast, useBox, useProject } from './api.ts';
import { fulfil, lookFor } from './errand.ts';
import { VIEWS } from './table/layout.ts';
import { TOOLS } from './table/names.ts';
import { useReadiness } from './ui/NextSteps.tsx';
import { useAnalysis } from './ui/useAnalysis.ts';
import { DETAILS, follow, setDetail, visit } from './visit.ts';

/** Pages first, because some views of the table share their names. Then things of the open project, before the library and the guide. */
const NEAR: Record<string, number> = { Part: 3, Instrument: 3, View: 3, Page: 4, Section: 2, Action: 1 };
interface Item extends Entry { run: () => void }
const TOOL_WORDS: Partial<Record<string, string>> = { power: 'budget current consumption watt', volts: 'voltage nets', rules: 'errors warnings findings check erc', pins: 'gpio pins', datasheet: 'specifications documents ratings', parts: 'components library alternatives', size: 'mechanical outline mm', scope: 'oscilloscope signal', waves: 'spice simulation', compiler: 'build firmware', serial: 'uart port monitor', build: 'assembly steps bench', readings: 'measurement meter', notes: 'notebook', compare: 'revisions difference', activity: 'log events history' };
const SECTIONS: [string, string, string][] = [['requirements', 'Requirements', 'needs goals unknowns questions'], ['architecture', 'Architecture', 'blocks map'], ['parts', 'Parts and power', 'bom rails list price'], ['sourcing', 'Sourcing', 'buy order shop'], ['size', 'Size', 'envelope dimensions'], ['risks', 'Risks', 'safety danger'], ['checks', 'Checks', 'verification tests'], ['assembly', 'Assembly', 'steps'], ['proposals', 'Proposals', 'suggestions'], ['notebook', 'Notebook', 'notes'], ['history', 'History', 'revisions files artifacts']];

/** One place to find anything by name and to say what you want to do. Everything here works from the keyboard. */
export function Palette({ onClose, projectId, nav, onGuide }: { onClose: () => void; projectId: string | null; nav: [string, string][]; onGuide: (q: string) => void }) {
  const s = useBox(appState)!; const c = useBox(catalog); const { view: v } = useProject(projectId ?? '-'); const ready = useReadiness(v); const an = useAnalysis(projectId ?? '-', v?.project.version); const [q, setQ] = useState(''); const [i, setI] = useState(0); const ref = useRef<HTMLDialogElement>(null); const [mine, setMine] = useState<OwnedRow[]>([]); const [docs, setDocs] = useState<{ id: string; name: string; status: string }[]>([]);
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); void api<{ items: OwnedRow[] }>('/owned').then((r) => setMine(r.items)).catch(() => {}); void api<{ dossiers: { id: string; name: string; status: string }[] }>('/research').then((r) => setDocs(r.dossiers)).catch(() => {}); }, []);
  const p = v?.project ?? null; const name = p?.doc.name.replace(/ —.*/, '') ?? '';
  const all = useMemo<Item[]>(() => {
    const out: Item[] = []; const add = (id: string, label: string, hint: string, run: () => void, more = '') => out.push({ id, label, hint, run, ...(more ? { more } : {}), ...(NEAR[hint.split(' ')[0]!] ? { boost: NEAR[hint.split(' ')[0]!]! } : {}) });
    for (const [to, l] of nav) add(`page${to}`, l, 'Page', () => go(to));
    add('own', 'What you own', 'Page', () => go('/components/owned'), 'inventory shelf drawer stock'); add('builds', 'What you can build', 'Page', () => go('/components/owned/builds'), 'parts owned'); add('reviews', 'Components under review', 'Page', () => go('/components/reviews'), 'datasheet research'); add('sources', 'Sources of component data', 'Page', () => go('/components/sources'), 'providers network web search');
    add('new', 'Start a new project', 'Action', () => go('/studio'), 'create invention idea'); add('backup', 'Back up everything', 'Action', () => void post<{ projects: number }>('/backups').then((r) => toast(`Backed up ${r.projects} ${r.projects === 1 ? 'project' : 'projects'}.`, 'good')).catch(() => toast('The backup failed. Try it under Settings.', 'bad')), 'save copy'); for (const [k, n] of DETAILS) add(`d${k}`, `Show the ${n.toLowerCase()} level`, 'Action', () => setDetail(k), 'instruments simple expert');
    if (p) {
      add('validate', 'Run the electrical checks', 'Action', () => void job(`/projects/${p.id}/validate`), 'validate rules erc'); add('budget', 'Work out the power budget', 'Action', () => void job(`/projects/${p.id}/budget`), 'current'); add('case', 'Build the enclosure model', 'Action', () => void job(`/projects/${p.id}/enclosure`), 'stl case'); add('measure', 'Record a measurement', 'Action', () => visit(p, { tool: 'readings', then: 'measure' }), 'reading meter'); add('swap', 'Replace a part', 'Action', () => go('/components/replace'), 'swap alternative');
      for (const x of p.doc.parts) if (x.status !== 'rejected') add(`p${x.ref}`, `${x.ref}, ${x.name}`, `Part of ${name}`, () => visit(p, { part: x.ref }), x.role);
      for (const [k, n] of VIEWS) add(`v${k}`, n, 'View of the table', () => visit(p, { view: k })); for (const [k, n] of TOOLS) add(`t${k}`, n, 'Instrument', () => visit(p, { tool: k }), TOOL_WORDS[k]);
      for (const [k, n, more] of SECTIONS) add(`s${k}`, n, 'Section of the project', () => follow(p, { tab: k }), more);
      for (const f of an?.checks.findings ?? []) add(`f${f.id}`, f.title, 'Finding', () => visit(p, { tool: 'rules', ...(f.refs[0] ? { part: f.refs[0] } : {}) }), `${f.severity} ${f.refs.join(' ')}`);
      for (const m of v?.measurements ?? []) if (!m.withdrawn) add(`m${m.id}`, m.name, 'Reading', () => visit(p, { tool: 'readings', ...(m.component ? { part: m.component } : {}) }), `${m.value ?? m.text ?? ''} ${m.unit} ${m.component ?? ''}`);
      for (const x of v?.proposals ?? []) add(`q${x.id}`, x.title, 'Proposal', () => visit(p, { tool: 'proposals' }), x.status); for (const u of p.doc.unknowns) add(`u${u.id}`, u.text, 'Open question', () => follow(p, { tab: 'requirements' })); for (const n of p.doc.annotations) add(`n${n.id}`, n.text, 'Note', () => visit(p, n.on === 'part' && n.target ? { part: n.target } : { tool: 'notes' }));
      for (const e of (v?.evidence ?? []).slice(0, 40)) add(`e${e.id}`, e.title, 'Evidence', () => follow(p, { tab: '' }), `${e.kind} ${e.summary}`);
    }
    for (const x of s.projects) add(`j${x.id}`, x.name, 'Project', () => { setCurrent(x.id); go(`/projects/${x.slug}`); }); for (const x of mine) add(`o${x.id}`, x.doc.name, 'Part you own', () => go(`/components/owned/${x.id}`), `${free(x.doc)} free ${x.doc.place ?? ''}`); for (const x of docs) add(`r${x.id}`, x.name, x.status === 'saved' ? 'Documents read' : 'Under review', () => go(`/components/review/${x.id}`), 'datasheet research');
    for (const x of c?.parts ?? []) add(`c${x.id}`, x.name, 'Component', () => go(`/components/${x.id}`), `${x.manufacturer} ${x.mpn} ${x.family}`); for (const t of TOPICS) add(`g${t.id}`, t.title, 'Guide', () => onGuide(t.title), t.group);
    return out;
  }, [s.projects, c, p, v, an, mine, docs, nav, name, onGuide]);
  const items = useMemo<(Item & { task?: boolean })[]>(() => {
    const t = q.trim(); if (!t) return [...(p && ready ? ready.next.slice(0, 3).map((x) => ({ id: `next${x.id}`, label: x.title, hint: 'What to do next', run: () => follow(p, x.at), task: true })) : []), ...all.filter((x) => x.hint === 'Page').slice(0, 10)];
    const w = wishes(t, { doc: p?.doc ?? null, parts: c?.parts ?? [] }).map((x) => ({ id: `w${x.id}`, label: x.label, hint: x.hint, run: () => fulfil(x.do, p), task: true })); const hits = rank(t, all, w.length ? 6 : 12);
    const more: Item[] = t.length > 2 ? [{ id: 'find', label: `Look for “${t}” among components`, hint: 'Library, makers and shops', run: () => lookFor(t) }, ...(p ? [{ id: 'ask', label: `Ask about ${name}: “${t}”`, hint: 'Calculated, or a model on this computer', run: () => visit(p, { then: 'ask', text: t }) }] : [])] : []; return [...w, ...hits, ...more.filter((x) => x.id !== 'find' || !w.length)];
  }, [q, all, p, ready, c, name]);
  const run = (n: number) => { const x = items[n]; if (x) { onClose(); x.run(); } }; const move = (n: number) => { setI(n); document.getElementById(`pal-${n}`)?.scrollIntoView({ block: 'nearest' }); };
  return <dialog ref={ref} className="palette" aria-label="Search and commands" onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}><input autoFocus role="combobox" aria-expanded="true" aria-controls="pal" aria-activedescendant={items[i] ? `pal-${i}` : undefined} aria-label="Search everything, or say what you want to do" placeholder="Search, or say what you want to do" value={q} maxLength={400} onChange={(e) => { setQ(e.target.value); setI(0); }} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); move((i + 1) % Math.max(1, items.length)); } if (e.key === 'ArrowUp') { e.preventDefault(); move((i - 1 + items.length) % Math.max(1, items.length)); } if (e.key === 'Enter') { e.preventDefault(); run(i); } }} />
    <ul id="pal" role="listbox" aria-label="Results">{items.map((x, n) => <li key={x.id} id={`pal-${n}`} role="option" aria-selected={n === i} data-task={x.task ? '' : undefined} onPointerMove={() => setI(n)} onClick={() => run(n)}><span className="grow">{x.label}</span><span className="dim small">{x.hint}</span></li>)}</ul>{!q && <p className="small dim" style={{ padding: '4px 18px 14px' }}>For example: I own a Raspberry Pi 3. Can I use it instead of the Pi 5?</p>}</dialog>;
}
