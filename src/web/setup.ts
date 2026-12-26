// Imported before anything that defines a schema: the page forbids eval, so tell the validator not to probe for it.
import { config } from 'zod';

config({ jitless: true });
