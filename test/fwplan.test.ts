// Tests of the firmware area. Placeholder: the real tests replace it.
import { describe, expect, it } from 'vitest';
import { emptyDoc } from '../src/core/project.ts';
describe('the firmware area', () => { it('is part of every design from the start', () => { const d = emptyDoc('x'); expect(d.mechanical && d.lab && d.fab).toBeTruthy(); }); });
