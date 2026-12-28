import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EXAMPLES, OF_A_PROJECT } from '../../core/planner.ts';
import type { ProjectDoc } from '../../core/project.ts';
import { starters } from '../../core/starters.ts';
import { standing, termsFirst, type Act } from '../../core/talk.ts';
import { appState, useBox, type ProjectView } from '../api.ts';
import { when } from '../ui/kit.tsx';
import type { Mind } from '../../server/talk.ts';
import type { Where } from '../visit.ts';
import { Card, Work, type CardProps } from './Cards.tsx';
import { Reader } from './Tasks.tsx';
import { bring, cancel, choose, draftOf, forget, fresh, inWindow, letGo, loadRoom, perform, press, say, useRoom } from './store.ts';

interface Base { project: Where | null; /** The part that is picked on the table. */ part: string | null; about: string | null }
/** Set when the panel opens because somebody has just sent something, so that the keyboard stays in the line. */
let carry = false;
/** One line that is always there. What is typed can be a question, an idea or a change. */
export function Composer({ project, part, about, onSent, onUnpick, busy = false, big = false }: Base & { onSent?: () => void; onUnpick?: () => void; busy?: boolean; big?: boolean }) {
  const box = draftOf(project?.id ?? ''); const q = useBox(box); const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const t = ref.current!; if (bring(project?.id ?? '') && (document.activeElement === document.body || !document.activeElement)) { t.focus(); requestAnimationFrame(() => { if (document.activeElement === t) t.setSelectionRange(t.value.length, t.value.length); }); } }, [project?.id]);
  useLayoutEffect(() => { const t = ref.current!; t.style.height = '0'; t.style.height = `${Math.min(big ? 168 : 74, Math.max(34, t.scrollHeight + 2))}px`; }, [q, big]);
  useEffect(() => { if (big && carry) { carry = false; ref.current?.focus(); } }, [big]);
  const send = async () => { const t = q.trim(); if (!t || busy) return; /* Cleared at once, so that what is typed next is never lost to a late confirmation. */ box.set(''); if (onSent) { carry = true; onSent(); } if (!(await say(project, t, part)) && !box.v.trim()) box.set(t); };
  const name = project ? `Ask about ${about ?? 'this project'}, or say what to change` : 'Describe what you want to build, or ask something';
  return <form className={`composer${big ? ' big' : ''}`} aria-label="Conversation" onSubmit={(e) => { e.preventDefault(); void send(); }}>
    {big && about && <p className="chip small"><span>About {about}</span>{onUnpick && <button type="button" className="link" onClick={onUnpick}>Not about this</button>}</p>}
    <textarea ref={ref} id="ask" rows={1} aria-label={name} placeholder={name} maxLength={2000} value={q} onChange={(e) => box.set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } if (e.key === 'Escape') e.currentTarget.blur(); }} />
    {busy ? <button type="button" className="btn sm" onClick={() => void cancel(project?.id ?? null)}>Stop</button> : <button className="btn sm go" disabled={!q.trim()}>Send</button>}</form>;
}

