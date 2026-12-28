// Keeps what AI programs hand in from documents, and opens the sources to look for the words.
import { providerOf } from '../core/providers.ts';
import { FINDING_STATES, lookFor, NewFinding, type Finding, type FindingState } from '../core/finding.ts';
import type { Actor } from '../core/events.ts';
import { ambiguity } from '../core/identity.ts';
import { redact } from './context.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import { cleanUrl } from './research/net.ts';
import type { Desk } from './research/desk.ts';
import { newId } from './store.ts';

/** Kept for each project. */
const MOST = 200; const now = () => new Date().toISOString();
type Row = Record<string, unknown>;
const read = (r: Row): Finding => ({ id: r.id, projectId: r.project_id, sessionId: r.session_id, provider: r.provider, name: r.name, url: r.url, title: r.title, quote: r.quote, property: r.property, retrieved: r.retrieved, state: r.state, says: r.says, value: r.value, origin: r.origin, checked: r.checked, dossierId: r.dossier_id, created: r.created } as Finding);

export class Findings {
  private e: Engine; private desk: Desk; constructor(e: Engine, desk: Desk) { this.e = e; this.desk = desk; }
  get(id: string): Finding { const r = this.e.store.db.get<Row>('SELECT * FROM findings WHERE id=?', id); if (!r) throw new UserError('That is not here any more.', 404); return read(r); }
  list(projectId: string, sessionId: string | null = null): Finding[] { return this.e.store.db.all<Row>('SELECT * FROM findings WHERE project_id=?1 AND (?2 IS NULL OR session_id=?2) ORDER BY created DESC, rowid DESC', projectId, sessionId).map(read); }
  remove(id: string) { this.get(id); this.e.store.db.run('DELETE FROM findings WHERE id=?', id); this.e.store.db.settle(); }
  private set(id: string, state: FindingState, x: { says: string; value?: string | null; origin?: string | null }) {
    this.e.store.db.run('UPDATE findings SET state=?, says=?, value=?, origin=?, checked=? WHERE id=?', state, x.says.slice(0, 400), x.value ?? null, x.origin ?? null, now(), id); const f = this.get(id); this.news(f, 'system'); return f;
  }
  private news(f: Finding, actor: Actor) { this.e.store.emit('finding.state', { findingId: f.id, state: f.state, provider: f.provider, ...(f.sessionId ? { session: f.sessionId } : {}) }, { projectId: f.projectId, actor }); }

  /** Stores a claim. The source is opened at once only when it stands on a list of a maker or shop that ALCHEMAX has. Any other address waits for the owner, because an address can carry words out of a project. */
  async submit(raw: unknown, o: { projectId: string; sessionId: string | null; provider: string }): Promise<{ finding: Finding; note: string }> {
    const v = NewFinding.safeParse(raw); if (!v.success) throw new UserError(`This cannot be handed in: ${v.error.issues[0]!.path.join('.')}: ${v.error.issues[0]!.message}`); const a = v.data; const p = this.e.store.project(o.projectId); const url = cleanUrl(a.url).href; if (redact(url) !== url) throw new UserError('This address seems to contain a key or a password. Hand it in without that.');
    const many = ambiguity(a.name); if (many) throw new UserError(`"${a.name}" can be ${many.options.slice(0, 6).map((x) => x.name).join(', ')}. Hand it in for one exact model, or ask the owner which one it is.`); if (a.retrieved > new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) throw new UserError('The day on which it was read lies in the future.');
    const quote = redact(a.quote); const same = this.list(p.id).find((f) => f.url === url && f.quote === quote && f.name === a.name); if (same) return { finding: same, note: 'This was handed in before.' }; if (this.list(p.id).length >= MOST) throw new UserError(`${MOST} finds are stored for this project. The owner has to delete some first.`, 429);
    const id = newId('fi'); this.e.store.db.run('INSERT INTO findings(id,project_id,session_id,provider,name,url,title,quote,property,retrieved,state,says,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', id, p.id, o.sessionId, o.provider.slice(0, 40), redact(a.name), url, redact(a.title), quote, a.property ?? null, a.retrieved, 'waiting', FINDING_STATES.waiting[2], now()); this.news(this.get(id), 'mcp');
    if (this.desk.on && this.desk.allows(url, null)) { const f = await this.check(id, 'mcp'); return { finding: f, note: f.says }; } return { finding: this.get(id), note: 'It waits. ALCHEMAX does not know this address, so the owner decides whether it is opened.' };
  }
  /** Opens the source and looks for the words. What a program has written about it is not used. */
  async check(id: string, actor: Actor = 'owner'): Promise<Finding> {
    const f = this.get(id); if (!this.desk.on) throw new UserError('Outside sources are switched off. Allow them under Components, Sources.'); const at = new URL(f.url).hostname.replace(/^www\./, ''); let out: Finding | null = null;
    const t = await this.e.task('component.research', { projectId: f.projectId, title: `Look for a quote on ${at}`, actor }, async (ctx) => {
      let s: Awaited<ReturnType<Desk['source']>>; try { s = await this.desk.source(f.url, f.name, ctx.signal, actor); } catch (err) { if (ctx.signal.aborted) throw err; const says = err instanceof Error ? err.message : 'It did not open.'; out = this.set(id, 'unreachable', { says }); return { ok: false, summary: `${at} did not open. ${says}`.slice(0, 280) }; }
      const r = lookFor(s.doc, f); out = this.set(id, r.state, { ...r, origin: s.origin }); return { ok: true, summary: r.state === 'found' ? 'The words are in the source.' : 'The words are not in the source.' };
    }); if (!out) throw new UserError(t.summary ?? 'Cancelled.'); return out;
  }
  /** Takes the document into the usual review of a part. Only the owner does this, and nothing is approved by it. */
  async take(id: string): Promise<string> {
    const f = this.get(id); if (f.dossierId && this.e.store.dossiers().some((d) => d.id === f.dossierId)) return f.dossierId; const t = await this.desk.addUrl(f.url, { dossierId: null, query: f.name, name: f.name, projectId: f.projectId }, 'owner'); const d = (t.result as { dossierId?: string } | null)?.dossierId; if (t.status !== 'succeeded' || !d) throw new UserError(t.summary ?? 'This page could not be read.');
    this.e.store.db.run('UPDATE findings SET dossier_id=? WHERE id=?', d, id); return d;
  }
}
/** What a program gets back. The value is what rules have read, and it is worth nothing before a review. */
export const forClient = (f: Finding, note: string) => ({ finding: f.id, state: FINDING_STATES[f.state][1], provider: providerOf(f.provider)?.name ?? f.provider, note, worth: 'A quote from a source. It is no specification, and no calculation uses it. Only the owner can approve a value.' });
