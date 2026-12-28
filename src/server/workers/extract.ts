// Looks for specifications in the text of a stranger's document. Patterns can be slow on text that was built to make them slow, so this runs in a process that can be stopped, without network, writing or other programs.
import { readSheet } from '../../core/datasheet.ts';
import { extract, type ExtractInput } from '../../core/extract.ts';

const chunks: Buffer[] = []; for await (const c of process.stdin as AsyncIterable<Buffer>) chunks.push(c);
const inp = JSON.parse(Buffer.concat(chunks).toString('utf8')) as ExtractInput; const r = extract(inp);
// A document that does not name the part says nothing about it, whatever its tables hold.
const sheet = r.scope === 'none' ? { facts: [], tables: [] } : readSheet(inp); if (sheet.facts.length >= 200) r.notes.push('The tables of this document have more than 200 lines. Only the first 200 are listed: look at the document for the others.');
process.stdout.write(JSON.stringify({ ...r, sheet }));
