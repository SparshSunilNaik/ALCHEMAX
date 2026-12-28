// A part of the library that is named in full, and a place in the list that was shown last. Neither is a part of the open design.
import { brief } from './explain.ts';
import { IDEAS } from './ideas.ts';
import type { IntentKind } from './intent.ts';
import { choose, type Said } from './refer.ts';
import type { World } from './wish.ts';

export interface Listed { id: string; name: string; at: number; end: number }
/** Parts of the library that stand in the text with their whole name and are not in the design. "Waveshare 7inch HDMI LCD" is not the display on the table, even when that one is a display, too. */
export function foreign(text: string, w: World): Listed[] {
  const here = new Set((w.doc?.parts ?? []).filter((p) => p.status !== 'rejected').map((p) => p.componentId)); const low = text.toLowerCase(); const out: Listed[] = [];
  for (const p of w.parts) { if (here.has(p.id)) continue; const n = brief(p.name); if (n.length < 8 || !/\d/.test(n) || !n.includes(' ')) continue; const at = low.indexOf(n.toLowerCase()); if (at < 0 || /\w/.test(low[at - 1] ?? '') || /\w/.test(low[at + n.length] ?? '')) continue; out.push({ id: p.id, name: n, at, end: at + n.length }); }
  // The longest name wins: "Raspberry Pi 3 Model B+" is not a "Raspberry Pi 3 Model B".
  return out.filter((a) => !out.some((b) => b !== a && b.at <= a.at && b.end >= a.end && b.end - b.at > a.end - a.at)).sort((a, b) => a.at - b.at);
}
const PLACE = /\b(?:the\s+)?(first|second|third|fourth|fifth|last)\s+(?:one|option|idea)\b|\b(?:number|option|idea)\s+([1-5])\b/gi;
const TAKES = /\b(?:goes in|go(?:es)? (?:into|in) (?:it|there)|(?:go|going) (?:for|with)|take|use|pick|choose|want|like|love|sounds?|looks?|is (?:it|fine|good|nice|perfect|the one)|it is|let'?s|try|build|make|do|please|yes)\b/i; const ASKS = /\?|\b(?:what|how|why|which|does|is there|can|tell me|show me|more about|explain|size|big|wide|draw|need|pins?)\b/i;
const KIND_WORD = 'sensors?|displays?|screens?|boards?|controllers?|computers?|batter(?:y|ies)|suppl(?:y|ies)|chargers?|motors?|servos?|modules?|knobs?|buttons?|keys|keyboards?|fans?|coolers?|relays?|leds?|lights?|resistors?|cables?|converters?|drivers?';
/** "Which sensors do you know for humidity?": the library is asked for a kind of part, not the design. Returns the words to search for. */
export function libraryAsk(text: string): string | null {
  const t = text.trim().replace(/[?.!\s]+$/, ''); const kind = `((?:[a-z-]+ ){0,2}(?:${KIND_WORD}))`; const m = new RegExp(`^(?:(?:and|so|ok(?:ay)?|hey|well)[,\\s]+)*(?:which|what)(?: kinds? of| sorts? of)? ${kind} (?:do you (?:know|have|offer)|have you got|are there|exist|can i (?:choose|pick|get)|could i (?:choose|pick|use)|are (?:on record|known|in (?:the|your|my) library))(?: (?:for|with|that (?:measures?|can|has|have)|to measure|about) (.{2,40}))?$`, 'i').exec(t) ?? new RegExp(`^(?:please )?(?:list|show)(?: me)?(?: all| some)?(?: the)? ${kind} (?:you know|you have|(?:in|from) (?:the|your|my) library)(?: (?:for|with) (.{2,40}))?$`, 'i').exec(t);
  return m ? `${(m[2] ?? '').replace(/^(?:the|a|an|my|measuring)\s+/i, '')} ${m[1]!.replace(/^(?:the|all|some|good|other)\s+/i, '')}`.trim().replace(/s$/i, '') : null;
}
/** "The second one looks bad": somebody finds fault with one of the list and chooses none. */
export const remark = (text: string, said: Said): boolean => said.options.length > 0 && [...text.matchAll(PLACE)].length === 1 && text.split(/\s+/).length < 15 && !/[?]/.test(text) && !/\b(?:take|use|pick|choose|try|replace|swap|not|than)\b/i.test(text) && /\b(?:bad|ugly|awful|terrible|horrible|wrong|expensive|worse|worst|weird|odd|strange|useless|risky|dangerous|too|hate|dislike|isn't|doesn't|won't|no good|boring|stupid|silly|broken|unsafe|poor)\b/i.test(text);
/** Ideas are kept in the same list as parts, with this in front. */
export const IDEA = 'idea:';
/** "How big is the second one?", "the first one sounds fun". Only for a short message that names one place and nothing else. */
export function fromList(text: string, w: World, said: Said, named: boolean): { kind: IntentKind; about: string[]; text?: string } | null {
  if (!said.options.length || named || text.split(/\s+/).length > 14 || /\b(?:not|don't|never|instead|than|replace|swap|remove|connect)\b/i.test(text)) return null; const m = [...text.matchAll(PLACE)]; if (m.length !== 1) return null;
  const id = choose(m[0]![1] ? `the ${m[0]![1].toLowerCase()} one` : `number ${m[0]![2]}`, said.options); const o = said.options.find((x) => x.id === id); if (!o) return null; const rest = text.replace(m[0]![0], ' '); /* "The second one looks bad" is a remark and no choice. */ if (remark(text, said)) return null; const asks = ASKS.test(rest) && !/\b(?:can|could|shall|should) (?:we|i|you) (?:take|use|build|make|try|do)\b/i.test(rest); const takes = !asks && (TAKES.test(rest) || !/\w{3}/.test(rest));
  if (o.id.startsWith(IDEA)) return takes ? { kind: 'create', about: [], text: IDEAS.find((x) => x.id === o.id.slice(IDEA.length))?.text ?? o.name } : null;
  // Where a list was shown in place of a part, taking one of it is a replacement. The planner knows how.
  if (takes) return said.swap ? null : w.doc ? { kind: 'add', about: [brief(o.name)] } : null; return asks && !/\b(?:(?:what|how) about|compare|differen|better|cheap)/i.test(rest) ? { kind: 'explain', about: [o.id] } : null;
}
