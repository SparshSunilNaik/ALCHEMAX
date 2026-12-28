// What another program changed counts as its suggestion, whatever the operation was. This is the one place that says so for mechanics, the bench and fabrication: it compares an area before and after an operation and marks everything that is new or different. An operation that somebody adds later cannot forget it.
type Node = Record<string, unknown>;
const isObj = (v: unknown): v is Node => !!v && typeof v === 'object' && !Array.isArray(v);
const BASIS = /^basis$|Basis$/;
/** Whether something below carries a mark of its own. Such a child is compared by itself. */
const marked = (v: unknown): boolean => (Array.isArray(v) ? v.some(marked) : isObj(v) ? Object.entries(v).some(([k, x]) => (BASIS.test(k) && typeof x === 'string') || marked(x)) : false);
/** An entry without the children that are compared by themselves. */
const own = (n: Node) => JSON.stringify(Object.entries(n).filter(([, v]) => !((Array.isArray(v) || isObj(v)) && marked(v))).sort(([a], [b]) => (a < b ? -1 : 1)));
const NOTE = 'Note by an AI program: ';
/** Marks in `after` whatever differs from `before`. Nothing else is touched. */
export function lowered(before: unknown, after: unknown): void {
  if (Array.isArray(after)) { const was = Array.isArray(before) ? before : []; after.forEach((x, i) => { const old = isObj(x) && typeof x.id === 'string' ? was.find((y) => isObj(y) && y.id === x.id) : was[i]; lowered(old, x); }); return; }
  if (!isObj(after)) return; const old = isObj(before) ? before : null;
  if (!old || own(old) !== own(after)) {
    for (const k of Object.keys(after)) if (BASIS.test(k) && typeof after[k] === 'string' && /* "Unknown" and "assumption" claim nothing, and stay. */ ['user', 'verified', 'reported', 'calculated'].includes(after[k] as string)) after[k] = 'ai';
    /* A document that a program names proves nothing, and must not serve later as the reason to call a value documented. */ if (typeof after.source === 'string' && (!old || old.source !== after.source)) delete after.source;
    /* Where a value comes from: a program can calculate or estimate. It has read no data sheet that anybody saw, and what it simulated nobody recorded. */ if (typeof after.origin === 'string' && 'value' in after && !['estimated', 'calculated', 'synthetic'].includes(after.origin)) after.origin = 'estimated';
    /* Free words that a program writes into an entry say whose they are, once. Otherwise "Entered by you" in a remark would stand beside a price that is marked as a suggestion. */ for (const k of ['note', 'conditions', ...('text' in after && !('expect' in after) && !('title' in after) && !('steps' in after) ? ['text'] : [])]) { const v = after[k]; if (typeof v === 'string' && v && (!old || old[k] !== v) && !v.startsWith(NOTE)) after[k] = `${NOTE}${v}`.slice(0, Math.max(v.length, 500)); }
    /* The same for what an expected value rests on. */ if (typeof after.from === 'string' && 'what' in after && 'unit' in after && !['calculated', 'simulated', 'other'].includes(after.from)) after.from = 'other';
  }
  for (const [k, v] of Object.entries(after)) {
    if (k === 'notes' && Array.isArray(v) && v.every((x) => typeof x === 'string')) { const was = new Set(Array.isArray(old?.notes) ? (old!.notes as unknown[]) : []); after[k] = v.map((x: string) => (was.has(x) || x.startsWith(NOTE) ? x : `${NOTE}${x}`.slice(0, 500))); continue; }
    lowered(old ? old[k] : undefined, v);
  }
}
