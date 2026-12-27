import { useEffect, useState } from 'react';
import { ENGINEERS, type EngineerId, type TaskKind } from '../../core/events.ts';
import { whoAsked } from '../../core/crew.ts';
import { TRAY, type Scene } from '../../core/scene.ts';
import { appState, fail, post, useBox, api, type ArtifactRow, type TaskRow } from '../api.ts';
import { focusOf } from '../crew/places.ts';
import { A, Engineer, moodOf, Status, useBusy, when } from '../ui/kit.tsx';

export function TaskLine({ t, onEvidence }: { t: TaskRow; onEvidence: (id: string) => void }) {
  const s = appState.v!; const p = s.projects.find((x) => x.id === t.projectId); const [busy, run] = useBusy();
  return <div className="stack tight"><div className="row"><strong className="grow">{t.title}</strong><Status s={t.status} /></div>{t.summary && <p className="small soft">{t.summary}</p>}<div className="row small dim">{p && <A to={`/projects/${p.slug}`}>{p.name}</A>}<span>{when(t.finished ?? t.created)}</span>{(t.provider || t.actor !== 'owner') && <span>asked by {t.provider ? whoAsked(t.provider) : t.actor === 'mcp' ? 'an AI client' : t.actor === 'model' ? 'a local model' : 'ALCHEMAX'}</span>}{t.tool && <span>with <code>{t.tool}</code></span>}{t.evidenceId && <button className="btn sm" onClick={() => onEvidence(t.evidenceId!)}>Open evidence</button>}{['queued', 'running'].includes(t.status) && <button className="btn sm bad" disabled={busy} onClick={() => run(() => post(`/tasks/${t.id}/cancel`).catch(fail))}>Cancel</button>}</div></div>;
}
/** Who an engineer is and what they really did. Everything here is read from recorded jobs. */
export function EngineerPanel({ id, scene, project, onEvidence, onPart }: { id: EngineerId; scene: Scene; project: string; onEvidence: (id: string) => void; onPart: (id: string) => void }) {
  const s = useBox(appState)!; const e = s.engineers.find((x) => x.id === id)!; const [arts, setArts] = useState<ArtifactRow[]>([]); const last = e.current ?? e.lastDone; const n = ENGINEERS[id].name;
  useEffect(() => { let on = true; setArts([]); if (last?.projectId) api<{ artifacts: ArtifactRow[] }>(`/projects/${last.projectId}`).then((v) => { if (on) setArts(v.artifacts.filter((a) => a.evidenceId && a.evidenceId === last.evidenceId).slice(0, 6)); }).catch(() => {}); return () => { on = false; }; }, [last?.projectId, last?.evidenceId]);
  const about = last && focusOf({ kind: last.kind as TaskKind, project: last.projectId }, scene, project).part; const name = about === TRAY ? 'Enclosure' : scene.parts.find((p) => p.id === about)?.label;
  return <div className="stack"><header className="row" style={{ flexWrap: 'nowrap' }}><Engineer id={id} mood={moodOf(id)} size={2} /><div><h2 className="pix" style={{ color: ENGINEERS[id].color }}>{n}</h2><p className="small soft">{ENGINEERS[id].job}</p></div></header>
    <section className="stack tight"><h3>Right now</h3>{e.current ? <TaskLine t={e.current} onEvidence={onEvidence} /> : <p className="small soft">No job. Whatever {n} is doing on the table at the moment is a pastime, not engineering work.</p>}</section>
    {about && name && <section className="stack tight"><h3>Part it is about</h3><button className="link" onClick={() => onPart(about)}>{name}</button></section>}
    {e.waiting.length > 0 && <section className="stack tight"><h3>Waits for your decision</h3><ul className="list small">{e.waiting.map((p) => { const x = s.projects.find((y) => y.id === p.projectId); return <li key={p.id}>{x ? <A to={`/projects/${x.slug}/proposals`}>{p.title}</A> : p.title}</li>; })}</ul></section>}
    <section className="stack tight"><h3>Last finished job</h3>{e.lastDone ? <TaskLine t={e.lastDone} onEvidence={onEvidence} /> : <p className="small soft">None yet.</p>}</section>
    <section className="stack tight"><h3>Last failure</h3>{e.lastFailed ? <TaskLine t={e.lastFailed} onEvidence={onEvidence} /> : <p className="small soft">None recorded.</p>}</section>
    {arts.length > 0 && <section className="stack tight"><h3>Files from the last job</h3><ul className="list small">{arts.map((a) => <li key={a.id}><a href={`/api/artifacts/${a.id}`}>{a.path.replace('artifacts/', '')}</a></li>)}</ul></section>}
    <p className="small dim">{e.counts.succeeded ?? 0} done, {e.counts.failed ?? 0} failed, {e.counts.cancelled ?? 0} cancelled in total. {n} stands for a kind of work, whoever asks for it, and is not a model of its own.</p></div>;
}
