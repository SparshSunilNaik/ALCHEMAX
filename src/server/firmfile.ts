// Whether a program file that somebody proposes could be written. The page, a decision and the copy with waiting proposals all ask here, so that none of them promises what another one refuses.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { cleanRel, inside, sha256, UserError } from './files.ts';

export const FW_SKIP = /(^|\/)(build|\.pio|managed_components|__pycache__)(\/|$)/i;
export const TEXT_EXT = /\.(c|cc|cpp|cxx|h|hpp|ino|py|ini|txt|md|json|cmake|csv|yaml|yml|toml|ld|s)$/i;
/** What stands in the way of writing this file, or null. `under` is the text that a waiting proposal below would have put there. */
export function fileProblem(root: string, o: { path: string; replaces: string | null }, under?: string): string | null {
  try {
    const path = cleanRel(o.path); if (FW_SKIP.test(path) || !TEXT_EXT.test(path)) return 'Only source, configuration and text files can be proposed';
    if (under !== undefined) return sha256(under) === o.replaces ? null : 'The file changed since this was proposed'; if (!existsSync(root)) return o.replaces === null ? null : 'The file it replaces no longer exists';
    const f = inside(root, path); const way = path.split('/'); const file = way.slice(0, -1).map((_, i) => way.slice(0, i + 1).join('/')).find((x) => { const at = inside(root, x); return existsSync(at) && !statSync(at).isDirectory(); }); if (file) return `${file} is a file, so nothing can be put into it`;
    const cur = existsSync(f) ? sha256(readFileSync(f)) : null; return cur === o.replaces ? null : cur === null ? 'The file it replaces no longer exists' : o.replaces === null ? 'A file with this name already exists' : 'The file changed since this was proposed';
  } catch (e) { return e instanceof UserError ? e.message : 'That path cannot be used'; }
}
