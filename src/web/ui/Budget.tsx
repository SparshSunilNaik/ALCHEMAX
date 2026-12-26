import { showMa, showV, showW } from '../../core/units.ts';
import type { RailBudget } from '../../core/budget.ts';
import { DERATE_PCT } from '../../core/budget.ts';
import { BasisTag } from './kit.tsx';

/** Rails as meters: solid is typical load, faded is peak, the mark is the continuous-load guideline. */
export function Budget({ rails }: { rails: RailBudget[] }) {
  if (!rails.length) return <p className="soft">No supply rail is defined yet.</p>;
  return <div className="stack loose">{rails.map((b) => { const cap = b.capacity; const pct = (x: number) => (cap ? Math.min(100, (x / cap) * 100) : 0); return <section key={b.rail.id} className="stack tight"><div className="row"><h3 className="grow">{b.rail.name}</h3><span className="num">{showV(b.volts)}</span><BasisTag b={b.rail.basis} /></div>
    {b.error ? <p style={{ color: 'var(--red)' }}>{b.error}</p> : <>{cap !== null && <div className="meter" data-over={b.typ > cap ? '2' : b.peak > cap ? '1' : '0'} role="img" aria-label={`Typical ${showMa(b.typ)}, peak ${showMa(b.peak)}, limit ${showMa(cap)}`}><i className="peak" style={{ width: `${pct(b.peak)}%` }} /><i style={{ width: `${pct(b.typ)}%` }} /><b style={{ left: `${DERATE_PCT}%` }} title={`${DERATE_PCT} % guideline for continuous load`} /></div>}
      <p className="small num">Typical {showMa(b.typ)}, peak {showMa(b.peak)}, {cap === null ? 'source limit unknown' : `of ${showMa(cap)}`}. Peak power {showW(b.powerPeak)}.{b.lossPeak ? ` The converter turns up to ${showW(b.lossPeak)} into heat.` : ''}</p>
      {b.unknown.length > 0 && <p className="small" style={{ color: 'var(--amber)' }}>Not counted, because no current figure exists: {b.unknown.join(', ')}. The real load is higher.</p>}
      <details><summary className="small soft">What this adds up</summary><table><tbody>{b.loads.map((l) => <tr key={l.ref}><td>{l.ref}</td><td>{l.name}{l.qty > 1 ? ` x ${l.qty}` : ''}<div className="small dim">{l.from}</div></td><td className="r">{l.typ === null ? 'unknown' : showMa(l.typ)}</td><td className="r">{l.peak === null ? 'unknown' : showMa(l.peak)}</td><td><BasisTag b={l.basis} short /></td></tr>)}</tbody></table></details></>}</section>; })}</div>;
}
