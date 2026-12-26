import { useEffect, useRef, useState } from 'react';
import type { SerialLine, SerialState } from '../../server/serial.ts';
import { api, fail, post } from '../api.ts';
import { Empty, useBusy } from './kit.tsx';

interface Ports { ports: { id: string; label: string; board: boolean }[]; bauds: number[]; warning: string; state: SerialState; supported: boolean }
const stamp = (iso: string) => { const d = new Date(iso); const two = (n: number, w = 2) => String(n).padStart(w, '0'); return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${two(d.getMilliseconds(), 3)}`; };
/** Listens to a port the owner picks. It cannot send anything, and it never opens a port by itself. */
export function SerialPort() {
  const [p, setP] = useState<Ports | null>(null); const [port, setPort] = useState(''); const [baud, setBaud] = useState(115200); const [read, setRead] = useState(false); const [s, setS] = useState<SerialState | null>(null); const [lines, setLines] = useState<SerialLine[]>([]); const [busy, run] = useBusy(); const [stick, setStick] = useState(true); const box = useRef<HTMLDivElement>(null); const last = useRef(0);
  const look = () => api<Ports>('/serial/ports').then((r) => { setP(r); setS(r.state); }).catch(fail); useEffect(() => { void look(); }, []);
  const live = !!s?.open; const since = s?.since;
  useEffect(() => {
    if (!since) return; let on = true; let t = 0; last.current = 0; setLines([]);
    const pull = async () => { try { const r = await api<{ state: SerialState; lines: SerialLine[] }>(`/serial/read?after=${last.current}`); if (!on) return; if (r.lines.length) { last.current = r.lines.at(-1)!.n; setLines((l) => [...l, ...r.lines].slice(-2000)); } setS(r.state); if (r.state.open) t = window.setTimeout(pull, 300); } catch { if (on) t = window.setTimeout(pull, 2000); } };
    void pull(); return () => { on = false; clearTimeout(t); };
  }, [since, live]);
  useEffect(() => { if (stick && box.current) box.current.scrollTop = box.current.scrollHeight; }, [lines, stick]);
  if (!p) return <p className="soft">Looking for ports...</p>; if (!p.supported) return <Empty>The serial monitor does not work on Windows yet.</Empty>;
  const start = () => run(async () => { try { setS(await post<SerialState>('/serial/open', { port, baud, understood: true })); } catch (e) { fail(e); await look(); } });
  return <div className="cols gearing"><div className="stack tight"><p className="source small"><strong>{live ? 'Live.' : 'Recorded.'}</strong> {s?.port ? `${s.port} at ${s.baud} baud. ${s.total} line${s.total === 1 ? '' : 's'}${s.dropped ? `, the oldest ${s.dropped} dropped` : ''}.${s.ended && !live ? ` ${s.ended}` : ''}${s.test ? ' This is a virtual test port, not a board.' : ''}` : 'No port has been opened.'}</p>
      {lines.length ? <div className="term" ref={box} role="log" aria-label="Received lines" tabIndex={0} onScroll={(e) => { const b = e.currentTarget; setStick(b.scrollHeight - b.scrollTop - b.clientHeight < 30); }}>{lines.map((l) => <p key={l.n}><span className="dim">{stamp(l.at)}</span> {l.text || ' '}</p>)}</div> : <Empty>{live ? 'Listening. Nothing has arrived yet. If the board is running, try another speed.' : 'Choose a port to see what a board prints.'}</Empty>}
      {lines.length > 0 && <div className="row"><a className="btn sm" href="/api/serial/export" download>Save as a file</a>{!stick && <button className="btn sm" onClick={() => setStick(true)}>Follow the end</button>}</div>}</div>
    <div className="stack">{live ? <button className="btn" disabled={busy} onClick={() => run(async () => { try { setS(await post<SerialState>('/serial/close')); } catch (e) { fail(e); } })}>Close the port</button> : <form className="stack tight" onSubmit={(e) => { e.preventDefault(); void start(); }}><label className="f">Port<select required value={port} onChange={(e) => setPort(e.target.value)}><option value="">{p.ports.length ? 'Choose one' : 'None found'}</option>{p.ports.map((x) => <option key={x.id} value={x.id}>{x.label}{x.board ? '' : ', probably not a board'}</option>)}</select></label><label className="f">Speed<select value={baud} onChange={(e) => setBaud(Number(e.target.value))}>{p.bauds.map((b) => <option key={b} value={b}>{b} baud</option>)}</select></label>
        <div className="note warn small"><p>{p.warning}</p></div><label className="check small"><input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} />I have read this, and a restart would do no harm</label><div className="row"><button className="btn go" disabled={busy || !port || !read}>Open and listen</button><button type="button" className="btn sm" onClick={() => void look()}>Look again</button></div></form>}
      <p className="small dim">It only listens. There is no way to send text or to switch a control line from here.</p></div></div>;
}
