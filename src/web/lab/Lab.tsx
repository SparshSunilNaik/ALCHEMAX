import { useEffect, useMemo, useRef, useState } from 'react';
import { ENGINEERS, ROOM_IDS, ROOMS, type EngineerId, type LabEvent, type RoomId } from '../../core/events.ts';
import { appState, onEvent, useBox } from '../api.ts';
import { Director, type Actor } from './director.ts';
import { FLOOR_Y, H, LAYOUT, ROOM_W, W } from './map.ts';
import { paint, paintStatic } from './scene.ts';

export type Pick = { kind: 'room'; id: RoomId } | { kind: 'engineer'; id: EngineerId } | null;
const FRAME = 1000 / 20;
export const caption = (a: Actor): string => { const n = ENGINEERS[a.id].name; if (!a.job) return n; const t = a.job.title; if (a.goal) return `${n}: on the way`; return a.mood === 'wait' ? `${n}: waiting to start` : a.mood === 'success' ? `${n}: finished` : a.mood === 'fail' ? `${n}: this failed` : a.mood === 'cancelled' ? `${n}: stopped` : `${n}: ${t}`; };

export function Lab({ onPick, replay, onReplayEnd }: { onPick: (p: Pick) => void; replay: LabEvent[] | null; onReplayEnd: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null); const whos = useRef<Partial<Record<EngineerId, HTMLDivElement>>>({}); const box = useRef<HTMLDivElement>(null);
  const s = useBox(appState)!; const projects = useRef(s.projects); projects.current = s.projects; const [hover, setHover] = useState<RoomId | null>(null); const hov = useRef(hover); hov.current = hover; const [width, setWidth] = useState(1200);
  const live = useMemo(() => { const d = new Director({ seq: s.seq, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches }); d.adopt(s.active); return d; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useRef<Director>(live); const poke = useRef<() => void>(() => {});

  useEffect(() => { const el = box.current!; const fit = () => { const room = Math.max(420, innerHeight - 56 - 76); setWidth(Math.round(Math.max(880, Math.min(el.clientWidth, (room * W) / H)))); }; fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect(); }, []);
  useEffect(() => onEvent((e) => { live.feed(e); poke.current(); }), [live]);
  // A replay runs in its own director, so it can never be confused with live work or change it.
  useEffect(() => {
    if (!replay) { shown.current = live; poke.current(); return; }
    const d = new Director({ seq: (replay[0]?.seq ?? 1) - 1, reduced: live.reduced }); shown.current = d; const steps = replay.filter((e) => e.type.startsWith('task.')); let i = 0; let wait = 0;
    const t = setInterval(() => { if (i < steps.length) { d.feed(steps[i++]!); poke.current(); } else if (!d.actors.some((a) => a.job || a.queue.length) || ++wait > 60) { clearInterval(t); onReplayEnd(); } }, 900);
    return () => clearInterval(t);
  }, [replay, live, onReplayEnd]);

  useEffect(() => {
    const g = canvas.current!.getContext('2d')!; const back = paintStatic(); const still = live.reduced; let raf = 0; let last = 0;
    const frame = (dt: number) => {
      const d = shown.current; live.step(dt); if (d !== live) d.step(dt);
      const busy = new Set<RoomId>(); for (const a of d.actors) if (a.job && !a.goal && a.mood === 'work') busy.add(a.job.room);
      paint(g, back, d, { projects: projects.current, busy, hover: hov.current, replay: d !== live }, still);
      const k = canvas.current!.clientWidth / W;
      for (const a of d.actors) { const el = whos.current[a.id]; if (!el) continue; const y = FLOOR_Y[0] + a.y * (FLOOR_Y[1] - FLOOR_Y[0]); el.style.transform = `translate(${Math.round(a.x * k)}px, ${Math.round(y * k)}px)`; const c = caption(a); const label = el.querySelector('span')!; if (label.textContent !== c) { label.textContent = c; el.querySelector('button')!.setAttribute('aria-label', c); } const b = a.job && !a.goal ? '1' : '0'; if (el.dataset.busy !== b) el.dataset.busy = b; if (el.dataset.mood !== a.mood) el.dataset.mood = a.mood; }
    };
    if (still) { let timer: ReturnType<typeof setTimeout> | null = null; const settle = (n: number) => { frame(200); if (n > 0) timer = setTimeout(() => settle(n - 1), 200); }; poke.current = () => { if (timer) clearTimeout(timer); settle(25); }; poke.current(); return () => { if (timer) clearTimeout(timer); }; }
    poke.current = () => {};
    const loop = (t: number) => { raf = requestAnimationFrame(loop); if (t - last < FRAME - 2) return; const dt = Math.min(200, last ? t - last : FRAME); last = t; frame(dt); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [live]);
  useEffect(() => { poke.current(); }, [hover, s.projects, width]);

  const k = width / W; const height = (width * H) / W;
  return (
    <div className="lab" ref={box}>
      <div className="lab-stage" style={{ width, height }} data-testid="lab">
        <canvas ref={canvas} width={W} height={H} aria-hidden="true" />
        {ROOM_IDS.map((id) => { const r = LAYOUT[id]; return <button key={id} className="spot" style={{ left: r.x * k, top: r.y * k, width: ROOM_W * k, height: 106 * k }} aria-label={ROOMS[id].name} onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(id)} onBlur={() => setHover(null)} onClick={() => onPick({ kind: 'room', id })}>{hover === id && <span className="plate" style={{ top: 14 * k + 18 }}>{ROOMS[id].name}</span>}</button>; })}
        {(Object.keys(ENGINEERS) as EngineerId[]).map((id) => <div key={id} className="who" data-engineer={id} ref={(el) => { if (el) whos.current[id] = el; }}><button aria-label={ENGINEERS[id].name} style={{ width: 24 * k, height: 30 * k, left: -12 * k, top: -29 * k }} onClick={() => onPick({ kind: 'engineer', id })}><span style={{ bottom: 34 * k }}>{ENGINEERS[id].name}</span></button></div>)}
      </div>
    </div>
  );
}
