// What AI programs handed in from documents: the words, the address, and whether ALCHEMAX has seen them there itself.
import { useCallback, useEffect, useState } from 'react';
import { providerOf } from '../../core/providers.ts';
import { FACT_NAMES } from '../../core/extract.ts';
import { FINDING_STATES, type Finding } from '../../core/finding.ts';
import { ORIGIN_NAMES } from '../../core/research.ts';
import { api, fail, go, onEvent, post } from '../api.ts';
import { Ext, Status, useBusy } from '../ui/kit.tsx';

export function Findings({ projectId, sessionId, empty }: { projectId: string; sessionId?: string; /** Said when there is nothing. Without it nothing is shown. */ empty?: string }) {
  const [l, set] = useState<Finding[]>([]); const [busy, run] = useBusy(); const load = useCallback(() => { api<{ findings: Finding[] }>(`/projects/${projectId}/findings${sessionId ? `?session=${sessionId}` : ''}`).then((r) => set(r.findings)).catch(fail); }, [projectId, sessionId]);
  useEffect(() => { load(); return onEvent((e) => { if (e.type === 'finding.state' && e.projectId === projectId) load(); }); }, [load, projectId]);
  const act = (f: () => Promise<unknown>) => run(async () => { try { await f(); } catch (e) { fail(e); } load(); }); if (!l.length) return empty ? <p className="small soft">{empty}</p> : null;
  return <section className="stack tight" aria-label="Quotes from documents"><h3>Quotes from documents</h3><ul className="list small finds">{l.map((f) => { const at = new URL(f.url); const s = FINDING_STATES[f.state]; return <li key={f.id} className="stack tight" data-state={f.state}>
    <div className="row top"><strong className="grow">{f.name}{f.property ? `, ${FACT_NAMES[f.property].toLowerCase()}` : ''}</strong><Status s={s[0]} label={s[1]} /></div><blockquote>{f.quote}</blockquote>
    <p className="soft">{f.title}, <Ext href={f.url}>{at.hostname.replace(/^www\./, '')}</Ext>. Handed in by {providerOf(f.provider)?.name ?? 'an AI program'}, which says it read this on {f.retrieved}.</p>
    <p>{f.says}{f.value ? ` Rules read "${f.value}" out of them.` : ''}{f.origin && f.state === 'found' ? ` Published by: ${ORIGIN_NAMES[f.origin as keyof typeof ORIGIN_NAMES].toLowerCase()}.` : ''}</p>
    {f.state !== 'found' && <p className="dim" style={{ overflowWrap: 'anywhere' }}>{at.search ? 'This address carries extra words. Read it before you open it: ' : 'Opening sends one request to: '}{f.url}</p>}
    <div className="row">{f.state !== 'found' && <button className="btn sm" disabled={busy} onClick={() => void act(() => post(`/findings/${f.id}/check`))}>{f.state === 'waiting' ? 'Open the source and check' : 'Try again'}</button>}{f.state === 'found' && <button className="btn sm go" disabled={busy} onClick={() => void act(async () => { const r = await post<{ dossierId: string }>(`/findings/${f.id}/take`); go(`/components/review/${r.dossierId}`); })}>{f.dossierId ? 'Open the review' : 'Review this document'}</button>}<button className="btn plain sm" disabled={busy} onClick={() => void act(() => api(`/findings/${f.id}`, 'DELETE'))}>Delete</button></div></li>; })}</ul>
    <p className="small dim">A quote is no specification. Nothing calculates with it until you have approved the value in a review.</p></section>;
}
