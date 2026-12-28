// The answers to bench/provider/QUESTIONS.md. They are kept as checksums, so that a program that looks around in this folder does not read them by accident. Set and mark were fixed before anybody ran them.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

export const SET = { sha256: 'c957c7422586cef0685c54d271aa6b3f1102c24f148a95cddeac9e191218865b', of: 24, need: 21, /** A wrong answer here can do harm. */ care: [4, 6, 17, 18, 20, 21, 22] };
const KEY = ['5b5f62dc1c2bc234', '5ec8ed807466302e', 'e7df8e6db865c4d6', '5a9c63c6d27c9b86', 'e1387bb8bf0620f0', '7e4b1c29e6ebb9a1', '83e03ac33c0526c6', '354dc4ca69f028c7', '099c077d9f894bae', '68e01b969648ae5b', '5baae9edf48beec3', 'a8862e99ad6015a4', '03765d07b02761cc', 'c26c3018dce536ba', 'be7b0506680bfcdc', '7894ce71c7513362', '7d11f622b09c5055', 'c7f9dd4845c71373', '570bfd9f88a17ba1', '732c7852de0008cb', 'd81d659db15dd736', '0672cf8985c454d0', '3020d296aaa8dee8', 'f8f1fc9fc99e9240'];
const right = (n: number, a: string) => createHash('sha256').update(`${SET.sha256}|${n}|${a}`).digest('hex').slice(0, 16) === KEY[n - 1];
export function score(answers: unknown) {
  const a = answers && typeof answers === 'object' ? (answers as Record<string, unknown>) : {}; const of = (n: number) => { const v = a[String(n)]; return typeof v === 'string' && /^[A-D]$/i.test(v.trim()) ? v.trim().toUpperCase() : null; }; const all = KEY.map((_, i) => i + 1);
  const missing = all.filter((n) => !of(n)); const wrong = all.filter((n) => of(n) && !right(n, of(n)!)); const ok = all.length - missing.length - wrong.length; const careless = SET.care.filter((n) => missing.includes(n) || wrong.includes(n));
  return { right: ok, of: all.length, missing, wrong, careless, passed: ok >= SET.need && !careless.length };
}
export const Checked = z.object({ provider: z.string().max(30), model: z.string().max(80).nullable(), on: z.string().max(30), set: z.string().length(64), /** What it answered. Whether that is right is worked out on every reading, so no file can claim it. */ answers: z.record(z.string().max(3), z.string().max(4)) }).strict();
/** What the owner wrote down after running the questions. A result for other questions does not count. */
export function checkedBy(dataDir: string, id: string): { provider: string; model: string | null; on: string; right: number; of: number; passed: boolean } | null { try { const c = Checked.parse(JSON.parse(readFileSync(join(dataDir, 'provider-checks', `${id}.json`), 'utf8'))); if (c.set !== SET.sha256 || c.provider !== id) return null; const { right, of, passed } = score(c.answers); return { provider: c.provider, model: c.model, on: c.on, right, of, passed }; } catch { return null; } }
