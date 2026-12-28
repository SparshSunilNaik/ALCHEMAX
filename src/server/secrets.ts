// Takes out of a text what looks like a password, a key or a personal address, before another program gets to read it.
// It goes through the text once and looks at a short piece behind each name, so a hostile file cannot make it slow. It cannot know every secret.
import { unmark } from '../core/marks.ts';
import { homedir } from 'node:os';

/** The words that a name is made of: "wifiPass" and "WIFI_PASS" are "wifi" and "pass". */
const pieces = (n: string) => n.replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !/^\d+$/.test(w));
const PLACE = 'wifi|wlan|mqtt|ota|user|admin|root|login|net|network|ap|sta|smtp|ftp|db|guest|home|office';
const WORD = new RegExp(`^(?:.*(?:passwor[dt]s?|passphrases?|passcodes?|passwd|passw|kennwort|secrets?)\\d*|d?pwd\\d*|(?:wpa\\w*|sta|ap|wifi)?psk|(?:${PLACE})(?:pass|pw)\\d*|(?:api|private|app|apps|nwks|net|dev)key\\d*|credentials?)$`, 'i');
const OWNER = new RegExp(`^(?:${PLACE})$`); const KEYS = new Set(['api', 'private', 'secret', 'access', 'auth', 'encryption', 'wifi', 'wlan', 'network', 'wpa', 'aes', 'app', 'license', 'openai', 'anthropic', 'google', 'weather', 'owm', 'ssh', 'signing', 'blynk', 'thingspeak', 'influx', 'aws', 'azure']); const NO_PASS = new Set(['low', 'high', 'band', 'by', 'all', 'one', 'first', 'second', 'multi', 'single']);
/** Does this name stand for something secret? "PASS_EN", "pass_fet", "QPSK" and "tokens" do not. */
export const secretName = (n: string): boolean => { const w = pieces(n); const last = w.at(-1); if (!last || /^(?:len|length|size|count|required|label|field)$/.test(last)) return false; if (w.some((x) => WORD.test(x))) return true; const before = w.at(-2) ?? ''; return (/^pass\d*$/.test(last) && !NO_PASS.has(before)) || (before === 'pass' && OWNER.test(last)) || (/^pw\d*$/.test(last) && OWNER.test(before)) || /^token\d*$/.test(last) || (before === 'token' && /^(?:value|str|string|text)$/.test(last)) || (last === 'key' && KEYS.has(before)); };

