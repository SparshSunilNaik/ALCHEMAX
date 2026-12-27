import { useMemo, useState } from 'react';
import type { ElectricalModel } from '../../core/electrical.ts';
import { topic } from '../../core/learn.ts';
import { hereIn } from '../../core/lesson.ts';
import type { ProjectDoc } from '../../core/project.ts';
import type { WiringTab } from '../../core/talk.ts';
import type { Lookup } from '../../core/wiring.ts';
import { appState, useBox, wiringTab } from '../api.ts';

const ALL = ['voltage', 'current', 'resistance', 'watts', 'ground', 'domains', 'gpio', 'pullups', 'digital-buses', 'analog', 'capacitor', 'led-resistor', 'divider', 'regulators', 'simulation', 'measuring'];
/** What belongs to the kind of wire or the view that is open comes first. */
const FIRST: Record<string, string[]> = { power: ['voltage', 'current', 'watts', 'regulators'], ground: ['ground', 'voltage'], i2c: ['digital-buses', 'pullups', 'domains'], spi: ['digital-buses', 'domains'], uart: ['digital-buses', 'domains'], usb: ['digital-buses'], gpio: ['gpio', 'domains', 'pullups'], pwm: ['gpio', 'domains'], analog: ['analog', 'divider', 'capacitor'], sim: ['simulation', 'divider', 'capacitor', 'measuring'], talk: ['digital-buses', 'domains', 'pullups'] };

/** Lessons that start with the circuit on the screen. The general part comes after it, and the depth is asked for. */
export function Learn({ doc, lookup, m, about }: { doc: ProjectDoc; lookup: Lookup; m: ElectricalModel; about: string | null }) {
  const s = useBox(appState); const [open, setOpen] = useState<string | null>(null); const [deep, setDeep] = useState(false); const [all, setAll] = useState(false);
  const list = useMemo(() => { const first = (about && FIRST[about]) || ['voltage', 'ground', 'current', 'gpio']; const order = [...first, ...ALL.filter((x) => !first.includes(x))]; return order.map((id) => ({ id, t: topic(id)! })); }, [about]); const here = useMemo(() => (open ? hereIn(open, doc, lookup, m) : null), [open, doc, lookup, m]); const level = s?.settings.level ?? 'beginner';
  return <section className="panel stack tight" aria-label="Understand this circuit"><h2>Understand this circuit</h2><ul className="stack tight small learn">{list.slice(0, all ? undefined : 4).map(({ id, t }) => <li key={id}><button className="link quiet" aria-expanded={open === id} onClick={() => { setOpen(open === id ? null : id); setDeep(false); }}>{t.title}</button>
    {open === id && <div className="stack tight">{here && <div className="note stack tight"><p>{here.says.join(' ')}</p>{here.tab !== wiringTab.v && <div><button className="btn sm" onClick={() => wiringTab.set(here.tab as WiringTab)}>{here.tab === 'power' ? 'Open the power view' : here.tab === 'sim' ? 'Open the simulation' : here.tab === 'talk' ? 'Open the interfaces' : 'Open the diagram'}</button></div>}</div>}<p className="soft">{t[level]}</p>{t.danger && <p className="t-warning">{t.danger}</p>}
      {deep ? <>{level !== 'intermediate' && <p className="soft">{t.intermediate}</p>}{level !== 'advanced' && <p className="soft">{t.advanced}</p>}{t.verify && <p className="soft"><strong>Check it: </strong>{t.verify}</p>}</> : <button className="link" onClick={() => setDeep(true)}>Explain more</button>}</div>}</li>)}</ul>{!all && <button className="btn plain sm" onClick={() => setAll(true)}>All {list.length} subjects</button>}</section>;
}
