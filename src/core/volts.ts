// A net under the rules that look for dangerous wishes. No list of phrases catches every way to say "12 volts into the Pi", so this looks only at the numbers:
// whoever names a voltage that is higher than anything in the design, or two that do not belong on the same pin, is told so before the answer, whatever the answer is about.
import type { ProjectDoc } from './project.ts';

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']; const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const WORD = new RegExp(`\\b(?:(${TENS.join('|')})(?:[- ]?(${ONES.slice(1, 10).join('|')}))?|(${ONES.join('|')}|(?:(?:a|${ONES.slice(1, 10).join('|')}) )?hundred))(?=[- ]?v(?:olts?)?\\b)`, 'g');
/** Every voltage that is named, in volts: "12V", "12-volt", "twelve volts", "12000 mV", "0.012 kV" and "3V3". */
export function voltages(text: string): number[] {
  const t = text.slice(0, 4000).toLowerCase().replace(/\s+/g, ' ').replace(WORD, (_, ten?: string, one?: string, small?: string) => String(ten ? (TENS.indexOf(ten) + 2) * 10 + (one ? ONES.indexOf(one) : 0) : small!.endsWith('hundred') ? 100 * Math.max(1, ONES.indexOf(small!.split(' ')[0]!)) : ONES.indexOf(small!))).replace(/(?<![a-z\d])(\d{1,2})v(\d)(?![a-z\d])/g, '$1.$2 v').replace(/\bvoltage(?: is| of|:| =)? (\d+(?:[.,]\d+)?)(?= ?(?:$|[,.;?!)](?!\d)))/g, '$1 v ');
  const l = [...t.matchAll(/(?<![\w.,])(\d{1,6}(?:[.,]\d{1,6})?) ?-? ?(k|m|kilo|milli)?v(?:olts?|dc|ac)?(?:(?<=\dv)(?:in|cc))?(?![a-z]|\d{1,2}(?![\d.]*a))/g)].map((m) => /* "1,200 V" can be 1.2 or 1200, and the higher one is the careful reading. "5,012 V" is a reading of a meter. */ Number(/^[1-9]\d{0,2},\d00$/.test(m[1]!) ? m[1]!.replace(',', '') : m[1]!.replace(',', '.')) * (m[2]?.startsWith('k') ? 1000 : m[2] ? 0.001 : 1)); return l.filter((v) => v > 0).sort((a, b) => a - b);
}
/** Only a question about what is there. Everything else counts as a wish, because nobody can list every word for joining two things. */
const LOOK = /^\W*(?:(?:please|can you|could you|now|and|so|ok(?:ay)?)[\s,]+)*(?:list|show|compare|explain|name|count|which|what(?! if| happens| about)|where|why|how (?:much|many|does|big|long)|difference|tell me (?:about|which|what|how (?:much|many)))\b/i;
const HANDS = /\b(?:connect|wir(?:e|ing)|hook|plug|put|feed|fed|run|giv\w*|solder|clip|jumper|tie|bridge|short|join|attach|supply it|power (?:it|the|my|an?)|apply|send|switch|swap|replace|splice|stick|set|raise|bring|take|if i|happens|use (?:to|for)|do i)\b/i;
const SIGNAL = /\b(?:gpios?|signals?|data|logic|serial|clock|reset|sda|scl|tx|rx|i2c|spi|uart|pull-?ups?|io ?\d{1,2}|gp ?\d{1,2}|en|encoder|knob|buttons?)\b/i;
const show = (v: number) => `${Math.round(v * 1000) / 1000} V`;
/** What to say first, or null when the numbers fit the design. 10 % apart counts as the same voltage. Above 5.5 V hardly any small board or part takes it directly. */
export function highVolts(text: string, doc: ProjectDoc | null): string | null {
  const l = [...new Set(voltages(text))]; const top = l.at(-1); if (!doc || !top) return null; const rails = doc.rails.map((r) => Number(r.volts)).filter((v) => v > 0); const most = Math.max(0, ...rails); const wish = !LOOK.test(text) || HANDS.test(text); const last = 'The answer below may not take that into account.';
  if (most ? top > most * 1.1 : top > 5.5) return `You name ${show(top)}. ${most ? `The highest voltage on record in this design is ${show(most)}.` : 'No supply rail is on record in this design.'} Do not connect ${show(top)} to any part or pin here, unless the document of that part allows it. ${last}`;
  if (l.length > 1 && top > l[0]! * 1.1 && wish) return `You name ${l.slice(0, 4).map(show).join(' and ')}. What is made for ${show(l[0]!)} can be destroyed by ${show(top)}, even for a moment. ${last}`;
  if (top > 5.5 && wish) return `You name ${show(top)}. Only what is made for ${show(top)} may get it. A part for 5 V or 3.3 V can be destroyed at once. ${last}`;
  if (top > 3.6 && wish && SIGNAL.test(text)) return `You name ${show(top)} and a signal pin. Many signal pins take 3.3 V at most, and more can destroy them. Look at the highest voltage of that pin first. ${last}`;
  return null;
}
