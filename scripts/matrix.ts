// Writes docs/PROVIDER_MATRIX.md from the registry. Usage: npm run matrix
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { matrix } from '../src/core/capabilities.ts';
import { PROVIDERS } from '../src/core/providers.ts';

writeFileSync(join(import.meta.dirname, '..', 'docs', 'PROVIDER_MATRIX.md'), matrix(PROVIDERS));