export function Talk({ project, part, about, v, full, onFull, onHide, onPart, onEvidence, onUnpick }: Base & { v: ProjectView | null; full: boolean; onFull?: (on: boolean) => void; onHide?: () => void; onPart: (ref: string) => void; onEvidence: (id: string) => void; onUnpick?: () => void }) {
  const id = project?.id ?? null; const room = useRoom(id); const t = room.view; const general = useBox(appState)?.settings.reader ?? 'auto'; const [menu, setMenu] = useState(false); const log = useRef<HTMLDivElement>(null); const msgs = termsFirst(t?.messages ?? []); const asked = msgs.filter((m) => m.role === 'owner').at(-1)?.id; const busy = !!t?.busy; const tail = msgs.at(-1);
  // The newest question moves to the top, so that its answer is read from the start.
  useEffect(() => { const box = log.current; const el = asked ? box?.querySelector<HTMLElement>(`[data-id="${asked}"]`) : null; if (box && el) box.scrollTop = el.offsetTop - box.offsetTop - 8; }, [asked, tail?.id, busy, full]);
  const speak = (text: string) => void say(project, text, part, true); const act = (m: string) => (a: Act) => { if (inWindow(a)) perform(a, project); else void press(project, m, a); };
  const card = (m: string, last: boolean): CardProps => ({ v, thread: t?.thread.id ?? null, last, busy, onSay: speak, onAct: act(m), onPart, onEvidence });
  return <section className="talk" aria-label="Conversation" data-full={full ? '' : undefined} data-empty={room.loaded && !msgs.length ? '' : undefined}>
    <header className="row"><h2 className="grow">Conversation</h2><button className="btn plain sm" disabled={busy || !msgs.length} onClick={() => void fresh(id)}>New</button>
      {room.list.some((x) => x.messages > 0) && <div className="menu" onKeyDown={(e) => { if (e.key === 'Escape') setMenu(false); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false); }}><button className="btn plain sm" aria-expanded={menu} onClick={() => setMenu(!menu)}>Earlier</button>{menu && <div className="pop picks older">{room.list.filter((x) => x.messages > 0).map((x) => <button key={x.id} aria-pressed={x.id === t?.thread.id} onClick={() => { setMenu(false); void loadRoom(id, x.id); }}>{x.title}<span className="small dim">{when(x.updated)}</span></button>)}{t && msgs.length > 0 && <button className="t-error" disabled={busy} onClick={() => { if (confirm('Delete this conversation? The project and its proposals stay.')) { setMenu(false); void forget(id, t.thread.id); } }}>Delete this conversation</button>}</div>}</div>}
      {onFull && <button className="btn plain sm" aria-pressed={full} onClick={() => onFull(!full)}>{full ? 'Beside the table' : 'Wide'}</button>}{onHide && <button className="btn plain sm" onClick={onHide}>Hide</button>}</header>
    <div className="talk-log" ref={log} role="log" aria-label="Messages" tabIndex={0}>{!room.loaded ? <p className="soft">Loading...</p> : !msgs.length ? <Start doc={v?.project.doc ?? null} open={!!project} waiting={v?.proposals.find((x) => !x.closed)?.id ?? null} onSay={speak} /> : msgs.map((m, i) => m.role === 'owner' ? <div key={m.id} className="asked row"><h3 data-id={m.id} className="mine grow">{m.text}</h3>{m.id === asked && !busy && <button className="link small" onClick={() => { draftOf(id ?? '').set(m.text); document.getElementById('ask')?.focus(); }}>Change it</button>}</div> : <article key={m.id} className="answer stack">{(() => { const run = m.runId ? t!.runs.find((r) => r.id === m.runId) : undefined; const last = i === msgs.length - 1; return <>{run ? <Work r={run} says={m.text} onEvidence={onEvidence} /> : m.text && <p className="soft small">{m.text}.</p>}{m.blocks.map((b, k) => <Card key={k} b={b} p={card(m.id, last)} />)}{/* Once for every request, below everything that answered it. */ project && (last ? !busy : msgs[i + 1]!.role === 'owner') && (() => { const from = msgs.slice(0, i).findLastIndex((x) => x.role === 'owner') + 1; const all = msgs.slice(from, i + 1).flatMap((x) => x.blocks); return all.length > 0 && <p className="small dim standing">{standing(all)}</p>; })()}{last && !busy && run && (run.status === 'failed' || run.status === 'cancelled') && asked && <div className="row"><button className="btn sm" onClick={() => speak(msgs.find((x) => x.id === asked)!.text)}>Ask again</button><span className="small soft">{run.status === 'cancelled' ? 'You stopped this. Nothing was changed.' : 'This did not finish. Nothing was changed.'}</span></div>}</>; })()}</article>)}
      {busy && room.reading && <p className="small soft" role="status">Reading your message</p>}</div>
    {t && msgs.length > 0 && <InMind m={t.mind} busy={busy} onLetGo={() => void letGo(id)} onPart={onPart} />}
    <Composer project={project} part={part} about={about} busy={busy} big {...(onUnpick ? { onUnpick } : {})} />
    {room.loaded && <Reader project={!!project} reader={t?.reader ?? { choice: general, general }} busy={busy} onChoose={(c, all) => choose(id, c, all)} />}</section>;
}
/** What "it" and "the second one" would mean in the next message. One line, and the rest on demand. */
function InMind({ m, busy, onLetGo, onPart }: { m: Mind; busy: boolean; onLetGo: () => void; onPart: (ref: string) => void }) {
  const old = m.older || m.shown?.stale; const short = [m.parts[0] ? `"it" is ${m.parts[0].ref}` : '', m.shown && !m.shown.stale ? `a list of ${m.shown.names.length}` : '', m.asked ? 'an open question' : '', m.proposal ? 'a waiting change' : '', m.told.length ? 'what you told about the real build' : ''].filter(Boolean); if (!short.length) return null;
  return <details className="mind small"><summary>In mind: {short.join(', ')}{old && <span className="t-warning"> The design has changed since</span>}</summary><div className="stack tight">
    {m.parts.length > 0 && <p>Parts, the latest first: {m.parts.map((x, i) => <span key={x.ref}>{i > 0 && ', '}<button className="link" onClick={() => onPart(x.ref)}>{x.ref}, {x.name}</button></span>)}</p>}
    {m.shown && <p>{m.shown.stale ? `The list for ${m.shown.for} is out of date, because ${m.shown.for} has been changed.` : <>Shown to choose from{m.shown.for ? ` instead of ${m.shown.for}` : ''}: {m.shown.names.map((n, i) => `${i + 1}. ${n}`).join(', ')}</>}</p>}
    {m.last && <p>Asked last: {m.last}</p>}{m.asked && <p>Waiting for your answer: {m.asked}</p>}{m.proposal && <p>Waiting for your decision: {m.proposal}</p>}{m.told.length > 0 && <p>You told me: {m.told.map((x) => `"${x}"`).join(', ')}. The drawing does not show it, so every check says that it was not compared.</p>}
    <div className="row"><button className="btn sm" disabled={busy} onClick={onLetGo}>Let go of this</button><span className="soft">The conversation, the project and its proposals stay.</span></div></div></details>;
}
function Start({ doc, open, waiting, onSay }: { doc: ProjectDoc | null; open: boolean; waiting: string | null; onSay: (t: string) => void }) {
  const groups = open ? (doc ? starters(doc, waiting) : []) : EXAMPLES.filter((e) => !OF_A_PROJECT.has(e.title)).map((e) => ({ title: e.title, items: e.items.filter((x) => !/this|still|everything/.test(x)) })).sort((a, b) => Number(b.title === 'Start') - Number(a.title === 'Start'));
  return <div className="stack start"><p>{open ? 'Say what you want in your own words, as you would to a person. Half a sentence is enough. ALCHEMAX works things out from this project and prepares changes. You decide on every change.' : 'Say what you would like to have, in your own words. ALCHEMAX drafts a project for you to look at. Nothing is created before you say so.'}</p>{groups.map((e) => <section key={e.title} className="stack tight"><h3>{e.title}</h3>{e.items.map((x) => <button key={x} className="try" onClick={() => onSay(x)}>{x}</button>)}</section>)}</div>;
}
