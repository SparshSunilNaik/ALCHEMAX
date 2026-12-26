// Looks for specifications in the text of a stranger's document. Patterns can be slow on text that was built to make them slow, so this runs in a process that can be stopped, without network, writing or other programs.
import { extract, type ExtractInput } from '../../core/extract.ts';

const chunks: Buffer[] = []; for await (const c of process.stdin as AsyncIterable<Buffer>) chunks.push(c);
process.stdout.write(JSON.stringify(extract(JSON.parse(Buffer.concat(chunks).toString('utf8')) as ExtractInput)));
