// Where parts can be looked up. Each source says what it is, what leaves this computer, and whether it works right now.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { Origin } from '../../core/extract.ts';
import { exactVariant, match, words } from '../../core/identity.ts';
import { NetError, type Net } from './net.ts';

export interface Site { id: string; name: string; origin: Origin; hosts: string[]; maps?: string[]; /** A page that lists products, for makers whose sitemap leaves them out. */ lists?: string[]; want: RegExp; not?: RegExp; children?: RegExp; boards?: string; /** A packed KiCad symbol library: exact part names with the address of the datasheet. */ symbols?: string; /** What to say about every address from here. */ note?: string }
const LANG = /\/(en-[a-z]{2}|zh|zh-cn|cn|de|fr|es|it|ja|jp|ko|pt|pt-br|ru|nl|pl|tr|id|vi|ar)(\/|$)/i;
const CHAFF = /\/(blog|blogs|news|tag|tags|author|category|collections|forum|events?|careers?|jobs|press|legal|policies|account|cart|search|testimonials?)(\/|$)/i;
/** Lists that the makers publish for programs. They are kept here, so looking something up in them tells nobody what you are looking for. */
export const SITES: Site[] = [
  { id: 'raspberrypi', name: 'Raspberry Pi', origin: 'maker', hosts: ['raspberrypi.com', 'raspberrypi.org'], lists: ['https://www.raspberrypi.com/products/'], want: /\/products\/[^/]+\/?$/ },
  { id: 'espressif', name: 'Espressif', origin: 'maker', hosts: ['espressif.com'], maps: ['https://www.espressif.com/sitemap.xml'], want: /\/(products|dev-board)/ },
  { id: 'arduino', name: 'Arduino', origin: 'maker', hosts: ['arduino.cc'], maps: ['https://docs.arduino.cc/sitemap-0.xml', 'https://store.arduino.cc/sitemap.xml'], children: /products/, want: /\/(hardware|products)\/[^/]+\/?$/ },
  { id: 'sparkfun', name: 'SparkFun', origin: 'maker', hosts: ['sparkfun.com'], maps: ['https://www.sparkfun.com/media/sitemap.xml'], want: /sparkfun\.com\/[^/]+(\.html)?$/ },
  { id: 'seeed', name: 'Seeed Studio', origin: 'maker', hosts: ['seeedstudio.com'], maps: ['https://www.seeedstudio.com/sitemap.xml', 'https://wiki.seeedstudio.com/sitemap.xml'], want: /./ },
  { id: 'waveshare', name: 'Waveshare', origin: 'maker', hosts: ['waveshare.com', 'waveshare.net'], maps: ['https://www.waveshare.com/sitemap.xml', 'https://docs.waveshare.com/sitemap.xml'], want: /./ },
  { id: 'm5stack', name: 'M5Stack', origin: 'maker', hosts: ['m5stack.com'], maps: ['https://docs.m5stack.com/sitemap.xml'], want: /\/en\/|\/products\// },
  { id: 'lilygo', name: 'LILYGO', origin: 'maker', hosts: ['lilygo.cc'], maps: ['https://lilygo.cc/sitemap.xml'], children: /products/, want: /\/products\// },
  { id: 'beagle', name: 'BeagleBoard', origin: 'maker', hosts: ['beagleboard.org'], maps: ['https://www.beagleboard.org/product-sitemap.xml'], want: /./ },
  { id: 'radxa', name: 'Radxa', origin: 'maker', hosts: ['radxa.com'], maps: ['https://docs.radxa.com/sitemap.xml'], want: /./ },
  { id: 'elecrow', name: 'Elecrow', origin: 'seller', hosts: ['elecrow.com'], maps: ['https://www.elecrow.com/sitemap.xml'], want: /\.html$/ },
  { id: 'pimoroni', name: 'Pimoroni', origin: 'seller', hosts: ['pimoroni.com'], maps: ['https://shop.pimoroni.com/sitemap.xml'], children: /products/, want: /\/products\// },
  { id: 'pihut', name: 'The Pi Hut', origin: 'seller', hosts: ['thepihut.com'], maps: ['https://thepihut.com/sitemap.xml'], children: /products/, want: /\/products\// },
  { id: 'platformio', name: 'PlatformIO board list', origin: 'third-party', hosts: ['platformio.org'], boards: 'https://api.registry.platformio.org/v2/boards', want: /./ },
  // The project's own copy on GitHub. It is from 2021 and complete in one download, about 3 MB. The data is CC BY-SA 4.0 and stays in the cache of this computer.
  { id: 'kicad', name: 'KiCad symbol library', origin: 'third-party', hosts: [], symbols: 'https://codeload.github.com/KiCad/kicad-symbols/tar.gz/refs/heads/master', want: /./, note: 'The address comes from the KiCad library of 2021 and may have moved.' },
];
const MAKER_HOSTS = ['bosch-sensortec.com', 'ti.com', 'st.com', 'nxp.com', 'microchip.com', 'analog.com', 'sensirion.com', 'noctua.at', 'pololu.com', 'solomon-systech.com', 'nordicsemi.com', 'infineon.com', 'onsemi.com', 'murata.com', 'vishay.com', 'diodes.com', 'nvidia.com', 'pine64.org', 'orangepi.org', 'hardkernel.com', 'dfrobot.com', 'adafruit.com', 'pjrc.com', 'maxbotix.com', 'melexis.com', 'jst.com', 'molex.com', 'te.com', 'sandisk.com', 'samsung.com', 'kingston.com', 'westerndigital.com', 'meanwell.com', 'wago.com', 'sunon.com', 'deltaww.com'];
const SELLER_HOSTS = ['digikey.com', 'mouser.com', 'farnell.com', 'newark.com', 'rs-online.com', 'amazon.com', 'aliexpress.com', 'robu.in', 'reichelt.com', 'berrybase.de', 'lcsc.com', 'arrow.com', 'botland.store', 'kiwi-electronics.com', 'coolcomponents.co.uk', 'ebay.com'];
const under = (host: string, list: string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));
/** Names that belong to one maker, wherever they appear at the start of a title. */
const BRANDS: [string, RegExp][] = [['raspberrypi', /^(raspberry\s*pi|rpi)\b/i], ['arduino', /^arduino\b/i], ['beagle', /^(beagle|pocketbeagle)/i], ['espressif', /^(espressif\b|esp(32|8266)[\w-]*-devkit)/i], ['sparkfun', /^sparkfun\b/i], ['seeed', /^(seeed|xiao|wio)\b/i], ['waveshare', /^waveshare\b/i], ['m5stack', /^m5(stack|stick|stamp|atom|core)/i], ['lilygo', /^(lilygo|ttgo)\b/i], ['radxa', /^radxa\b/i], ['adafruit', /^adafruit\b/i], ['nvidia', /^(nvidia|jetson)\b/i]];
const ownerOf = (name: string | undefined) => { const n = (name ?? '').trim().replace(/^(buy|get)\s+/i, '').replace(/^(an?|the|official|genuine|original)\s+/i, ''); return BRANDS.find(([, re]) => re.test(n))?.[0]; };
const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
/** Places on a maker's website where anybody can write, or where the maker only tells stories. */
const TALK = /forum|communit|discourse|^(e2e|e2echina|projecthub|create|blogs?|answers|questions|q-?(and-?|n)?a|discuss(ions?)?|wiki|reviews?|comments?|social|users?|groups|threads?|topics?|t|members?|authors?|ideas|uploads|devtalk|[~@].*|user:.*|devzone|ez|bbs|(view(topic|forum)|showthread|profile|memberlist)(\.php)?)$/;
/** The parts of a maker's address that are known to carry its own documents and products. Any other subdomain is not taken for the maker, because nobody here knows who writes there. */
const DESK = /^(www\d?|ww1|m|en|us|docs?|documentation|datasheets?|pip|pip-assets|assets|static|cdn|cdn-shop|cdn-learn|media|files|dl|downloads?|pdf|store|store-usa|estore|shop|products?|content|documents|docs-be|semiconductor|learn|developer|infocenter|ae-bst|resource|wiki|support)$/;
/** These two keep their own product manuals on a wiki that only they can edit. */
const OWN_WIKI = ['seeedstudio.com', 'waveshare.com'];
/** Makers that also sell the products of others. Without a sign that a product is theirs they count as a shop. */
const RESELL = ['sparkfun.com', 'seeedstudio.com', 'waveshare.com', 'adafruit.com', 'pololu.com', 'dfrobot.com'];
/** Makers whose address does not begin like their name. */
const KNOWN_AS: Record<string, string[]> = { ti: ['texas', 'national semiconductor'], st: ['stmicroelectronics'], hardkernel: ['odroid'], pjrc: ['teensy'], analog: ['maxim', 'linear technology', 'dallas semiconductor'], microchip: ['atmel', 'microsemi'], infineon: ['international rectifier', 'cypress'], onsemi: ['fairchild', 'on semiconductor'], nxp: ['freescale', 'philips semiconductors'] };
const decoded = (x: string) => { try { return decodeURIComponent(x); } catch { return x; } };
const talk = (host: string, path: string, query = '') => /[?&](topic|thread|forum|post|t|f)=/i.test(query) || /^\/t5(\/|$)/i.test(path) || [...host.split('.').slice(0, -2), ...path.split('/').filter(Boolean).map((x) => decoded(x).toLowerCase())].some((x) => TALK.test(x) && !(x === 'wiki' && under(host, OWN_WIKI)));
const sameMaker = (brand: string, here: string) => { const a = plain(brand); const first = a.split(' ')[0]!; const joined = a.replaceAll(' ', ''); const b = plain(here).replaceAll(' ', ''); return first === b || !!KNOWN_AS[here]?.some((k) => a === k || a.startsWith(`${k} `)) || (b.length > 3 && (joined.startsWith(b) || (first.length > 3 && b.startsWith(first)))); };
/** A host that belongs to a maker or a shop ALCHEMAX knows. */
export const knownHost = (url: string) => { try { const h = new URL(url).hostname.toLowerCase(); return SITES.some((s) => under(h, s.hosts)) || under(h, MAKER_HOSTS) || under(h, SELLER_HOSTS); } catch { return false; } };
export const siteOf = (url: string): Site | undefined => { let host = ''; try { host = new URL(url).hostname.toLowerCase(); } catch { return undefined; } return SITES.find((x) => under(host, x.hosts)); };
/** Who is speaking on this page. A guess from the address, which the owner can correct. Makers also write about and sell parts of other makers, and there they are not the maker: with any sign of that the weaker label is used, because only a maker's word counts as verified. A forum on a maker's website is not the maker either. */
export function originOf(url: string, about: { names?: (string | undefined)[]; brand?: string | undefined } = {}): Origin {
  let host = ''; let path = ''; let query = ''; try { const u = new URL(url); host = u.hostname.toLowerCase(); path = u.pathname; query = u.search; } catch { return 'third-party'; }
  const s = siteOf(url); const base: Origin = s ? s.origin : under(host, MAKER_HOSTS) ? 'maker' : under(host, SELLER_HOSTS) ? 'seller' : 'third-party'; if (talk(host, path, query)) return 'third-party'; if (base !== 'maker') return base; if (!host.split('.').slice(0, -2).every((x) => DESK.test(x))) return 'third-party';
  const here = s?.id ?? host.split('.').at(-2)!; const shop = under(host, RESELL); const other: Origin = shop ? 'seller' : 'third-party'; const names = about.names ?? [];
  const owner = [about.brand, ...names].map(ownerOf).find(Boolean); if (owner) return owner === here ? 'maker' : other;
  if (about.brand && plain(about.brand)) return sameMaker(about.brand, here) || (!!s && sameMaker(about.brand, s.name)) ? 'maker' : other;
  return shop && !names.some((n) => n && sameMaker(n, here)) ? 'seller' : 'maker';
}

export interface Hit { url: string; title: string; site: string; origin: Origin; provider: ProviderId; score: number; exact: boolean; note?: string }
export type ProviderId = 'library' | 'makers' | 'wikidata' | 'stackexchange' | 'github' | 'marginalia' | 'brave' | 'searxng' | 'address' | 'file' | 'model';
export interface Provider { id: ProviderId; name: string; what: string; sends: string; key: 'none' | 'optional' | 'required'; web: boolean; /** How far it reaches. Only "The whole web" is a general search. */ reach: string; home?: string }
export const PROVIDERS: Provider[] = [
  { id: 'library', name: 'Your library', what: 'The parts that come with ALCHEMAX and the ones you added.', sends: 'Nothing. It works without a connection.', reach: 'This computer', key: 'none', web: false },
  { id: 'makers', name: 'Maker and shop lists', what: `Product lists that ${SITES.length} makers, shops and registries publish for programs. ALCHEMAX keeps a copy and searches it here.`, sends: 'Nothing about your search. Only the lists themselves are downloaded, every two weeks at most.', reach: 'Pages of makers and shops', key: 'none', web: false },
  { id: 'address', name: 'A web address', what: 'Any public product page or datasheet you paste.', sends: 'One request to that site, as if you had opened the page.', reach: 'One page', key: 'none', web: false },
  { id: 'file', name: 'Your own files', what: 'Datasheets and saved pages from your disk.', sends: 'Nothing. It works without a connection.', reach: 'This computer', key: 'none', web: false },
  { id: 'wikidata', name: 'Wikidata', what: 'A free database. It helps to find the exact name, the maker and the official page.', sends: 'The words you type.', reach: 'Reference data', key: 'none', web: true, home: 'https://www.wikidata.org/' },
  { id: 'stackexchange', name: 'Electronics Stack Exchange', what: 'Questions and answers of engineers about parts and circuits. Good for experience, and no replacement for a datasheet. Free for 300 searches a day.', sends: 'The words you type.', reach: 'A community', key: 'none', web: true, home: 'https://api.stackexchange.com/docs' },
  { id: 'github', name: 'GitHub', what: 'Public projects: drivers, libraries and open board designs for a part. Free for a few searches a minute.', sends: 'The words you type.', reach: 'Public projects', key: 'none', web: true, home: 'https://docs.github.com/en/rest/search/search' },
  { id: 'marginalia', name: 'Marginalia Search', what: 'A small independent web search. Its shared free access is often used up, and then it answers nothing. A key of your own is free and is asked for by email.', sends: 'The words you type.', reach: 'A small part of the web', key: 'optional', web: true, home: 'https://about.marginalia-search.com/article/api/' },
  { id: 'brave', name: 'Brave Search', what: 'General web search with your own key. Brave may charge for it, so check your plan first.', sends: 'The words you type, with your key.', reach: 'The whole web', key: 'required', web: true, home: 'https://brave.com/search/api/' },
  { id: 'searxng', name: 'SearXNG', what: 'General web search through a public SearXNG server that you trust and that allows JSON answers.', sends: 'The words you type.', reach: 'The whole web', key: 'required', web: true, home: 'https://docs.searxng.org/' },
];
export type ProviderState = 'ready' | 'needs-setup' | 'resting' | 'failed' | 'untried' | 'off';
export interface ProviderNote { state: ProviderState; at: string; says: string }

/** An account number has a length for its country and a checksum. "SN74LVC8T245PWRG4" has neither. */
const ACCOUNTS: Record<string, number> = Object.fromEntries('AD24 AE23 AL28 AT20 AZ28 BA20 BE16 BG22 BH22 BR29 BY28 CH21 CR22 CY28 CZ24 DE22 DK18 DO28 EE20 EG29 ES24 FI18 FO18 FR27 GB22 GE22 GI23 GL18 GR27 GT28 HR21 HU28 IE22 IL23 IQ23 IS26 IT27 JO30 KW30 KZ20 LB28 LI21 LT20 LU20 LV21 MC27 MD24 ME22 MK19 MR27 MT31 MU30 NL18 NO15 PK24 PL28 PS29 PT25 QA29 RO24 RS22 SA24 SE24 SI19 SK24 SM27 TN24 TR26 UA29 VA22 XK20'.split(' ').map((x) => [x.slice(0, 2), Number(x.slice(2))]));
function noAccount(m: string): string {
  const n = ACCOUNTS[m.slice(0, 2)]; /* Written in groups of four and mostly digits, it is one as well, with or without a slip in it. */ if (/^\S{4}(?: \S{4}){3}/.test(m) && (m.match(/\d/g)?.length ?? 0) >= 12) return ' '; if (!n) return m; let end = 0; let flat = ''; while (end < m.length && flat.length < n) { if (m[end] !== ' ') flat += m[end]; end++; } if (flat.length < n) return m;
  let rest = 0; for (const c of flat.slice(4) + flat.slice(0, 4)) for (const d of String(Number.parseInt(c, 36))) rest = (rest * 10 + Number(d)) % 97; return rest === 1 ? ` ${m.slice(end)}` : m;
}
/** What may leave this computer as a search: short, and without web and email addresses, paths, network addresses, phone numbers and long codes. A serial number looks like a part number, so it cannot be told apart. The interface says that the words are sent. */
export function publicTerms(q: string): string { return q.replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).slice(0, 400).replace(/\S*@\S*/g, ' ').replace(/\\\\[^"'<>|]*?(?:\.\w{1,5}\b|(?=\s+(?:and|for|from|with|to|in)\b)|(?<=\\[^\\\s]{1,80})(?=\s[^\\]*$)|$)/g, ' ').replace(/\S+ ?[([]at[)\]] ?\S+/gi, ' ').replace(/(?:\$\{?[A-Z_]{2,}\}?|%[A-Za-z_]{3,}%)\S*/g, ' ').replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){2,3}(?:-[0-9a-f]{0,12})?\b/gi, ' ').replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, noAccount).replace(/\b[3-6]\d{3}(?:[ .-]\d{4}){3}\b|\b3\d{3}[ -]\d{6}[ -]\d{5}\b|\b\d{13,19}\b/g, ' ').replace(/\b[\w-]+(?:\.[\w-]+)*\.(?:local|lan|fritz\.box|internal|intranet|corp|home|localdomain|home\.arpa)\b\S*/gi, ' ').replace(/\S*(?:www\.|:\/\/)\S*/gi, ' ').replace(/(?:~|\/(?:Users|home|Volumes|private|tmp|var|etc|mnt|media|opt))\/[^"'<>|]*?(?:\.\w{1,5}\b|(?=\s+(?:and|for|from|with|to|in)\b)|$)/g, ' ').replace(/\S*(?<![A-Za-z0-9_])(?=[A-Za-z_]*\d)(?=\d*[A-Za-z_])[A-Za-z0-9_]{20,}\S*/g, ' ').replace(/\b(?:(?:gh[oprsu]|github_pat|glpat|sk|pk|xox[abp])[_-]|hf_)\S+/gi, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/\b[a-z]:\\\S*/gi, ' ').replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, ' ').replace(/\+\d[\d ()-]{7,20}\d/g, ' ').replace(/\(0\d{1,5}\)\s?\d{2,5}[ /-]?\d{2,8}/g, ' ').replace(/\b0\d{2,4}[/-]\d{3,4}[ -]?\d{3,6}\b|\b0\d{2,4} \d{5,8}\b|\b0\d \d{4} \d{4}\b|\b0\d{10,12}\b|(?:\b1[ .-])?(?:\(\d{3}\) ?|\b\d{3}-)\d{3}[ -]\d{4}\b/g, ' ').replace(/(?<![\w:])(?=[0-9a-f:]{0,40}::|(?:[0-9a-f]{1,4}:){4})[0-9a-f:]{3,45}/gi, ' ').replace(/\b[0-9a-f]{12,}\b/gi, ' ').replace(/(?:\/[\w.-]+){2,}/g, ' ').replace(/["<>{}|\\^`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100); }

const decode = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&(amp|lt|gt|quot|apos|#\d{1,6});/g, (_, e: string) => (e[0] === '#' ? (Number(e.slice(1)) > 31 && Number(e.slice(1)) < 0x10ffff ? String.fromCodePoint(Number(e.slice(1))) : '') : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e] ?? '')).trim();
const nameOf = (url: string) => { try { const seg = new URL(url).pathname.split('/').filter(Boolean); let last = seg.at(-1) ?? ''; if (/^(index|user_guide|introduction|overview|getting[-_]started|specification|datasheet)[\w.-]*$/i.test(last) && seg.length > 1) last = `${seg.at(-2)} ${last}`; return decodeURIComponent(last).replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160); } catch { return ''; } };
type Entry = [url: string, name: string, more?: string];
interface Shelf { site: string; at: string; entries: Entry[] }
const MAX_ENTRIES = 25_000; const FRESH_MS = 14 * 86_400_000;

export type LinkReader = (body: Buffer, signal: AbortSignal) => Promise<{ href: string; text: string }[]>;
/** Reads part names, descriptions and datasheet addresses out of the packed symbol library. Only the small description files are looked at. */
export function symbolList(packed: Buffer): Entry[] {
  const tar = gunzipSync(packed, { maxOutputLength: 80_000_000 }); const out: Entry[] = []; const seen = new Set<string>();
  for (let at = 0; at + 512 <= tar.length && out.length < MAX_ENTRIES;) {
    const name = tar.toString('latin1', at, at + 100).replace(/\0.*$/s, ''); const size = Number.parseInt(tar.toString('latin1', at + 124, at + 136), 8); if (!name || !Number.isFinite(size) || size < 0) break; const from = at + 512; at = from + Math.ceil(size / 512) * 512; if (!name.endsWith('.dcm') || size > 4_000_000) continue;
    for (const part of tar.toString('utf8', from, Math.min(from + size, tar.length)).split('\n$CMP ').slice(1)) {
      const rows = part.split('\n', 6); const id = rows[0]!.trim().slice(0, 80); const get = (k: string) => rows.slice(1).find((r) => r.startsWith(`${k} `))?.slice(2).trim() ?? ''; let url = ''; try { const u = new URL(get('F').replace(/^http:/, 'https:')); if (u.protocol === 'https:' && !u.username && !u.password && !u.port && /\.[a-z]{2,}$/i.test(u.hostname)) { u.hash = ''; url = u.href; } } catch { /* not an address */ }
      if (id && url && url.length < 400 && !seen.has(`${url} ${id}`)) { seen.add(`${url} ${id}`); out.push([url, id, `${get('D')} ${get('K')}`.replace(/\s+/g, ' ').trim().slice(0, 200)]); }
    }
  }
  return out;
}
export class MakerIndex {
  private dir: string; private net: Net; private sites: Site[]; private shelves = new Map<string, Shelf | null>(); notes = new Map<string, string>(); private busy: Promise<unknown> | null = null;
  /** Takes the links out of a page in a process of its own. */
  private readLinks: LinkReader;
  constructor(cacheDir: string, net: Net, sites = SITES, readLinks: LinkReader = async () => []) { this.dir = join(cacheDir, 'lists'); this.net = net; this.sites = sites; this.readLinks = readLinks; }
  private async links(body: Buffer, base: string, signal: AbortSignal) { return (await this.readLinks(body, signal)).flatMap((l) => { try { const u = new URL(l.href, base); u.hash = ''; return [{ url: u.href, text: l.text }]; } catch { return []; } }); }
  private shelf(id: string): Shelf | null { if (!this.shelves.has(id)) { const f = join(this.dir, `${id}.json`); let s: Shelf | null = null; try { if (existsSync(f)) { const v = JSON.parse(readFileSync(f, 'utf8')) as Shelf; if (Array.isArray(v.entries)) s = v; } } catch { /* a damaged copy is fetched again */ } this.shelves.set(id, s); } return this.shelves.get(id)!; }
  status() { return this.sites.map((s) => { const x = this.shelf(s.id); return { id: s.id, name: s.name, origin: s.origin, entries: x?.entries.length ?? 0, at: x?.at ?? null, stale: !!x && Date.now() - Date.parse(x.at) > FRESH_MS, problem: this.notes.get(s.id) ?? null }; }); }
  get entries() { return this.sites.reduce((n, s) => n + (this.shelf(s.id)?.entries.length ?? 0), 0); }
  /** Lists that are missing or old. */
  due(force = false) { return this.sites.filter((s) => { const x = this.shelf(s.id); return force || !x || Date.now() - Date.parse(x.at) > FRESH_MS; }); }
  /** Four sites at a time, one request at a time per site. A site that fails keeps its old copy. */
  async refresh(o: { force?: boolean; signal?: AbortSignal; budgetMs?: number } = {}): Promise<{ read: number; failed: string[] }> {
    if (this.busy) await this.busy.catch(() => undefined); const work = this.run(o); this.busy = work; try { return await work; } finally { if (this.busy === work) this.busy = null; }
  }
  private async run(o: { force?: boolean; signal?: AbortSignal; budgetMs?: number }) {
    const todo = this.due(o.force); const failed: string[] = []; let read = 0; const limit = AbortSignal.any([AbortSignal.timeout(o.budgetMs ?? 60_000), ...(o.signal ? [o.signal] : [])]); const queue = [...todo];
    await Promise.all(Array.from({ length: 4 }, async () => { for (let s = queue.shift(); s; s = queue.shift()) try { const entries = await this.fetchSite(s, limit); if (!entries.length) throw new NetError('type', 'The list was empty.'); mkdirSync(this.dir, { recursive: true, mode: 0o700 }); const shelf: Shelf = { site: s.id, at: new Date().toISOString(), entries }; const f = join(this.dir, `${s.id}.json`); writeFileSync(`${f}.tmp`, JSON.stringify(shelf), { mode: 0o600 }); renameSync(`${f}.tmp`, f); this.shelves.set(s.id, shelf); this.notes.delete(s.id); read++; } catch (e) { if (o.signal?.aborted) throw e; this.notes.set(s.id, e instanceof Error ? e.message : 'It could not be read.'); failed.push(s.name); } }));
    return { read, failed };
  }
  private async fetchSite(s: Site, signal: AbortSignal): Promise<Entry[]> {
    const out = new Map<string, Entry>(); const mine = (u: string) => { try { return under(new URL(u).hostname.toLowerCase(), s.hosts); } catch { return false; } };
    const put = (url: string, name: string, more?: string) => { if (out.size < MAX_ENTRIES && url.length < 400 && mine(url) && s.want.test(url) && !s.not?.test(url) && !LANG.test(new URL(url).pathname) && !CHAFF.test(new URL(url).pathname)) { const n = name.replace(/\s+/g, ' ').trim().slice(0, 200) || nameOf(url); if (n.length > 1 && !(out.get(url)?.[1].length ?? 0 > n.length)) out.set(url, more ? [url, n, more.slice(0, 120)] : [url, n]); } };
    if (s.boards) { const r = await this.net.get(s.boards, { purpose: `board list of ${s.name}`, mode: 'api', maxBytes: 4_000_000, signal, timeoutMs: 40_000 }); const list = JSON.parse(r.body.toString('utf8')) as { name?: string; vendor?: string; mcu?: string; url?: string }[]; for (const b of Array.isArray(list) ? list.slice(0, MAX_ENTRIES) : []) if (typeof b.url === 'string' && /^https?:/.test(b.url) && typeof b.name === 'string') out.set(`${b.url}#${b.name}`, [b.url.slice(0, 400), `${b.vendor && !b.name.toLowerCase().startsWith(String(b.vendor).toLowerCase()) ? `${b.vendor} ` : ''}${b.name}`.slice(0, 200), String(b.mcu ?? '').slice(0, 60)]); return [...out.values()]; }
    if (s.symbols) { const r = await this.net.get(s.symbols, { purpose: `part names of the ${s.name}`, mode: 'index', maxBytes: 12_000_000, signal, timeoutMs: 40_000 }); return symbolList(r.body); }
    let worked = false; let last: unknown = null;
    for (const first of s.maps ?? []) try {
      const queue = [first]; for (let n = 0; queue.length && n < 12; n++) { const r = await this.net.get(queue.shift()!, { purpose: `product list of ${s.name}`, mode: 'index', maxBytes: 30_000_000, signal, timeoutMs: 40_000 }); const xml = r.body.toString('utf8'); worked = true;
        if (/<sitemapindex/i.test(xml.slice(0, 2000))) { for (const m of xml.matchAll(/<loc>([^<]{1,600})<\/loc>/g)) { const u = decode(m[1]!); if (queue.length < 12 && mine(u) && (!s.children || s.children.test(u))) queue.push(u); } continue; }
        for (const m of xml.split(/<url[\s>]/).slice(1, MAX_ENTRIES + 1)) { const loc = /<loc>([^<]{1,700})<\/loc>/.exec(m)?.[1]; if (loc) put(decode(loc), decode(/<image:title>([^<]{1,300})<\/image:title>/.exec(m)?.[1] ?? '')); } }
    } catch (e) { last = e; if (signal.aborted) break; }
    for (const page of s.lists ?? []) try { const r = await this.net.get(page, { purpose: `product list of ${s.name}`, mode: 'index', maxBytes: 6_000_000, signal, timeoutMs: 25_000 }); worked = true; for (const l of await this.links(r.body, r.url, signal)) put(l.url, /user.?guide|getting.?started|^\s*v?\d+\.\d+\s*$/i.test(l.text) ? `${nameOf(l.url)} ${l.text}` : l.text.length > 3 && l.text.length < 90 ? `${l.text}` : ''); } catch (e) { last = e; if (signal.aborted) break; }
    if (!worked) throw last ?? new Error('Nothing was read.'); return [...out.values()];
  }
  search(q: string, max = 40): Hit[] {
    const hits: Hit[] = []; const asked = new Set(words(q)); /* Reading every name word by word is slow in long lists. A name that shares no word with the question is skipped first. */ const keys = [...asked].filter((x) => x.length > 1 && !['plus', 'inch'].includes(x)).map((x) => x.replace(/\./g, '')); const near = (s: string) => { if (!keys.length || /[^ -~]/.test(s)) return true; const t = s.toLowerCase().replace(/[^a-z0-9]+/g, ''); return keys.some((k) => t.includes(k)); };
    for (const s of this.sites) for (const [url, name, more] of this.shelf(s.id)?.entries ?? []) { if (!near(`${name} ${more ?? ''} ${s.name}`)) continue; const m = match(q, name, `${s.name} ${more ?? ''}`); const bare = m.score ? m : match(q, `${s.name} ${name}`, more); if (bare.score < 38) continue; const own = words(s.name).every((w) => asked.has(w)); const origin = originOf(url, { names: [name] }); hits.push({ url, title: name, site: s.name, origin, provider: 'makers', score: bare.score + (own ? 12 : 0) + (origin === 'maker' ? 4 : 0) - (/user.?guide|\/hardware\/|\/products?\//i.test(url) ? 0 : 3), exact: bare.exact, ...(bare.lacks.length || s.note ? { note: [bare.lacks.length ? `Its name does not say ${bare.lacks.join(' or ')}.` : '', s.note ?? ''].filter(Boolean).join(' ') } : {}) }); }
    const seen = new Set<string>(); return hits.sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score || a.title.length - b.title.length).filter((h) => { const k = h.url.replace(/[#?].*$/, ''); return !seen.has(k) && !!seen.add(k); }).slice(0, max);
  }
  knows(url: string) { return this.sites.some((s) => this.shelf(s.id)?.entries.some(([u]) => u === url)); }
}

const text = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, 4000).replace(/<[^<>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : ''); const webUrl = (x: unknown) => (typeof x === 'string' && /^https?:\/\//.test(x) && x.length < 500 ? x.replace(/^http:/, 'https:') : null);
/** Services that receive the words. Each one returns what it found or throws with a reason a person can read. */
export async function askWeb(id: ProviderId, q: string, net: Net, keys: Record<string, string>, signal?: AbortSignal, /** Called when a service asks for a pause, in seconds. */ rest?: (seconds: number) => void): Promise<Hit[]> {
  const opts = { purpose: `search with ${PROVIDERS.find((p) => p.id === id)!.name}`, mode: 'api' as const, maxBytes: 2_000_000, timeoutMs: 12_000, signal, okStatus: [401, 402, 403, 422, 429, 503] }; const get = async (url: string, headers?: Record<string, string>) => { const r = await net.get(url, { ...opts, ...(headers ? { headers } : {}) }); const spent = r.status === 403 && /rate limit/i.test(r.body.toString('utf8').slice(0, 600)); if (r.status === 429 || r.status === 503 || spent) throw new NetError('busy', 'Its limit is used up at the moment. Try again later, or use one of the other sources.', 429); if (r.status !== 200) throw new NetError('status', r.status === 422 || r.status === 401 || r.status === 403 ? 'It refused the request. Check the key.' : 'It did not accept the request.'); try { return JSON.parse(r.body.toString('utf8')) as Record<string, unknown>; } catch { throw new NetError('type', 'Its answer could not be read.'); } };
  const list = (rows: unknown, pick: (r: Record<string, unknown>) => { url: unknown; title: unknown; note: unknown }): Hit[] => (Array.isArray(rows) ? rows.slice(0, 20) : []).flatMap((r) => { if (!r || typeof r !== 'object') return []; const v = pick(r as Record<string, unknown>); const url = webUrl(v.url); const title = text(v.title, 200); if (!url || !title) return []; const m = match(q, title, text(v.note, 400)); return [{ url, title, site: new URL(url).hostname.replace(/^www\./, ''), origin: originOf(url, { names: [title] }), provider: id, score: m.score, exact: m.exact, ...(text(v.note, 240) ? { note: text(v.note, 240) } : {}) }]; });
  const e = encodeURIComponent(q);
  if (id === 'marginalia') { const v = await get(`https://api2.marginalia-search.com/search?query=${e}&count=20`, { 'API-Key': keys.marginalia || 'public' }); return list(v.results, (r) => ({ url: r.url, title: r.title, note: r.description })); }
  if (id === 'stackexchange') { const v = await get(`https://api.stackexchange.com/2.3/search/excerpts?site=electronics&order=desc&sort=relevance&pagesize=8&q=${e}`); if (typeof v.backoff === 'number' || v.quota_remaining === 0) rest?.(v.quota_remaining === 0 ? 86_400 : v.backoff as number); const seen = new Set<unknown>(); return list((Array.isArray(v.items) ? v.items : []).filter((r: { question_id?: unknown }) => typeof r?.question_id === 'number' && !seen.has(r.question_id) && !!seen.add(r.question_id)), (r) => ({ url: `https://electronics.stackexchange.com/questions/${String(r.question_id)}`, title: decode(text(r.title, 300)), note: `Discussion${r.has_accepted_answer === true ? ' with an accepted answer' : ''}.` })); }
  if (id === 'github') { const v = await get(`https://api.github.com/search/repositories?per_page=8&q=${e}`, { accept: 'application/vnd.github+json' }); return list(v.items, (r) => ({ url: r.html_url, title: r.full_name, note: r.description })); }
  if (id === 'brave') { if (!keys.brave) throw new NetError('off', 'Add your key first.'); const v = await get(`https://api.search.brave.com/res/v1/web/search?q=${e}&count=20`, { 'X-Subscription-Token': keys.brave }); return list((v.web as { results?: unknown } | undefined)?.results, (r) => ({ url: r.url, title: r.title, note: r.description })); }
  if (id === 'searxng') { if (!keys.searxng) throw new NetError('off', 'Add the address of a server first.'); const v = await get(`${keys.searxng.replace(/\/+$/, '')}/search?q=${e}&format=json`); if (Array.isArray(v.results) && !v.results.length && Array.isArray(v.unresponsive_engines) && v.unresponsive_engines.length) throw new NetError('busy', 'The server is there, but the search engines behind it did not answer. Try again later.', 429); return list(v.results, (r) => ({ url: r.url, title: r.title, note: r.content })); }
  if (id === 'wikidata') {
    /* It reports trouble inside an answer that looks fine. */ const fault = (x: Record<string, unknown>) => { const c = (x.error as { code?: unknown } | undefined)?.code; if (x.error) throw new NetError(c === 'ratelimited' || c === 'maxlag' ? 'busy' : 'status', c === 'ratelimited' || c === 'maxlag' ? 'It asked for a pause. Try again later.' : 'It answered with an error.', 429); };
    const api = 'https://www.wikidata.org/w/api.php?format=json&'; const v = await get(`${api}action=wbsearchentities&language=en&uselang=en&type=item&limit=8&search=${e}`); fault(v); const found = (Array.isArray(v.search) ? v.search : []).filter((x): x is { id: string; label?: string; description?: string } => !!x && typeof (x as { id?: unknown }).id === 'string' && /^Q\d+$/.test((x as { id: string }).id)); if (!found.length) return [];
    const d = await get(`${api}action=wbgetentities&props=claims&ids=${found.map((x) => x.id).join('%7C')}`); fault(d); const ents = (d.entities ?? {}) as Record<string, { claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]> }>;
    return found.flatMap((x) => { const site = webUrl(ents[x.id]?.claims?.P856?.[0]?.mainsnak?.datavalue?.value); const title = text(x.label, 200); if (!title || !site) return []; const m = match(q, title, text(x.description, 200)); return m.score < 40 ? [] : [{ url: site, title, site: new URL(site).hostname.replace(/^www\./, ''), origin: originOf(site, { names: [title] }), provider: 'wikidata' as const, score: m.score, exact: m.exact, note: `${text(x.description, 200)}. Official page according to Wikidata (${x.id}).` }]; });
  }
  return [];
}
/** The maker's own page of an exactly named model, when ALCHEMAX already knows its address. */
export function knownPage(q: string): Hit[] { const v = exactVariant(q); return v?.url ? [{ url: v.url, title: v.name, site: new URL(v.url).hostname.replace(/^www\./, ''), origin: 'maker', provider: 'makers', score: 130, exact: true, note: v.tell }] : []; }
