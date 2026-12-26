import { useEffect, useState, type ReactNode } from 'react';
import { readCommand, type Command } from '../../core/command.ts';
import { api, post, type TaskRow } from '../api.ts';
import { FindingBody } from '../ui/Findings.tsx';
import { Budget } from '../ui/Budget.tsx';
import { A, Status, useBusy } from '../ui/kit.tsx';
import { Compare } from '../ui/PartFacts.tsx';
import type { ToolProps } from './Dock.tsx';
import { gapsOf } from './Inspector.tsx';
import { Source } from './Instruments.tsx';
import { job } from '../api.ts';

interface Said { state: 'asking' | 'done' | 'failed'; model: string; answer?: string; verify?: string[]; why?: string }
export interface Turn { id: number; text: string; about: string | null; cmd: Command; said: Said | null }
export interface LocalModel { name: string; size: string; chat: boolean }
export interface AskState { turns: Turn[]; ask: (text: string) => void; model: (id: number) => void; models: LocalModel[] | null; running: boolean; pick: string; setPick: (m: string) => void; load: () => void }

const context = (p: Pick<ToolProps, 'scene' | 'part' | 's'>) => { const x = p.scene.parts.find((q) => q.id === p.part); return x ? `${x.id} ${x.label}` : p.part === 'enclosure' ? 'the enclosure' : null; };
/** Questions and answers of this visit. Models are looked up only once somebody asks something. */
export function useAsk(p: Pick<ToolProps, 'scene' | 'part' | 's'>): AskState {
  const [turns, setTurns] = useState<Turn[]>([]); const [m, setM] = useState<{ running: boolean; models: LocalModel[] } | null>(null); const [want, setPick] = useState(''); const doc = p.s.v.project.doc; const chat = m?.models.filter((x) => x.chat) ?? null; const pick = chat?.find((x) => x.name === want)?.name ?? chat?.[0]?.name ?? '';
  const load = () => { if (!m) api<{ running: boolean; models: LocalModel[] }>('/models').then(setM).catch(() => setM({ running: false, models: [] })); };
  const say = (id: number, said: Said) => setTurns((l) => l.map((t) => (t.id === id ? { ...t, said } : t)));
  const run = async (t: Turn, model: string) => {
    say(t.id, { state: 'asking', model });
    try { const r = await post<TaskRow>('/ask', { projectId: p.s.v.project.id, model, question: `${t.about ? `About ${t.about}: ` : ''}${t.text}`.slice(0, 1500) }); if (r.status !== 'succeeded') throw new Error(r.summary ?? 'No answer'); const a = r.result as { answer: string; verify: string[]; model: string }; say(t.id, { state: 'done', model: a.model, answer: a.answer, verify: a.verify }); }
    catch (e) { say(t.id, { state: 'failed', model, why: (e as Error).message }); }
  };
  const ask = (text: string) => { const about = context(p); const t: Turn = { id: Date.now() + Math.random(), text, about, cmd: readCommand(text, doc, doc.parts.some((x) => x.ref === p.part) ? p.part : null, p.scene.parts.map((x) => ({ ref: x.id, label: x.label }))), said: null }; setTurns((l) => [t, ...l].slice(0, 12)); load(); };
  return { turns, ask, model: (id) => { const t = turns.find((x) => x.id === id); if (t && pick) void run(t, pick); }, models: chat, running: !!m?.running, pick, setPick, load };
}
export function AskBar({ state, about, project, onSent }: { state: AskState; about: string | null; project: string; onSent: () => void }) {
  const [q, setQ] = useState('');
  return <form className="askbar" role="search" aria-label="Ask about this project" onSubmit={(e) => { e.preventDefault(); if (q.trim().length < 3) return; state.ask(q.trim()); setQ(''); onSent(); }}><input aria-label={`Ask about ${about ?? project}`} maxLength={1200} placeholder={`Ask about ${about ?? project}`} value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn sm" disabled={q.trim().length < 3}>Ask</button></form>;
}
const STARTERS = ['Review this power architecture', 'Explain the unknown electrical constraints', 'What should I test before assembling this?', 'Help me design the enclosure'];
export function AskPanel({ state, ...p }: ToolProps & { state: AskState }) {
  useEffect(state.load, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { models } = state;
  return <div className="cols gearing"><div className="stack loose" aria-live="polite">{state.turns.length ? state.turns.map((t) => <article key={t.id} className="turn stack tight"><h3>{t.text}</h3>{t.about && <p className="small dim">Asked with {t.about} selected</p>}<Answer {...p} cmd={t.cmd} /><Model t={t} state={state} /></article>) : <div className="stack tight"><p className="soft">Ask in your own words. If the project itself can answer, the answer is calculated here without a model.</p><div className="row">{STARTERS.map((x) => <button key={x} className="btn sm" onClick={() => state.ask(x)}>{x}</button>)}</div></div>}</div>
    <div className="stack small"><h3>Model on this computer</h3>{!models ? <p className="soft">Looking for Ollama...</p> : !state.running ? <p className="soft">Ollama is not running. Calculated answers work without it.</p> : !models.length ? <p className="soft">Ollama has no chat model. ALCHEMAX never downloads one for you.</p> : <><label className="f">Model<select value={state.pick} onChange={(e) => state.setPick(e.target.value)}>{models.map((x) => <option key={x.name} value={x.name}>{x.name}, {x.size}</option>)}</select></label><Suggest id={p.s.v.project.id} slug={p.s.v.project.slug} model={state.pick} /></>}<p className="dim">Questions stay on this computer. Claude Code, Codex and OpenCode connect under <A to="/intelligence">Intelligence</A>.</p></div></div>;
}
function Suggest({ id, slug, model }: { id: string; slug: string; model: string }) { const [busy, run] = useBusy(); return <div className="row"><button className="btn sm" disabled={busy} onClick={() => run(async () => { await job(`/projects/${id}/propose`, { model, focus: '' }); })}>{busy ? 'Thinking...' : 'Suggest what is missing'}</button><A to={`/projects/${slug}/requirements`}>Review suggestions</A></div>; }
function Model({ t, state }: { t: Turn; state: AskState }) {
  const s = t.said; const auto = !t.cmd.topic && !!state.pick && !s; useEffect(() => { if (auto) state.model(t.id); }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return state.pick ? (t.cmd.topic ? <div><button className="btn sm" onClick={() => state.model(t.id)}>Ask {state.pick} as well</button></div> : null) : t.cmd.topic ? null : <p className="small soft">{state.models ? 'This question needs a language model, and none is available on this computer. ALCHEMAX can calculate answers about power, open questions, failures, tests, firmware, the enclosure and comparisons.' : 'Looking for a model...'}</p>;
  if (s.state === 'asking') return <p className="small soft" role="status">{s.model} is thinking. Nothing in the project changes.</p>;
  if (s.state === 'failed') return <div className="row small"><Status s="fail" label={`${s.model} gave no answer.`} /><span className="soft">{s.why}</span><button className="btn sm" onClick={() => state.model(t.id)}>Try again</button></div>;
  return <div className="said stack tight"><p className="source small"><strong>Suggested by {s.model}.</strong> Nobody has checked it. It changed nothing.</p><p style={{ whiteSpace: 'pre-wrap' }}>{s.answer}</p>{!!s.verify?.length && <div className="small"><strong>Check this yourself</strong><ul className="soft">{s.verify.map((v) => <li key={v}>{v}</li>)}</ul></div>}</div>;
}
const Do = ({ path, label }: { path: string; label: string }) => { const [busy, run] = useBusy(); return <button className="btn sm" disabled={busy} onClick={() => run(async () => { await job(path); })}>{busy ? 'Working...' : label}</button>; };
const More = ({ n }: { n: number }) => (n > 0 ? <p className="small dim">{n} more under Rules.</p> : null);

/** The part of an answer that comes from the project itself. */
function Answer({ cmd, s, scene, pick }: ToolProps & { cmd: Command }): ReactNode {
  const d = s.v.project.doc; const a = s.a; const id = s.v.project.id; const go = (r: string) => pick({ kind: 'part', id: r }); const all = a?.checks.findings ?? [];
  const list = (f: typeof all, n = 6) => <>{f.slice(0, n).map((x) => <details key={x.id} className="find"><summary><Status s={x.severity} label="" /><span>{x.title}</span></summary><FindingBody f={x} />{x.refs[0] && <button className="btn sm" onClick={() => go(x.refs[0]!)}>Show {x.refs[0]}</button>}</details>)}<More n={f.length - n} /></>;
  if (!cmd.topic) return null; if (!a) return <p className="soft">Calculating...</p>;
  switch (cmd.topic) {
    case 'power': { const f = all.filter((x) => /^(power|supply|regulator|net\.short|ground)/.test(x.rule) && x.severity !== 'info'); return <><Source kind="Calculated">From the project as it is now. Not stored and not measured.</Source><div className="spread"><Budget rails={a.rails} /></div>{f.length ? list(f) : <p className="small">No power rule found a problem. That is not proof that it works.</p>}<div className="row"><Do path={`/projects/${id}/budget`} label="Record the budget as evidence" /></div></>; }
    case 'unknown': { const f = all.filter((x) => x.severity === 'unknown'); return <><Source kind="Calculated">{f.length} rule{f.length === 1 ? '' : 's'} could not decide, because a figure is missing. {d.unknowns.length} open question{d.unknowns.length === 1 ? ' is' : 's are'} written down.</Source>{list(f)}{d.unknowns.length > 0 && <ul className="small stack tight">{d.unknowns.slice(0, 8).map((u) => <li key={u.id}><button className="link" onClick={() => pick({ kind: 'unknown', id: u.id })}>{u.text}</button></li>)}</ul>}</>; }
    case 'failure': { const f = all.filter((x) => x.severity === 'error'); const bad = s.v.evidence.filter((e) => e.outcome === 'fail').slice(0, 4); return <><Source kind="Calculated">{f.length ? `${f.length} rule${f.length === 1 ? ' is' : 's are'} broken in the current design.` : 'No rule is broken in the current design.'}</Source>{list(f)}{bad.length ? <><Source kind="Recorded">Failed runs in this project.</Source><ul className="small stack tight">{bad.map((e) => <li key={e.id}><strong>{e.title}</strong>, {e.tool}: {e.summary || 'open the evidence for details'}</li>)}</ul></> : <p className="small soft">No failed run is recorded.</p>}</>; }
    case 'test': { const open = d.checks.filter((c) => c.status === 'pending' || c.status === 'fail'); return <><Source kind="Recorded">{open.length} check{open.length === 1 ? '' : 's'} in this project {open.length === 1 ? 'is' : 'are'} still open. {s.v.measurements.filter((m) => m.confirmed).length} readings were confirmed by you.</Source>{open.length > 0 && <ol className="small stack tight">{open.slice(0, 12).map((c) => <li key={c.id}>{c.text}{c.expected && <span className="soft"> Expect: {c.expected}</span>}</li>)}</ol>}{a.checks.counts.error > 0 && <p className="small"><Status s="error" label={`Clear the ${a.checks.counts.error} rule error${a.checks.counts.error === 1 ? '' : 's'} first.`} /></p>}<div className="row"><A to={`/projects/${s.v.project.slug}/checks`} className="btn sm">Open the checklist</A></div></>; }
    case 'enclosure': { const e = d.enclosure; const no = scene.parts.filter((x) => !x.real); return e ? <><Source kind="Your design">Inside {e.inner.l} × {e.inner.w} × {e.inner.h} mm, wall {e.wall} mm, {e.boards.length} board{e.boards.length === 1 ? '' : 's'} and {e.cutouts.length} opening{e.cutouts.length === 1 ? '' : 's'} placed.</Source><ul className="small stack tight">{e.fitGapBasis !== 'user' && e.fitGapBasis !== 'verified' && <li>The {e.fitGap} mm fit gap is a guess. Print a small test piece to find the right one for your printer.</li>}{no.length > 0 && <li>No published size: {no.map((x) => x.id).join(', ')}. Measure {no.length === 1 ? 'it' : 'them'} first.</li>}<li>Measure every board and connector before printing. Published outlines leave out plugs and cables.</li></ul><div className="row"><Do path={`/projects/${id}/enclosure`} label="Build the model" /><A to="/fabrication" className="btn sm">Edit the design</A></div></> : <><p className="small">This project has no enclosure. Fabrication starts one from the parts you have.</p><div className="row"><A to="/fabrication" className="btn sm">Design an enclosure</A></div></>; }
    case 'firmware': return <><p className="small">ALCHEMAX can write a starting project whose pin names come from your {d.connections.length} stored connections. That is a template, not the work of a model, and it never overwrites a file you changed.</p><div className="row"><A to="/firmware" className="btn sm">Open Firmware</A></div></>;
    case 'compare': { const [x, y] = cmd.refs.map((r) => s.spec(d.parts.find((p) => p.ref === r)?.componentId)); const got = [x, y].filter((q): q is NonNullable<typeof q> => !!q); return got.length === 2 && got[0] !== got[1] ? <><Source kind="Documented">{cmd.refs.slice(0, 2).join(' and ')}, from the catalogue. Empty cells are not documented.</Source><Compare parts={got} /></> : <p className="small">{got.length === 2 ? 'Both are the same catalogue part, so there is nothing to compare.' : 'Name two parts of this project, for example U1 and U2, or pick one on the table and name the other.'}</p>; }
    case 'part': return <>{cmd.refs.slice(0, 2).map((r) => { const p = d.parts.find((q) => q.ref === r)!; const spec = s.spec(p.componentId); const f = all.filter((q) => q.refs.includes(r)); const g = gapsOf(p, spec); return <div key={r} className="stack tight"><Source kind="Documented">{r}, {p.name}.</Source>{spec && <p className="small">{spec.summary}</p>}{f.length > 0 && list(f, 4)}{g.length > 0 && <p className="small soft">Not documented: {g.map((q) => q.what.toLowerCase()).join(', ')}.</p>}<div className="row"><button className="btn sm" onClick={() => go(r)}>Show {r}</button></div></div>; })}</>;
  }
}
export { context };