const GONE = '[removed]'; const blank = (c: string | undefined) => c === ' ' || c === '\t'; const space = (c: string | undefined) => blank(c) || c === '\n' || c === '\r';
const TWIN: Record<string, string> = { '"': '"', "'": "'", '`': '`', '\u201c': '\u201c\u201d', '\u201d': '\u201c\u201d', '\u201e': '\u201c\u201d', '\u2018': '\u2019', '\u2019': '\u2019' };
/** The text in quotes that begins at `i`: where its words begin and end, and where it is over. Quotes may be packed with `\`. Without an end it goes to the end of the line. */
function quoted(s: string, i: number, stop = s.length): { from: number; to: number; end: number } | null {
  let esc = 0; while (s[i] === '\\') { i++; esc++; } const q = s[i]; const twin = q && TWIN[q]; if (!twin) return null;
  if (!esc && q !== '`' && s.startsWith(q.repeat(3), i)) { const e = s.indexOf(q.repeat(3), i + 3); return e < 0 ? { from: i + 3, to: s.length, end: s.length } : { from: i + 3, to: e, end: e + 3 }; }
  let run = 0; for (let j = i + 1; j < stop; j++) { const c = s[j]!; if (c === '\\') { run++; continue; } if (twin.includes(c) && (esc ? run <= esc : run % 2 === 0)) return { from: i + 1, to: j - (esc ? run : 0), end: j + 1 }; if (c === '\n' && run % 2 === 0) return { from: i + 1, to: j, end: j }; run = 0; }
  return { from: i + 1, to: stop, end: stop };
}
const at = (re: RegExp, s: string, i: number) => { re.lastIndex = i; return re.exec(s); };
/** `String("...")`, `F("...")`, `(char*)"..."`, `b"..."`. */
const CAST = /(?:\((?:const )?[A-Za-z_][\w ]{0,24}\*{0,2}\)|[A-Za-z_][\w:.]{0,40}\s{0,3}\()\s{0,20}|(?:new|await)\s{1,5}|(?:u8|[LuU]|[bBrRfF]{1,2})(?=["'])/y; const GETTER = /(?:env|get|read|load|input|find|index|cmp)\w{0,20}\s{0,3}\($/i;
/** The text in quotes at `i`, also inside of a cast. A text that is only asked for, `getenv("NAME", "text")`, is the second one. */
function text(s: string, i: number) {
  for (let n = 0; n < 5; n++) { const q = quoted(s, i); if (q) return q; const w = at(CAST, s, i); if (!w) return null; i += w[0].length; if (GETTER.test(w[0].trimEnd())) { const name = quoted(s, i); if (!name) return null; let j = name.end; while (space(s[j])) j++; if (s[j] !== ',') return null; i = j + 1; while (space(s[i])) i++; const as = at(/\w{1,20}\s{0,5}=\s{0,5}/y, s, i); if (as) i += as[0].length; } }
  return null;
}
const KIND = /:\s{0,20}&?(?:'\w{1,20} )?(?:\w{1,20}\.){0,2}(?:str|string|bytes|char|optional|final|literal|text|auto|any|secret\w{0,10})\b[^=\n"'`]{0,30}(?==)/iy; const NOTE = /\([^()\n]{1,30}\)/y; const SIGN = /(?:PROGMEM\s{0,20})?(?::=|[?+!]?=|==|=>)=?>?|:|(?:is|are|was|were|will be|should be|must be|set to)\b(?: (?:just|now|set to))?\s{0,20}[:=]?|(?:->|→|-|–|—)(?=\s)/y;
/** `name: password, value: x`: here the name is a value itself. */ const PAIR = /[\s,;]{0,60}["']?(?:value|default)["']?\s{0,40}[:=]/iy; const BYTES = /[{[][\s0-9a-fA-Fx,]{15,2000}[}\]]/y; const BLOCK = /[|>][+-]?[ \t]{0,20}\r?\n/y;
const COMMAND = /(?:#define|\bsetenv|\bset)[ \t]{1,40}$|(?:^|\s)--$/; /** "The password hunter2x": letters and digits in one word. */ const MIXED = /(?=[a-zA-Z]{0,30}\d)(?=\d{0,30}[a-zA-Z])[\w!#$%*+-]{6,40}(?![\w(])/y;
/** Words that say something about a secret and are none. */
const NONE = /^(?:true|false|null|none|nil|nullptr|undefined|required|needed|optional|unknown|empty|missing|stored|saved|sent|wrong|correct|incorrect|invalid|valid|changed|reset|hidden|visible|at|return|break|continue|value|hashed|encrypted|case|good|out|see|ask|keep|string|str|bytes|not|set|never|always|only|too|in|the|a|an|&str)$/i; const REF = /^(?:[A-Z]{1,4}\d{1,3}|GPIO\d+)[.:]?$/; const CODE = /^[*&]?[A-Za-z_][\w.:>[\]-]*[([]/; const ends = (c: string | undefined) => !!c && !space(c);

/** Where a value without quotes ends. A sign inside of it belongs to it, unless something follows that is clearly new. */
let seen = { s: '', a: 0, b: -1 };
function word(s: string, i: number): number {
  if (i > seen.a && i < seen.b && seen.s === s && !TWIN[s[i]!]) return seen.b; let j = i; for (; j < s.length; j++) { const c = s[j]!; if (space(c)) break; if (c === '"' || c === "'" || c === '`' || c === '\u201c' || c === '\u201d') { if (j === i || !at(/.[\w!@#$%^*?]/y, s, j)) break; continue; } if (c === '\\') { if (at(/\\(?:["'`\\]|[nrt]|\s|$)/y, s, j)) break; continue; } if (c === '&') { if (at(/&[\w.-]{1,40}=/y, s, j)) break; } else if (c === '<') { if (at(/<\/|<br/y, s, j)) break; } else if (c === ',' || c === ';' || c === ')' || c === '}' || c === ']') { if (at(/[,;)}\]]+(?:[\s"'`<\\]|$)|[}\]]+,[{[]|[,;][A-Za-z_][\w-]{0,40}[:=]/y, s, j)) break; } }
  if (s.startsWith('**', j - 2) && j - 2 > i) j -= 2; seen = { s, a: i, b: j }; return j;
}
function named(s: string): string {
  const name = /[A-Za-z_]\w*(?:-\w+)*/g; let out = ''; let from = 0; let m: RegExpExecArray | null; let last = { word: '', end: -2 }; let empty = 0; const cut = (a: number, b: number) => { out += s.slice(from, a) + GONE; from = b; };
  while ((m = name.exec(s))) {
    const start = m.index; const end = start + m[0].length; const long = m[0].slice(-80); /* "api key" is a name of two words. */ const whole = last.end === start - 1 && s[start - 1] === ' ' ? `${last.word} ${long}` : long; last = { word: long, end }; if (!secretName(whole)) continue; const loose = /^tokens?\d*$/i.test(long);
    // What still belongs to the name: quotes, `]`, `**`, and `[64]`.
    let i = end; let closed = ''; for (let n = 0; n < 8 && s[i] && ('\\"\'`*]\u201c\u201d\u2019'.includes(s[i]!)); n++) closed += s[i++]; const size = at(/\s{0,3}(?:\[[^\]\n"']{0,40}\]\s{0,3}){1,3}/y, s, i); if (size) i += size[0].length; if (TWIN[s[i]!] && size) i++;
    const near = i; while (space(s[i])) i++; const line = !s.slice(near, i).includes('\n'); const note = line ? at(NOTE, s, i) : null; if (note) { let j = i + note[0].length; while (blank(s[j])) j++; if (at(SIGN, s, j)) i = j; }
    const kind = at(KIND, s, i); if (kind) i += kind[0].length; const pair = kind ? null : at(PAIR, s, near); const sign = pair ?? at(SIGN, s, i); const before = s.slice(Math.max(0, start - 60), start); const held = (s.slice(Math.max(0, start - 300), start).split('\n').at(-1)!.replace(/\\./g, '').split('"').length - 1) % 2 === 1;
    if (sign && (line || pair || sign[0].includes('=')) && !(loose && /^[!=]==?$/.test(sign[0])) && !/\bcase[ \t]+(?:\w{1,40}(?:::|\.)){0,4}$/.test(before)) {
      i = (pair ? near : i) + sign[0].length; const block = sign[0].endsWith(':') ? at(BLOCK, s, at(/[ \t]*/y, s, i)![0].length + i) : null;
      if (block) { let j = block.index + block[0].length; const deep = at(/[ \t]*/y, s, j)![0].length; if (deep) { const first = j + deep; while (j < s.length && (at(/[ \t]*/y, s, j)![0].length >= deep || s[j] === '\n')) { const e = s.indexOf('\n', j); if (e < 0) { j = s.length; break; } j = e + 1; } cut(first, s[j - 1] === '\n' ? j - 1 : j); name.lastIndex = from; continue; } }
      while (s[i] === '*') i++; const tag = at(/\s{0,40}(?:!!str|&\w{1,30})(?=\s)/y, s, i); if (tag) i += tag[0].length; let v = i; while (space(s[v])) v++; const sameLine = !s.slice(i, v).includes('\n'); if (sameLine && s.startsWith('**', v)) v += 2;
      // In `print("Password: ");` the quote behind the sign only ends the text around it.
      const q = s[v]!; const inside = TWIN[q] && !closed.includes(q) && at(/["'`]\s*(?:[);,+\]}]|<<|\n|$)/y, s, v) && (s.slice(Math.max(0, start - 300), start).split('\n').at(-1)!.split(q).length - 1) % 2 === 1; if (inside) { name.lastIndex = v + 1; continue; }
      const more = (j: number) => { if (held) return; /* `"abc" + "def"`, `a || "def"`, `x ? "abc" : y` */ let done = j; const stop = Math.min(s.length, j + 300); for (; j < stop && !';\n,'.includes(s[j]!); j++) { const q2 = s[j] === '"' || s[j] === "'" ? quoted(s, j) : null; if (!q2) continue; if (q2.to - q2.from > 1) cut(q2.from, q2.to); done = q2.end; j = q2.end - 1; } name.lastIndex = Math.max(done, name.lastIndex); };
      let hit = text(s, v); const packed = s[v] === '\\'; if (hit) { if (loose && hit.to - hit.from < 2) continue; let done = v; while (hit) { if (hit.to > hit.from) cut(hit.from, hit.to); done = hit.end; let j = done; while (blank(s[j])) j++; hit = packed ? (s[j] === '\\' ? quoted(s, j) : null) : j > done || s[j] === '"' ? quoted(s, j) : null; } name.lastIndex = Math.max(done, v + 1); if (at(/\s{0,40}(?:\+|\|\||\?|or\b)/y, s, done)) more(done); continue; }
      const bytes = at(BYTES, s, v); if (bytes) { cut(v + 1, v + bytes[0].length - 1); name.lastIndex = from; continue; }
      const lua = at(/\[\[([^\]"'[,]{1,400})\]\]/y, s, v); if (lua) { cut(v + 2, v + 2 + lua[1]!.length); name.lastIndex = from; continue; }
      if (s[v] === '{' || s[v] === '[' || (s[v] === '(' && at(/\(\s*["']/y, s, v))) {
        const solid = at(/[{[]([^\s:="',{}[\]]{3,80})[}\]]/y, s, v); if (solid && sameLine && !NONE.test(solid[1]!)) { cut(v + 1, v + solid[0].length - 1); name.lastIndex = from; continue; }
        // Every text up to the bracket that closes it. A text with a `:` behind it is a name.
        const stop = Math.min(s.length, v + 1500); let depth = 0; let did = false; let j = v; /* Where the last whole entry ends. */ let whole = v + 1; const arrow = sign[0] === '=>' && !closed && !before.endsWith(':') && s[v] === '{'; if (v >= empty && !arrow && !(loose && s[v] === '{')) for (; j < stop; j++) { const c = s[j]!; if ('{[('.includes(c)) { depth++; whole = j + 1; } else if ('}])'.includes(c)) { whole = j + 1; if (!--depth) break; } else if (c === ',' || c === '\n') { if (c === ',') whole = j + 1; } else if (c === '"' || c === "'" || c === '`' || (c === '\\' && '"\''.includes(s[j + 1] ?? ' '))) { let q3 = quoted(s, j, stop)!; if (q3.end >= stop) q3 = quoted(s, j)!; if (!at(/\s{0,20}(?::|=>)/y, s, q3.end)) { if (q3.to > q3.from) { cut(q3.from, q3.to); did = true; } whole = q3.end; } j = q3.end - 1; } else if ((c === ':' || c === '=') && !/[:=>]/.test(s[j + 1] ?? ' ')) { /* `password: x1y2` beside `user: "bob"`: a value without quotes, behind a secret name. */ const own = /([A-Za-z_][\w-]{0,60})\\{0,3}["'`]?\s{0,5}$/.exec(s.slice(Math.max(v, j - 70), j)); let b = j + 1; while (blank(s[b])) b++; if (own && secretName(own[1]!) && !TWIN[s[b]!] && !/[\s\\{[(]/.test(s[b] ?? ' ')) { const e = word(s, b); const w = s.slice(b, Math.min(e, b + 200)); if (e - b > 2 && !NONE.test(w) && !/^(?:\$\{|!secret)/.test(w) && !(CODE.test(w) && ends(s[e])) && !/^[\w.]*\($/.test(w)) { cut(b, e); did = true; whole = e; j = e - 1; } } } }
        if (j >= stop && j < s.length) j = Math.max(whole, from);
        if (did) { name.lastIndex = Math.min(j, s.length); continue; } /* Nothing is in there, so it is not searched again. */ empty = Math.max(empty, j); const e = word(s, v); if (!sameLine || e - v < 6 || !/^[{[][^\s"'=:]*$/.test(s.slice(v, Math.min(e, v + 200))) || !/\d/.test(s.slice(v, e)) || '}]'.includes(s[e] ?? ' ')) continue; cut(v, e); name.lastIndex = e; continue;
      }
      if (!sameLine) { const list = at(/[ \t]*- +/y, s, s.lastIndexOf('\n', v) + 1); const alone = at(/[^\s=:"'{}[\]();,]{6,64}(?=[ \t]*(?:\r?\n|$))/y, s, v); if (alone && !list && /[a-zA-Z]/.test(alone[0]) && /\d/.test(alone[0]) && !at(/[ \t]*\r?\n[ \t]*\r?\n/y, s, i)) { cut(v, v + alone[0].length); name.lastIndex = from; continue; } if (!list || sign[0] !== ':') continue; let n = v + 2; for (;;) { while (blank(s[n])) n++; const q4 = s[n] === '"' || s[n] === "'" ? quoted(s, n) : null; const e = q4 ? q4.end : word(s, n); if (q4) { if (q4.to > q4.from) cut(q4.from, q4.to); } else if (s[e - 1] === ':' && space(s[e])) break; /* `- name: x` */ else if (e - n > 2) cut(n, e); const more = at(/[ \t]*(?:#[^\n]{0,200})?\r?\n(?:[ \t]*\r?\n)?[ \t]*- +/y, s, Math.max(e, n)); if (!more) break; n = more.index + more[0].length; } name.lastIndex = Math.max(from, end); continue; } const e = word(s, v); const w = s.slice(v, Math.min(e, v + 200)); 
      // A line of a settings file: a password may have several words. It ends with the line, or before a remark.
      const own = !loose && !kind && !pair && /^[:=]$/.test(sign[0]) && !/^\d{0,2}$/.test(w) && /(?:^|\n)[ \t]*(?:- |export |\*\*|["'])?(?:\w{1,20} )?$/.test(before) ? at(/[^\n]{1,400}?(?=[ \t]*(?:\r?\n|$|[ \t](?:#|;|\/\/)))/y, s, v) : null; const rest = own && v + own[0].length > e && blank(s[e]) && !/[;{,)]$|["`]|(?<!\w)'|'(?!\w)/.test(own[0]) && !NONE.test(w.replace(/[.,;:]+$/, '')) ? v + own[0].length : 0; if (rest && e - v < 3) { cut(v, rest); name.lastIndex = rest; continue; }
      if (/^(?:-|\u2013|\u2014)$/.test(sign[0]) && /^[\d.]+$/.test(w)) continue; if (/^pass$/i.test(long) && /^\d+(?:\.\d+)?(?:[a-zA-Z%μΩ]{1,3})?$/.test(w) && /[.a-zA-Z%μΩ]/.test(w)) continue; if (sign[0].includes('=') && !loose && (e - v < 3 || (CODE.test(w) && ends(s[e])))) { more(v); continue; } if (e - v < 3 || NONE.test(w.replace(/[.,;:]+$/, '')) || /^(?:\$\{\w+\}?$|!secret|<\w[^>]{0,60}>?$)/.test(w) || (/key$/i.test(long) && REF.test(w)) || (sign[0].includes('=') && CODE.test(w) && ends(s[e]))) continue; if (rest) { cut(v, rest); name.lastIndex = rest; continue; } cut(v, e); name.lastIndex = e; if (sign[0].includes('=') && !loose && at(/[ \t]*(?:["'(]|[\w.]{1,40}\(|\|\||\?|\+|or\b)/y, s, e)) more(e); continue;
    }
    // Without a sign: `#define NAME x`, `NAME "x"`, `f(name, "x")`, `name("x")`, a cell of a table, and "the password x1y2z3".
    if (/[,({]/.test(s[i] ?? '')) { if (loose && !at(/[,({]\s{0,20}["'][^"'\s]{8,}["']/y, s, i)) continue; if ((s[i] === ',' && !(closed && /\((?:[\w.&*]{1,40}|\\?["'][^"'\n]{0,40}["']),\s{0,20}\\?["']$/.test(before)) && !/[({[]\s{0,20}(?:\([\w ]{1,30}\*{0,2}\)\s{0,3})?["'&*\\]{0,3}(?:\w{1,30}(?:\.|->|::)){0,3}["']?$|(?:^|\n)["']?$/.test(before))) continue; let v = i + 1; while (space(s[v])) v++; const hit = text(s, v); if (hit && hit.to - hit.from > 1) { cut(hit.from, hit.to); name.lastIndex = hit.end; } continue; }
    if (s[i] === '|' && line) { const row = s.slice(Math.max(0, start - 300), start).split('\n').at(-1)!; let v = i + 1; while (blank(s[v]) || s[v] === '`') v++; const e = word(s, v); if (/^\s*\|/.test(row) && !/^pass$/i.test(long) && e - v > 2 && !NONE.test(s.slice(v, Math.min(e, v + 200))) && !/^-+\|?$/.test(s.slice(v, Math.min(e, v + 200)))) { cut(v, e); name.lastIndex = e; } continue; }
    if (s[i] === '>' && s[i + 1] && !/[\s=<]/.test(s[i + 1]!)) { const e = word(s, i + 1); if (e - i > 3) { cut(i + 1, e); name.lastIndex = e; } continue; }
    if (!line || i === near || (loose && !COMMAND.test(before))) continue; if (/^(?:pass|pwd)$/i.test(long) && !COMMAND.test(before)) continue; if (TWIN[s[i]!] || s[i] === '\\') { const hit = quoted(s, i); if (hit && hit.to > hit.from) { cut(hit.from, hit.to); name.lastIndex = hit.end; } continue; }
    if (COMMAND.test(before)) { const v = text(s, i); if (v) { cut(v.from, v.to); name.lastIndex = v.end; continue; } const e = word(s, i); if (e - i > 2) { cut(i, e); name.lastIndex = e; } continue; }
    const mixed = /passw|passphrase|passcode|pwd/i.test(long) ? at(MIXED, s, i) : null; if (mixed) { cut(i, i + mixed[0].length); name.lastIndex = from; }
  }
  return out + s.slice(from);
}
/** `WiFi.begin("name", "password")`, `client.connect("id", "user", "password")`: what stands behind the name of the network or the user. */
function calls(s: string): string {
  const call = /\b(\w{1,40})(?:\([^()\n]{0,40}\))?(?:\.|->)(begin(?!Multicast|Packet)\w{0,20}|\w{0,12}AP|connect|autoConnect|setCredentials|username_pw_set|authenticate|setAuthorization|create)\s{0,20}\(|\b\w{0,30}mqtt\w{0,30}(?: \w{1,30})?\s{0,3}\(/gi; let out = ''; let from = 0; let m: RegExpExecArray | null;
  while ((m = call.exec(s))) {
    if (!m[1] && /publish|subscribe|topic|callback/i.test(m[0])) continue; const who = m[1] ?? ''; const what = (m[2] ?? '').toLowerCase(); const words = pieces(who); const net = /wi-?fi|wlan/i.test(who) || !(/^begin/.test(what) && /station/i.test(who)) && words.some((w) => /^(?:sta|nic|ap|wm|station|radio)$/.test(w)); const free = !net && what === 'connect'; const keep = !m[1] ? 3 : /^(?:setcred|username|authent|setauth)/.test(what) ? 1 : what === 'create' ? net ? 1 : 99 : net ? 1 : free ? 2 : /blynk/i.test(who) ? 0 : 99; const open = m.index + m[0].length; call.lastIndex = open; if (keep > 9) continue;
    const stop = Math.min(s.length, open + 700); const found: { from: number; to: number; arg: number }[] = []; let arg = 0; let depth = 0; let i = open;
    for (; i < stop; i++) { const c = s[i]!; if (c === '"' || c === "'" || (c === '\\' && (s[i + 1] === '"' || s[i + 1] === "'"))) { const q = quoted(s, i, Math.max(stop, i + 1))!; const as = arg >= keep && /[= ]/.test(s[i - 1]!) ? /(\w+)\s{0,5}=\s{0,5}$/.exec(s.slice(Math.max(open, i - 50), i)) : null; if (arg >= keep && q.to > q.from && s[i - 1] !== '[' && (!as || secretName(as[1]!) || /^(?:key|auth|psk)$/i.test(as[1]!))) found.push({ from: q.from, to: q.to, arg }); i = q.end - 1; } else if (c === '/' && s[i + 1] === '*') { const e = s.slice(i, stop).indexOf('*/'); i = e < 0 ? stop : i + e + 1; } else if (c === '/' && s[i + 1] === '/') { const e = s.slice(i, stop).indexOf('\n'); i = e < 0 ? stop : i + e; } else if (c === '(') depth++; else if (c === ')') { if (!depth--) break; } else if (c === ',' && !depth) arg++; else if (c === ';') break; }
    // The third argument of a client is its password. What follows is its last will, which is no secret.
    for (const f of found) { if (free && f.arg > 2) continue; out += s.slice(from, f.from) + GONE; from = f.to; } call.lastIndex = Math.max(open, from);
  }
  return out + s.slice(from);
}
const odd = (x: string) => /\d/.test(x) && /[a-z]/.test(x) && /[A-Z]/.test(x);
const REST: [RegExp, string | ((...m: string[]) => string)][] = [
  [/\bbearer\s{1,5}[\w.~+/-]{8,}=*/gi, 'bearer [removed]'], [/(\bpin code\s{0,5}(?:\bis\b|:=|=|:)?\s{0,5})\d{4,8}\b/gi, '$1[removed]'], [/[\w.+-]{1,64}@(?:[\w-]+\.)+[A-Za-z]{2,}\b/g, '[address removed]'], [/(?:\/Users|\/home)\/[^/\s"']+/g, '~'], [/\b[A-Za-z]:\\Users\\[^\\\s"']+/g, '~'],
  // Long random text. Names of parts have dashes and are shorter. In a web address, each piece of the path is judged by itself.
  [/[A-Za-z0-9+/_]{32,}={0,2}/g, (m, at, all) => { const web = m!.includes('/') && /https?:\/\/[^\s"'<>]*$/.test(all!.slice(Math.max(0, Number(at) - 300), Number(at))); return (web ? m!.split('/').some((x) => x.length >= 32 && odd(x)) : odd(m!)) ? '[long code removed]' : m!; }], [/(?<!"sha256": ")\b[0-9a-f]{40,}\b/gi, '[long code removed]'],
];
/** Names such as "sk6812_rgbw_strip" and "rk3588-evaluation-board" are parts. */
const part = (m: string) => /^(?:sk|pk|rk|hf)/.test(m) && !m.split(/[-_]/).some((x) => x.length >= 16) && !odd(m);
const FIRST: [RegExp, string | ((...m: string[]) => string)][] = [
  [/-----BEGIN [A-Z ]{0,40}PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z ]{0,40}PRIVATE KEY(?: BLOCK)?-----|$)/g, '[key removed]'], [/\b(?:sk|pk|rk|ghp|gho|ghu|ghs|github_pat|glpat|xox[abps]|hf|AKIA|AIza)[-_A-Za-z0-9]{12,}/g, (m) => (part(m!) ? m! : '[key removed]')], [/(?<![\w-])ey[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*/g, '[key removed]'],
  [/(\bencryption:[ \t]{0,20}\r?\n[ \t]{1,20}key:[ \t]{0,40})[^\s#]{3,200}/g, '$1[removed]'], [/(\bcurl\b[^\n]{0,200}? (?:-u|--user)[ =]{1,3}["']?[^\s:"']{1,64}:)[^\s"']{1,200}/g, '$1[removed]'], [/(\bsshpass[ \t]{1,5}-p[ \t]{0,5})[^\s]{1,200}/g, '$1[removed]'], [/(\bmosquitto_[a-z]{3}\b[^\n]{0,300}? -P[ \t]{1,5})[^\s]{1,200}/g, '$1[removed]'],
  [/(\bwpa_passphrase[ \t]{1,5}[^\s]{1,64}[ \t]{1,5})[^\s]{1,200}/g, '$1[removed]'],
  // A name and a password in an address, whatever the address is for.
  [/(\b[a-z][a-z0-9+.-]{1,20}:\/\/)[^/\s:@"']{0,200}:(?!\d{1,5}\/)[^\s"<>]{1,200}@/gi, '$1'],
];
const swap = (s: string, l: [RegExp, string | ((...m: string[]) => string)][]) => l.reduce((t, [re, to]) => t.replace(re, to as string), s);
/** A table in Markdown with a column named "Password". */
function tables(s: string): string {
  if (!s.includes('|')) return s; const l = s.split('\n'); let cols: number[] = [];
  for (let i = 0; i < l.length; i++) { const x = l[i]!; if (!/^\s*\|/.test(x)) { cols = []; continue; } if (/^[\s:|-]+$/.test(x)) { cols = (l[i - 1] ?? '').split('|').flatMap((c, n) => (n && /^\s*\|/.test(l[i - 1]!) && !/^\W*pass\W*$/i.test(c) && c.length < 80 && secretName(c.replace(/[*`_\s]+$/, '')) ? [n] : [])); continue; } if (cols.length) l[i] = x.split('|').map((c, n) => (cols.includes(n) && c.trim().length > 2 && !NONE.test(c.trim()) ? ` ${GONE} ` : c)).join('|'); }
  return l.join('\n');
}
export const redact = (t: string): string => { const r = swap(named(calls(tables(swap(unmark(t).replaceAll(homedir(), '~'), FIRST)))), REST); seen = { s: '', a: 0, b: -1 }; return r; };

/** The same for everything inside of an answer. Each text is looked at by itself, because quotes and line ends look different once they are packed. */
export const redactAll = (v: unknown, key = '', hide = false): unknown => {
  const secret = hide || (!!key && secretName(key)); if (typeof v === 'string') return key === 'sha256' && /^[0-9a-f]{64}$/.test(v) ? v : secret && v ? GONE : redact(v); if (typeof v === 'number' && secret && key !== 'pass') return GONE;
  if (Array.isArray(v)) return v.map((x) => redactAll(x, key, secret)); if (!v || typeof v !== 'object') return v; const o = v as Record<string, unknown>; /* { name: "password", value: "x" } */ const called = ['name', 'key', 'id'].some((k) => typeof o[k] === 'string' && (o[k] as string).length < 80 && secretName(o[k] as string));
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [redact(k), redactAll(x, k, secret || (called && /^(?:value|default)$/i.test(k)))]));
};
