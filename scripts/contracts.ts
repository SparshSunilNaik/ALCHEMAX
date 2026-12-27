// Writes docs/TOOLS.md from the contracts of the tools. Usage: npm run contracts
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { toolsPage } from '../src/server/contract.ts';

writeFileSync(join(import.meta.dirname, '..', 'docs', 'TOOLS.md'), toolsPage());
