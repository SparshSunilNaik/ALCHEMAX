// Looks through every file git would publish for secrets, personal paths and device identifiers. Exits 1 when it finds any.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir, hostname, userInfo } from 'node:os';
import { basename, join } from 'node:path';
import { ROOT } from '../src/server/engine.ts';

const git = (...a: string[]) => execFileSync('git', a, { cwd: ROOT, maxBuffer: 200e6 });
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RULES: [string, RegExp][] = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/], ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/], ['API key', /\b(?:sk|pk|rk)-(?:ant-|proj-|live-)?[A-Za-z0-9_-]{24,}/], ['AWS key', /\bAKIA[0-9A-Z]{16}\b/], ['Google key', /\bAIza[0-9A-Za-z_-]{35}\b/], ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['session link', /\/open\?key=[0-9a-f]{32,}/], ['home folder', new RegExp(`${esc(homedir())}|/Users/${esc(userInfo().username)}\\b`)], ['computer name', new RegExp(`\\b${esc(hostname().replace(/\.local$/, ''))}\\b`)], ['private network address', /\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/], ['hardware address', /\b(?:[0-9A-F]{2}:){5}[0-9A-F]{2}\b/i], ['email address', /\b[\w.+-]+@(?!users\.noreply\.github\.com|example\.(?:com|org))[a-z0-9-]+\.(?:com|in|org|net|edu|ac\.in)\b/i],
];
const FORBIDDEN = /(^|\/)(\.env(\..*)?|data\/|.*\.(db|db-wal|sqlite|pem|key|p12)$|(session-token|provider-keys\.json)$|data[.-][^/]*\/|.*\.partial\/|.*\.db\.[^/]*$)/;
const files = [...new Set([...git('ls-files', '-z').toString().split('\0'), ...git('ls-files', '-z', '--others', '--exclude-standard').toString().split('\0')])].filter(Boolean);
const found: string[] = [];
for (const f of files) {
  if (FORBIDDEN.test(f)) found.push(`${f}: this kind of file must not be published`);
  let b: Buffer; try { b = readFileSync(join(ROOT, f)); } catch { continue; } // deleted but still listed
  if (f === 'package-lock.json') continue; // public registry metadata only
  if (b.length > 3_000_000) found.push(`${f}: larger than 3 MB`);
  const t = b.toString(b.includes(0) ? 'latin1' : 'utf8'); for (const [n, re] of RULES) { const m = re.exec(t); if (m && !(b.includes(0) && !['home folder', 'computer name'].includes(n))) found.push(`${f}:${t.slice(0, m.index).split('\n').length}: ${n}`); }
}
if (process.argv.includes('--history')) { const log = git('log', '-p', '--all', '--no-color', '--', '.', ':!package-lock.json').toString('latin1'); for (const [n, re] of RULES) if (re.test(log)) found.push(`git history: ${n}`); }
if (found.length) { console.error(found.join('\n')); process.exit(1); }
console.log(`${files.length} files checked, nothing private found. (${basename(ROOT)})`);
