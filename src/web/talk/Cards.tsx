import { decision } from '../../core/proposal.ts';
import { useId, useState, type ReactNode } from 'react';
import { CLASSES, RUN_NAMES } from '../../core/plan.ts';
import type { Act, Block, Button, Cell } from '../../core/talk.ts';
import type { RunRow } from '../../server/orchestrator.ts';
import type { ProjectView } from '../api.ts';
import { lookFor } from '../errand.ts';
import { BasisTag, Ext, Status } from '../ui/kit.tsx';
import { DraftCard } from './Draft.tsx';
import { MemoryCard } from './Memory.tsx';
import { OfferCard, TaskView } from './Tasks.tsx';
import { Plot } from '../ui/Plot.tsx';
import { Review } from '../ui/Proposals.tsx';

export interface CardProps { v: ProjectView | null; thread: string | null; /** Only the newest answer takes answers and presses. */ last: boolean; busy: boolean; onSay: (text: string) => void; onAct: (a: Act) => void; onPart: (ref: string) => void; onEvidence: (id: string) => void }
const Src = ({ c }: { c: Cell }) => <>{c.v}{c.basis && <> <BasisTag b={c.basis} short /></>}{c.src && /^https?:/.test(c.src) && <> <span className="small"><Ext href={c.src}>Source</Ext></span></>}</>;
const More = ({ n, note }: { n?: number | undefined; note?: string | undefined }) => <>{!!n && <p className="small dim">{n} more are not shown here.</p>}{note && <p className="small dim">{note}</p>}</>;
const Ref = ({ r, p }: { r: string; p: CardProps }) => (p.v?.project.doc.parts.some((x) => x.ref === r) ? <button className="link small" onClick={() => p.onPart(r)}>Show {r}</button> : null);
const FIT = { over: ['error', 'Too much'], open: ['unknown', 'Not all known'], fits: ['pass', 'Known loads fit'], empty: ['pending', 'Nothing on it'] } as const;

/** The exact words of a search, to be read and changed before they go out. */
function TermsCard({ words, to, p }: { words: string; to: string[]; p: CardProps }) {
  const [t, set] = useState(words); const id = useId(); if (!p.last) return <p className="small soft">Nothing was sent from here. The words would have been: {words}</p>;
  return <form className="card terms" aria-label="Search outside this computer" onSubmit={(e) => { e.preventDefault(); p.onAct({ act: 'web', words: t.trim() }); }}><p>Nothing has been sent to a search service. If you want to look further, these words go out and nothing else.</p><label className="small" htmlFor={id}>Words that go out</label>
    <div className="row"><input id={id} className="grow" value={t} maxLength={100} onChange={(e) => set(e.target.value)} /><button className="btn sm go" disabled={p.busy || t.trim().length < 2}>Search the web for this</button></div><p className="small soft">They go to {to.join(', ')}. Change them as you like. Leave out names of people and private numbers.</p></form>;
}

