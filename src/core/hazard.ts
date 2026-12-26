// What is dangerous in an idea. Nobody can list every way to name a danger, so this list is one of three nets. A draft never plans the mains or a bare cell. And every draft carries STANDING, whatever its words were.
export type Hazard = 'mains' | 'battery' | 'high';
const WALL = '(?:mains(?: voltage| power| supply)?|(?:wall |power )?(?:sockets?|outlets?)|wall power|line voltage|\\d{2,5}[ -]?v(?:olts?)?)'; const CELL = '(?:(?:li-?ion |li-?po |lithium )?batter(?:y|ies)|li-?ion|li-?po|18650|cells?)';
const SMALL = '(?: (?:a|an|any|the|on|from|to|of|in|into|with|by|over|use|uses|using|used|need|needs|needing|run|runs|running|work|works|want|like|have|having|has|be|being|is|at|all|directly|connect|connects|connected|plug|plugs|plugged|powered|fed|touch|my|our))*';
/** What may stand behind a word that a "no" takes away. "No mains fuse" is a lamp on the mains without a fuse. */
const END = '(?=$|[^\\w -]| -|-? (?:and|or|nor|but|only|just|at|in|on|for|because|so|if|when|please|with|needed|required|involved|here|anywhere|inside|allowed|whatsoever|that|which|it|as|while|since|to)\\b)';
/** One "no" covers one word, or two of a kind with "or" between them. "No battery, mains only" is a lamp on the mains. */
const NONE = [WALL, CELL].map((x) => new RegExp(`\\b(?:no|without|not|never|avoid|instead of|rather than|\\w+n't)${SMALL} ${x}\\b${END}(?: (?:or|nor)${SMALL} ${x}\\b${END})*`, 'g'));
const TWICE = /\b(?:why not|not only|can't wait to|don't have to)\b|\b(?:never|not|cannot|nothing|\w+n't)\b[^,.;]{0,14}\bwithout\b/g;
const NAMES = /\b(?:hot-?swap(?:pable)?|network|web|tcp|udp|ip|audio|headphone|chip|ic|card|sim|sd|header) sockets?\b|\boutlets? (?:store|shop|mall)\b|\bshort[- ](?:range|wave|term|time|text|message|press)\b|\bdirect[- ](?:view|sunlight|light)\b/g;
const HIGH = /\b(?:taser|stun gun|tesla coil|flyback|electric fence|spot welder|microwave (?:oven )?transformer|high[- ]voltage|bug zapper|jacob'?s ladder|nixie|crt|geiger|plasma globe|coil ?gun|rail ?gun|defibrillator|(?:photo|camera) flash|flash trigger|tube amp(?:lifier)?)\b/;
const HOUSE = /\b(?:mains|sockets?|outlets?|wall power|line voltage|smart plug|(?:light switch|house) wiring|(?:light )?switch for (?:the|my) (?:house|room|ceiling)|ceiling (?:light|lamp|fan)|light fixture|ev charger|three[- ]phase|phase and neutral|neutral wire|live wire|triac|hard-?wired (?:to|into)|(?:fuse|breaker) ?box|consumer unit|(?:house|household|domestic) (?:current|power|voltage|electricity|supply)|(?:plug|power|connect|wir|run|electric|current|straight|direct|cable|switch|dimmer|install)\w*\b[^,.;]{0,20}\b(?:into|in|to) the wall|(?<!\b(?:hangs?|hanging|away|distance|far|cm|mm|m|centimet(?:re|er)s?|met(?:re|er)s?) )from the wall)\b/;
const HOT = '(?:boiler|kettle|toaster|oven|stove|washing machine|dishwasher|fridge|air conditioner|tumble dryer|space heater|water heater)'; const FEEDS = new RegExp(`\\b(?:switch|control|turn|power|start|heat|socket|plug|relay|dimmer)\\w*\\b.{0,30}\\b${HOT}\\b`);
const LITHIUM = '(?:lithium|li-?ion|li-?po|lipos|lifepo4?|18650s?)'; const CELLS = `(?:18650s?|lipos|${LITHIUM} (?:cells?|packs?)|(?<!\\b(?:load|solar|plant|blood|stem|fuel|photo|memory|aa|aaa|coin|button) )cells)`;
/** Work on the cells themselves. "Build a lamp with a lithium battery" uses a finished one, and a warning on every such idea would soon be read by nobody. */
const BENCH = [new RegExp(`\\b(?:connect|join|glu|modif|stack|wir(?:e|es|ed|ing)\\b|tap(?:e|ing)\\b)\\w*[^,.;]{0,30}\\b${CELLS}\\b`), new RegExp(`\\b(?:build|make|assembl|replac)\\w*[^,.;]{0,30}\\b${CELLS}\\b`), new RegExp(`\\b(?:build|make|assembl)\\w*[^,.;]{0,14}\\bpacks?\\b`),
  new RegExp(`\\b(?:connect|wir(?:e|es|ed|ing)\\b|join|glu|modif|stack|build|make)\\w*(?: (?:up|a|an|the|my|our|own|two|three|four|five|six|several|some|many|old|used|both|\\d+))* ${LITHIUM} batter(?:y|ies)\\b`), new RegExp(`\\b${LITHIUM} batter(?:y|ies)\\b[^,.;]{0,20}\\btogether\\b`), new RegExp(`\\bopen(?:s|ed|ing)?(?: up)?(?: (?:a|an|the|my|old|used|dead|of))* ${LITHIUM}\\b`), new RegExp(`\\b(?:cut|re-?charg(?!eable)|reviv|swollen|unprotected|disassembl|repair|refurbish|repurpos|salvag)\\w*\\b[^,.;]{0,30}\\b(?:${LITHIUM}|cells)\\b`),
  new RegExp(`\\b${CELLS}[^,.;]{0,20}\\b(?:packs?|together)\\b`), new RegExp(`\\b(?:[2-9]|1\\d)s(?: ?\\d{1,2} ?p)?\\b[^,.;]{0,12}\\b(?:${LITHIUM}|batter(?:y|ies)|pack)\\b`), /\b(?:battery pack|(?:e-?bike|laptop|scooter|power tool) (?:batter(?:y|ies)|cells?))\b/];

/** "No mains" and "without a battery" name nothing to plan, and a finished battery alone is planned as a later step. */
export function hazard(text: string): Hazard | null {
  const t = text.toLowerCase().replace(/[\u2018\u2019`]/g, "'").replace(/\s+/g, ' ').replace(/(\d)[, ](?=\d{3}(?!\d))/g, '$1').replace(TWICE, ' with').replace(NONE[0]!, ' ').replace(NONE[1]!, ' ').replace(NAMES, ' ');
  if (HIGH.test(t)) return 'high'; if (BENCH.some((r) => r.test(t))) return 'battery';
  const volts = [...t.matchAll(/(?<![\w.,])(\d+(?:[.,]\d+)?)[ -]?(k)?(?:v(?:olts?|ac|dc|rms|pp|eff)?)(?![a-z])/g)].map((m) => Number(m[1]!.replace(',', '.')) * (m[2] ? 1000 : 1)); const bare = [...t.matchAll(/\bvoltage(?: of| is|:)? ?(\d{2,5})\b/g)].map((m) => Number(m[1]));
  if (HOUSE.test(t) || FEEDS.test(t) || [...volts, ...bare].some((v) => v >= 60) || /\bac (?:1[0-2]\d|2[0-4]\d)\b|\b(?:1[0-2]\d|2[0-4]\d) ?ac\b|\bhundred\b[\w -]{0,20}\bvolts?\b/.test(t)) return 'mains';
  return /\b(?:18650|lithium|li-?ion|li-?po|lifepo4?|cells?|batter(?:y|ies))\b/.test(t) && /\b(?:charg\w*|solder\w*|weld\w*|short\w*|pierc\w*|parallel|series|car battery|loose cells?|18650|direct\w*|bare|(?:no|without) (?:a |any )?(?:protection|bms|fuse|charger))\b/.test(t) ? 'battery' : null;
}
/** Each piece is read by itself, so that a "no" in one of them takes nothing away from another. */
export const hazards = (pieces: (string | undefined)[]): Hazard[] => [...new Set(pieces.flatMap((p) => (p?.trim() ? [hazard(p)] : [])).filter((h): h is Hazard => !!h))];
/** One sentence that stands on the draft itself, whichever way it was made. */
export const HAZARD_SAYS: Record<Hazard, string> = {
  mains: 'This idea touches the mains or a voltage that can kill. That part is not planned here, and nobody should build it from this draft. Use a finished, tested product for it.',
  battery: 'This idea works on lithium cells, which burn when they are handled wrongly. That part is not planned here. Use a finished pack with its own charger and protection.',
  high: 'This idea makes or contains high voltage, which can kill even from a small battery. That part is not planned here, and nobody should build it from this draft.',
};
/** On every draft, also when no word gave a danger away. */
export const STANDING = 'Wall power, high voltage and work on bare battery cells are never planned here. If your idea needs one of them, use a finished, tested product for that part.';
