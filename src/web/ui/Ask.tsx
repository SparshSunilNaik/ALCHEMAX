import { useState } from 'react';
import { questionsFor } from '../../core/circuitask.ts';
import type { ProjectDoc } from '../../core/project.ts';
import type { Lookup } from '../../core/wiring.ts';
import { visit, type Where } from '../visit.ts';

/** A question from the circuit page. The answer is written in the one conversation of the project, next to the Invention Table. */
export function Ask({ project, doc, lookup, tab, part, wire, marked, first }: { project: Where; doc: ProjectDoc; lookup: Lookup; tab: string; part: string | null; wire: string | null; marked: boolean; first?: string | undefined }) {
  const [text, setText] = useState(''); const ask = (t: string) => { if (t.trim()) visit(project, { then: 'ask', text: t.trim(), ...(part ? { part } : {}) }); };
  return <form className="askline" aria-label="Ask about this circuit" onSubmit={(e) => { e.preventDefault(); ask(text); }}><div className="row"><input className="grow" aria-label="Your question about this circuit" placeholder="Ask about this circuit, or say what to change" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /><button className="btn" disabled={!text.trim()}>Ask</button></div>
    <div className="chips" role="group" aria-label="Questions that fit here">{questionsFor(doc, lookup, { tab, part, wire, marked, first }).map((q) => <button key={q} type="button" className="btn plain sm" onClick={() => ask(q)}>{q}</button>)}</div></form>;
}