export function Card({ b, p }: { b: Block; p: CardProps }): ReactNode {
  switch (b.t) {
    case 'say': return b.model ? <div className="said stack tight"><p className="source small"><strong>Suggested by {b.model}.</strong> Nobody has checked it. It changed nothing.</p><p style={{ whiteSpace: 'pre-wrap' }}>{b.text}</p>{!!b.verify?.length && <div className="small"><strong>Check this yourself</strong><ul className="soft">{b.verify.map((x) => <li key={x}>{x}</li>)}</ul></div>}</div> : <p style={{ whiteSpace: 'pre-wrap' }}>{b.text}</p>;
    case 'facts': return <section className="card"><h3>{b.title}</h3><dl className="facts">{b.rows.map((r) => <div key={r.k}><dt>{r.k}</dt><dd><Src c={r} />{r.how && <span className="small soft how">{r.how}</span>}</dd></div>)}</dl><More note={b.note} />{b.ref && <Ref r={b.ref} p={p} />}</section>;
    case 'plot': return <section className="card stack tight" aria-label={b.title}><h3>{b.title}</h3><Plot r={{ ...b.r, table: [], explain: '', assumptions: [] }} /><More note={b.note} /></section>;
    case 'table': return <section className="card"><h3>{b.title}</h3><div className="scroll" tabIndex={0} role="region" aria-label={b.title}><table><thead><tr><th><span className="sr">Value</span></th>{b.cols.map((c, i) => <th key={i}>{c}</th>)}</tr></thead><tbody>{b.rows.map((r) => <tr key={r.name}><th scope="row">{r.name}</th>{r.cells.map((c, i) => <td key={i}><Src c={c} /></td>)}</tr>)}</tbody></table></div><More note={b.note} /></section>;
    case 'rails': return <section className="card"><h3>{b.title}</h3><ul className="stack">{b.rails.map((r) => <li key={r.name} className="stack tight"><div className="row"><strong className="grow">{r.name}{r.volts && !r.name.includes(r.volts) ? <span className="soft">, {r.volts}</span> : null}</strong><Status s={FIT[r.fit][0]} label={FIT[r.fit][1]} /></div>{r.error ? <p className="small t-error">{r.error}</p> : <>{r.share !== null && <div className="meter" data-over={r.fit === 'over' ? 2 : undefined} role="img" aria-label={`Known peak loads take ${r.share} percent of the limit`}><i style={{ width: `${Math.min(100, r.share)}%` }} /></div>}<p className="small soft">Typical {r.typ}. Peak {r.peak}. Limit {r.limit}.</p>{r.open.length > 0 && <p className="small">Not known: {r.open.join(', ')}.</p>}</>}</li>)}</ul><More note={b.note} /></section>;
    case 'findings': return <section className="card"><h3>{b.title}</h3>{b.items.map((f) => <details key={f.id} className="find"><summary><Status s={f.severity} label="" /><span>{f.title}</span></summary><div className="stack tight small"><p>{f.explain}</p>{f.action && <p><strong>What to do: </strong>{f.action}</p>}<div className="row">{f.refs.slice(0, 4).map((r) => <Ref key={r} r={r} p={p} />)}{p.last && <button className="link" disabled={p.busy} onClick={() => p.onSay(`Explain the finding "${f.title.replace(/[";\n]+/g, ' ')}"`)}>Explain it</button>}</div></div></details>)}<More n={b.more} note={b.note} /></section>;
    case 'list': { const L = b.ordered ? 'ol' : 'ul'; return <section className="card"><h3>{b.title}</h3><L className={`marks${b.ordered ? ' ordered' : ''}`}>{b.items.map((x, i) => <li key={i} data-tone={x.tone}>{x.text}{x.note && <span className="small soft"> {x.note}</span>} {x.ref && <Ref r={x.ref} p={p} />}{x.evidence && <button className="link small" onClick={() => p.onEvidence(x.evidence!)}>Open it</button>}</li>)}</L><More n={b.more} note={b.note} /></section>; }
    case 'ideas': return <ul className="ideas">{b.items.map((x) => <li key={x.id} className="card"><h3>{x.title}</h3><p>{x.does}</p><p className="small soft">{x.why}</p>
      <dl className="facts small"><div><dt>You have</dt><dd>{x.have.length ? x.have.map((h) => `${h.by} for ${h.what}`).join(', ') : 'Nothing of it that I know of'}</dd></div><div><dt>Still needed</dt><dd>{x.more.length ? x.more.join(', ') : 'Nothing else'}</dd></div><div><dt>Level</dt><dd>{x.level}</dd></div><div><dt>First try</dt><dd>{x.first}</dd></div></dl>
      <details className="small"><summary>Skills, limits and open points</summary><div className="stack tight">{([['Skills', x.skills], ['Limits', x.limits], ['Not known yet', x.unknown], ['Could be added', x.optional]] as const).filter(([, l]) => l.length).map(([n, l]) => <p key={n}><strong>{n}: </strong>{l.join('. ').replace(/\.\./g, '.')}</p>)}</div></details>
      {p.last && <div className="row acts"><button className="btn sm" disabled={p.busy} onClick={() => p.onSay(x.text)}>Draft this<span className="sr">: {x.title}</span></button></div>}</li>)}</ul>;
    case 'changes': return <section className="card" role="region" aria-label={b.title}><h3>{b.title}</h3><table className="swap-t then-t"><thead><tr><th>What</th><th>Now</th><th>With it</th></tr></thead><tbody>{b.rows.map((r, i) => <tr key={i}><th scope="row">{r.title}</th><td className="soft">{r.was}</td><td><ins className={r.tone === 'better' ? 't-pass' : r.tone === 'worse' ? 't-warning' : ''}>{r.now}</ins></td></tr>)}</tbody></table><More n={b.more} note={b.note} /></section>;
    case 'hits': return <section className="card"><h3>{b.title}</h3><ul className="list small">{b.items.map((h) => <li key={h.url}><Ext href={h.url}>{h.title}</Ext><div className="dim">{h.site}, {h.by}{h.exact ? '. The name fits exactly' : ''}</div></li>)}</ul><More note={b.note} />{b.words && <div className="row"><button className="btn sm" onClick={() => lookFor(b.words)}>Read one and check it</button></div>}</section>;
    case 'proposal': { const x = p.v?.proposals.find((q) => q.id === b.id); if (!p.v || !x) return <p className="small soft">{b.title}</p>; if (x.withdrawn) return <section className="card"><h3>{x.title}</h3><p className="small soft">The program that made this has {x.replacedBy ? 'replaced it with another version' : 'taken it back'}.</p></section>; const done = x.items.every((i) => decision(x, i.id)); return done ? <section className="card"><h3>{x.title}</h3><p className="row small"><Status s={Object.values(x.decisions).includes('accepted') ? 'pass' : 'skipped'} label={`${Object.values(x.decisions).filter((d) => d === 'accepted').length} of ${x.items.length} accepted`} /></p></section> : <section className="card" aria-label="Change for your decision">{Object.keys(x.outdated).length > 0 && <div className="note small old"><p><strong>The design has changed since this was worked out.</strong> {Object.keys(x.outdated).length} of its {x.items.length} items rest on something that is different now, so they cannot be accepted.</p>{b.again && <div className="row"><button className="btn sm" disabled={p.busy} onClick={() => p.onSay(b.again!)}>Work it out again</button></div>}</div>}<Review v={p.v} p={x} onPart={p.onPart} told /></section>; }
    case 'draft': return <DraftCard id={b.id} busy={p.busy} />;
    case 'handoff': return <OfferCard client={b.client} words={b.words} project={p.v?.project ?? null} thread={p.thread} last={p.last && !p.busy} />;
    case 'task': return <TaskView id={b.id} slug={p.v?.project.slug ?? null} />;
    case 'memory': return <MemoryCard project={p.v?.project.id ?? null} />;
    case 'ask': return <section className="card"><p><strong>{b.text}</strong></p>{b.options.length > 0 && <ul className="choices">{b.options.map((o) => <li key={o.id}><button disabled={!p.last || p.busy} onClick={() => p.onSay(o.name)}>{o.name}{o.note && <span className="small soft">{o.note}</span>}</button></li>)}</ul>}</section>;
    case 'terms': return <TermsCard words={b.words} to={b.to} p={p} />;
    case 'do': return <div className="row acts">{b.buttons.map((x: Button) => <button key={x.label} className={`btn sm${x.main ? ' go' : ''}`} disabled={p.busy || (!p.last && x.do.act !== 'say' && x.do.act !== 'open' && x.do.act !== 'part' && x.do.act !== 'go')} onClick={() => (x.do.act === 'say' ? p.onSay(x.do.text) : p.onAct(x.do))}>{x.label}</button>)}</div>;
    default: return null;
  }
}
const secs = (ms: number) => (ms < 950 ? 'under a second' : `${(ms / 1000).toFixed(ms < 9500 ? 1 : 0)} s`); const MARK = { waiting: 'queued', running: 'running', done: 'pass', failed: 'fail', skipped: 'skipped', cancelled: 'cancelled' } as const;
/** What really ran for an answer: every tool, how it ended and what it left behind. */
export function Work({ r, says, onEvidence }: { r: RunRow; says: string; onEvidence: (id: string) => void }) {
  const live = r.status === 'running'; const [open, set] = useState(false); const show = live || open; const bad = r.status !== 'done' && !live; const ms = r.steps.reduce((n, s) => n + s.ms, 0);
  return <div className="work small" data-state={r.status}><p role={live ? 'status' : undefined}>{says && <span className="soft">{says}. </span>}{live ? 'Working on it' : <button className="link quiet" aria-expanded={open} onClick={() => set(!open)}>{bad ? `${RUN_NAMES[r.status]}, ` : ''}{r.steps.length} {r.steps.length === 1 ? 'step' : 'steps'}, {secs(ms)}</button>}</p>
    {show && <ol>{r.steps.map((s) => <li key={s.id}><Status s={MARK[s.state]} label="" /><span>{s.title}<span className="dim">. {CLASSES[s.class].name} with {s.tool}{s.state === 'done' ? `, ${secs(s.ms)}` : ''}{s.tries > 1 ? `, ${s.tries} attempts` : ''}</span>{s.says && <span className={s.state === 'failed' ? 't-error' : 'soft'}> {s.says}</span>}{s.evidence.map((e) => <button key={e} className="link" onClick={() => onEvidence(e)}> Open the evidence</button>)}</span></li>)}</ol>}
    {bad && r.says && <p className="t-warning">{r.says}</p>}</div>;
}
