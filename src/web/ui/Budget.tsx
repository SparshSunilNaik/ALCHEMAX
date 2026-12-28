import { showMa, showV, showW } from '../../core/units.ts';
import type { RailBudget } from '../../core/budget.ts';
import { DERATE_PCT, openLoads, outsideSays, peakText, railFit, typText } from '../../core/budget.ts';
import { BasisTag } from './kit.tsx';

/** Rails as meters: solid is typical load, faded is peak, the mark is the continuous-load guideline. */
export function Budget({ rails }: { rails: RailBudget[] }) {
  if (!rails.length) return <p className="soft">No supply rail is defined yet.</p>;
  return <div className="stack loose">{rails.map((b) => { const cap = b.capacity; const away = b.missed ?? []; const none = b.unknown.filter((x) => !away.includes(x)); const pct = (x: number) => (cap ? Math.min(100, (x / cap) * 100) : 0); return <section key={b.rail.id} className="stack tight"><div className="row"><h3 className="grow">{b.rail.name}</h3><span className="num">{showV(b.volts)}</span><BasisTag b={b.rail.basis} /></div>
    {b.error ? <p style={{ color: 'var(--red)' }}>{b.error}</p> : <>{cap !== null && <div className="meter" data-over={b.typ > cap ? '2' : b.peak > cap ? '1' : '0'} role="img" aria-label={`Typical ${typText(b)}, peak ${peakText(b)}, limit ${showMa(cap)}`}><i className="peak" style={{ width: `${pct(b.peak)}%` }} /><i style={{ width: `${pct(b.typ)}%` }} /><b style={{ left: `${DERATE_PCT}%` }} title={`${DERATE_PCT} % guideline for continuous load`} /></div>}
      <p className="small num">Typical {typText(b)}, peak {peakText(b)}, {cap === null ? 'limit unknown' : `limit ${showMa(cap)}`}.{b.powerPeak ? ` Peak power ${openLoads(b).length ? 'at least ' : ''}${showW(b.powerPeak)}.` : ''}{b.lossPeak ? ` The converter turns ${openLoads(b).length ? 'at least' : 'up to'} ${showW(b.lossPeak)} into heat at peak.` : ''}</p>
      {railFit(b) === 'open' && <p className="small" style={{ color: 'var(--amber)' }}>Cannot be judged yet.{none.length > 0 && ` No current is known for ${none.join(', ')}.`}{away.length > 0 && ` ${outsideSays(away)}`}{b.typOnly.length > 0 && ` Only a typical current is known for ${[...new Set(b.typOnly)].join(', ')}, and the peak can be much higher.`}{cap === null && ' What the source can deliver is not recorded.'}</p>}
      <details><summary className="small soft">What this adds up</summary><table><tbody>{b.loads.map((l) => <tr key={l.ref}><td>{l.ref}</td><td>{l.name}{l.qty > 1 ? ` x ${l.qty}` : ''}<div className="small dim">{l.from}</div></td><td className="r">{l.typ === null ? 'unknown' : showMa(l.typ)}</td><td className="r">{l.peak === null || b.typOnly.includes(l.ref) ? 'unknown' : showMa(l.peak)}</td><td><BasisTag b={l.basis} short /></td></tr>)}</tbody></table></details></>}</section>; })}</div>;
}
