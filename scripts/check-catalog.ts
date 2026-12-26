// Validates catalog/*.json against the schema. Usage: node scripts/check-catalog.ts [file...]
import { readFileSync, readdirSync } from 'node:fs';
import { CatalogPart } from '../src/core/catalog.ts';

const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync('catalog').filter((f) => f.endsWith('.json')).map((f) => `catalog/${f}`);
const ids = new Map<string, string>();
let bad = 0;
let n = 0;
for (const f of files) {
  for (const raw of JSON.parse(readFileSync(f, 'utf8')) as unknown[]) {
    n++;
    const r = CatalogPart.safeParse(raw);
    const id = (raw as { id?: string }).id ?? '(no id)';
    if (!r.success) {
      bad++;
      console.error(`${f} ${id}`);
      for (const i of r.error.issues) console.error(`   ${i.path.join('.')}: ${i.message}`);
    }
    if (ids.has(id)) { bad++; console.error(`${f} ${id}: duplicate of ${ids.get(id)}`); }
    ids.set(id, f);
  }
}
console.log(`${n} parts, ${bad} problem(s)`);
process.exit(bad ? 1 : 0);
