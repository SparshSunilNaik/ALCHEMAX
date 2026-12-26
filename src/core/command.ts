// Reads a request typed on the Workbench. No model is involved: it only finds the subject, so the answer can be calculated from the project.
import type { ProjectDoc } from './project.ts';

export type Topic = 'power' | 'unknown' | 'compare' | 'enclosure' | 'firmware' | 'failure' | 'test' | 'part';
export interface Command { topic: Topic | null; refs: string[] }

// The first match wins, so narrower subjects come first.
const TOPICS: [Topic, RegExp][] = [
  ['compare', /\bcompar\w*|\bversus\b|\bvs\b|\bdifferences? between\b/],
  ['failure', /\bfail\w*|\berrors?\b|\bbroken\b|\bnot pass\w*/],
  ['test', /\btest\b|\bmeasure first\b|\bbefore (i |we )?(assembl|build|solder|power)\w*|\bcheck first\b/],
  ['unknown', /\bunknowns?\b|\bopen questions?\b|\bmissing\b|\bnot (known|documented)\b/],
  ['firmware', /\bfirmware\b|\bsketch\b|\bmicropython\b/],
  ['enclosure', /\benclosure\b|\bhousing\b|\b(the|a|my) (case|box)\b/],
  ['power', /\bpower\b|\brails?\b|\bbudget\b|\bsupply\b|\bcurrent\b|\bvoltages?\b/],
];
export function readCommand(text: string, doc: Pick<ProjectDoc, 'parts'>, picked: string | null, names: { ref: string; label: string }[] = []): Command {
  const t = text.toLowerCase(); const known = new Set(doc.parts.map((p) => p.ref)); const refs: string[] = []; const add = (r: string) => { if (known.has(r) && !refs.includes(r)) refs.push(r); };
  for (const m of text.toUpperCase().matchAll(/\b[A-Z]{1,4}[0-9]{1,3}\b/g)) add(m[0]);
  for (const n of names) if (n.label.length > 3 && t.includes(n.label.toLowerCase())) add(n.ref);
  if (picked) add(picked);
  const topic = TOPICS.find(([, r]) => r.test(t))?.[0] ?? (refs.length && /\b(explain|what|show|tell|inspect|about|describe)\b/.test(t) ? 'part' : null);
  return { topic, refs: refs.slice(0, 5) };
}
