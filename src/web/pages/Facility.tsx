import { useCallback, useEffect, useState } from 'react';
import { ENGINEERS, ENGINEER_IDS, ROOMS, type EngineerId, type LabEvent, type RoomId } from '../../core/events.ts';
import { api, appState, events, fail, job, post, useBox, type ArtifactRow, type TaskRow } from '../api.ts';
import { describe } from '../ui/describe.ts';
import { EvidenceDialog } from '../ui/Evidence.tsx';
import { A, clock, Empty, Engineer, moodOf, Status, useBusy, when } from '../ui/kit.tsx';
import { Lab, type Pick } from '../lab/Lab.tsx';

export function Facility() {
  const s = useBox(appState)!; const feed = useBox(events); const [pick, setPick] = useState<Pick>(null); const [replay, setReplay] = useState<LabEvent[] | null>(null); const [ev, setEv] = useState<string | null>(null); const end = useCallback(() => setReplay(null), []);
  const [old, setOld] = useState<LabEvent[]>([]); useEffect(() => { api<{ events: LabEvent[] }>('/events').then((r) => setOld(r.events)).catch(fail); }, []);
  const all = [...feed, ...old.filter((o) => !feed.some((f) => f.seq === o.seq))].filter((e) => e.type !== 'task.queued' && e.type !== 'project.updated').slice(0, 14);
  const startReplay = async () => { try { const r = await api<{ events: LabEvent[] }>('/events'); const t = r.events.filter((e) => e.type.startsWith('task.')).slice(0, 18).reverse(); if (t.length) { setPick(null); setReplay(t); } } catch (e) { fail(e); } };
  return (
    <>
      <h1 className="sr">Facility</h1>
      <div style={{ position: 'relative' }}>{replay && <div className="replay" role="status">Replay of recorded events. Nothing is running. <button className="btn sm" onClick={end}>Stop</button></div>}<Lab onPick={setPick} replay={replay} onReplayEnd={end} /></div>
      <section className="crew" aria-label="Engineers">{ENGINEER_IDS.map((id) => { const c = s.engineers.find((e) => e.id === id)?.current; return <button key={id} aria-pressed={pick?.kind === 'engineer' && pick.id === id} onClick={() => setPick({ kind: 'engineer', id })}><Engineer id={id} mood={moodOf(id)} size={1.5} /><span className="grow"><strong style={{ color: ENGINEERS[id].color }}>{ENGINEERS[id].name}</strong><span>{c ? c.title : ENGINEERS[id].job}</span></span></button>; })}</section>
      <div className="page"><div className="cols main">
        <section className="panel"><div className="row"><h2 className="grow">What happened here</h2><button className="btn sm" onClick={startReplay} disabled={!!replay || !all.length}>Replay in the lab</button></div>
          {all.length ? <ol className="feed" style={{ marginTop: 10 }}>{all.map((e) => <li key={e.seq}><time dateTime={e.at} title={new Date(e.at).toLocaleString()}>{clock(e.at)}</time><span>{describe(e, s.projects)}</span></li>)}</ol> : <Empty>Nothing has been recorded yet. Run a check or a simulation and it will show up here.</Empty>}</section>
        <aside className="stack"><section className="panel"><h2>Start something</h2><div className="stack tight"><A to="/studio" className="btn go">Describe an invention</A><A to="/experiments" className="btn">Run a simulation</A><A to={s.projects[0] ? `/projects/${s.projects[0].slug}` : '/projects'} className="btn">{s.projects[0] ? `Open ${s.projects[0].name.replace(/ —.*/, '')}` : 'Open a project'}</A></div></section>
          <section className="panel hall"><h2>How to read the lab</h2><p className="small soft">Engineers only move to a bench when a job is recorded, and they only celebrate after it has finished. Without a job they just stroll. Send a demonstration job through to see it.</p><div className="row" style={{ marginTop: 10 }}><button className="btn sm" onClick={() => void job('/demo', { pass: true })}>Demo: success</button><button className="btn sm" onClick={() => void job('/demo', { pass: false })}>Demo: failure</button></div></section></aside>
      </div></div>
      {pick?.kind === 'engineer' && <EngineerDrawer id={pick.id} onClose={() => setPick(null)} onEvidence={setEv} />}
      {pick?.kind === 'room' && <RoomDrawer id={pick.id} onClose={() => setPick(null)} onEvidence={setEv} />}
      {ev && <EvidenceDialog id={ev} onClose={() => setEv(null)} />}
    </>
  );
}
function TaskLine({ t, onEvidence }: { t: TaskRow; onEvidence: (id: string) => void }) {
  const s = appState.v!; const p = s.projects.find((x) => x.id === t.projectId); const [busy, run] = useBusy();
  return <div className="stack tight"><div className="row"><strong className="grow">{t.title}</strong><Status s={t.status} /></div>{t.summary && <p className="small soft">{t.summary}</p>}<div className="row small dim">{p && <A to={`/projects/${p.slug}`}>{p.name}</A>}<span>{when(t.finished ?? t.created)}</span>{t.actor !== 'owner' && <span>asked by {t.actor === 'mcp' ? 'an AI client' : t.actor === 'model' ? 'a local model' : 'ALCHEMAX'}</span>}{t.evidenceId && <button className="btn sm" onClick={() => onEvidence(t.evidenceId!)}>Open evidence</button>}{['queued', 'running'].includes(t.status) && <button className="btn sm bad" disabled={busy} onClick={() => run(() => post(`/tasks/${t.id}/cancel`).catch(fail))}>Cancel</button>}</div></div>;
}
function useClose(onClose: () => void) { useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]); }
function EngineerDrawer({ id, onClose, onEvidence }: { id: EngineerId; onClose: () => void; onEvidence: (id: string) => void }) {
  const s = useBox(appState)!; const e = s.engineers.find((x) => x.id === id)!; const [arts, setArts] = useState<ArtifactRow[]>([]); useClose(onClose); const last = e.current ?? e.lastDone;
  useEffect(() => { let on = true; setArts([]); if (last?.projectId) api<{ artifacts: ArtifactRow[] }>(`/projects/${last.projectId}`).then((v) => { if (on) setArts(v.artifacts.filter((a) => a.evidenceId && a.evidenceId === last.evidenceId).slice(0, 6)); }).catch(() => {}); return () => { on = false; }; }, [last?.projectId, last?.evidenceId]);
  return <aside className="drawer" aria-label={ENGINEERS[id].name}><div className="stack loose"><div className="row"><Engineer id={id} mood={moodOf(id)} size={3} /><div className="grow"><h1 style={{ color: ENGINEERS[id].color }}>{ENGINEERS[id].name}</h1><p className="soft">{ENGINEERS[id].job}</p></div><button className="btn plain sm" onClick={onClose} autoFocus>Close</button></div>
    <section className="stack tight"><h2>Right now</h2>{e.current ? <TaskLine t={e.current} onEvidence={onEvidence} /> : <p className="soft">No job. {ENGINEERS[id].name} is waiting for one in the {ROOMS[ENGINEERS[id].home as RoomId].name}.</p>}</section>
    <section className="stack tight"><h2>Last finished job</h2>{e.lastDone ? <TaskLine t={e.lastDone} onEvidence={onEvidence} /> : <p className="soft">None yet.</p>}</section>
    <section className="stack tight"><h2>Last failure</h2>{e.lastFailed ? <TaskLine t={e.lastFailed} onEvidence={onEvidence} /> : <p className="soft">None recorded.</p>}</section>
    {arts.length > 0 && <section className="stack tight"><h2>Files from the last job</h2><ul className="list small">{arts.map((a) => <li key={a.id}><a href={`/api/artifacts/${a.id}`}>{a.path.replace('artifacts/', '')}</a></li>)}</ul></section>}
    <p className="small dim">{e.counts.succeeded ?? 0} done, {e.counts.failed ?? 0} failed, {e.counts.cancelled ?? 0} cancelled in total.</p></div></aside>;
}
function RoomDrawer({ id, onClose, onEvidence }: { id: RoomId; onClose: () => void; onEvidence: (id: string) => void }) {
  const s = useBox(appState)!; const [tasks, set] = useState<TaskRow[] | null>(null); useClose(onClose); useEffect(() => { let on = true; api<{ tasks: TaskRow[] }>(`/tasks?room=${id}`).then((r) => { if (on) set(r.tasks); }).catch(fail); return () => { on = false; }; }, [id, s.seq]);
  const staff = ENGINEER_IDS.filter((e) => ENGINEERS[e].home === id); const r = ROOMS[id];
  return <aside className="drawer" aria-label={r.name}><div className="stack loose"><div className="row top"><div className="grow"><h1>{r.name}</h1><p className="soft" style={{ marginTop: 6 }}>{r.about}</p></div><button className="btn plain sm" onClick={onClose} autoFocus>Close</button></div>
    <A to={`/${r.page}`} className="btn go">{id === 'vault' ? 'Open projects' : id === 'archive' || id === 'robotics' ? 'Open components' : `Open ${r.page}`}</A>
    {id === 'vault' && <section className="stack tight"><h2>On the shelves</h2><ul className="list">{s.projects.map((p) => <li key={p.id} className="row"><A to={`/projects/${p.slug}`} className="grow">{p.name}</A><span className="small dim">{p.stage}</span></li>)}</ul></section>}
    {staff.length > 0 && <section className="row">{staff.map((e) => <div key={e} className="row"><Engineer id={e} mood={moodOf(e)} size={1.5} /><strong>{ENGINEERS[e].name}</strong></div>)}</section>}
    <section className="stack tight"><h2>Recent jobs in this room</h2>{tasks?.length ? <ul className="list">{tasks.slice(0, 8).map((t) => <li key={t.id}><TaskLine t={t} onEvidence={onEvidence} /></li>)}</ul> : <p className="soft">{tasks ? 'No job has run here yet.' : 'Loading...'}</p>}</section></div></aside>;
}
