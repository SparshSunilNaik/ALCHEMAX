// Which tests belong together, and what each choice runs. "npm run test:quick" and the others read this list, and test/tiers.test.ts looks that no file is missing in it.
export const AREAS = {
  electrical: ['audit', 'budget', 'checks', 'connect', 'contradict', 'design', 'electrical', 'evidence', 'interfaces', 'large', 'overvoltage', 'pinask', 'pins', 'power', 'reach', 'support', 'supply', 'supply-seen', 'units', 'verdict', 'volts', 'battery-rail'],
  circuits: ['circuit', 'circuit-questions', 'circuit-tools', 'examples', 'lab', 'lift', 'spice'],
  sheets: ['admit', 'datasheet', 'reader', 'research', 'research-services'],
  proposals: ['change', 'crossbench', 'effects', 'impact', 'proposals', 'recovery', 'replace', 'store', 'together', 'workflow'],
  language: ['assist', 'conditions', 'conditions-talk', 'clauses', 'clauses-review', 'intent', 'interpret', 'limits', 'ten', 'move', 'plain', 'planner', 'request', 'suppose', 'account', 'talk', 'ways', 'wish'],
  rights: ['authority', 'bridge', 'contract', 'crew-providers', 'findings', 'gate', 'gateway', 'handoff', 'local', 'drafting', 'open-parts', 'links', 'mcp-benches', 'mcp-contract', 'minds', 'permit', 'provider-check', 'providers', 'research-security', 'runtime', 'security', 'sessions', 'stands', 'subject'],
  data: ['api', 'backup'],
  tools: ['image', 'image-build', 'tools'],
  views: ['crew', 'mechscene', 'demonstrations', 'diagram', 'owned', 'readiness', 'scene', 'starters', 'tiers', 'walkthrough'],
  /** The workbenches of 1.4 to 1.7: mechanics, the bench, firmware plans, fabrication. */ benches: ['mech', 'bench', 'benchtalk', 'nearby', 'inventions', 'fwplan', 'fabplan', 'package', 'inventplan', 'unified', 'review-olympus'],
  /** What the reviews of 1.3 and the held-out questions found, mostly about circuits, sheets and sentences. */ circuitReviews: ['final-look', 'held-out-causes', 'review-1-3', 'review-1-3-again'],
  /** What the reviews before found, mostly about rights, other programs and keys. */ rightsReviews: ['review-12', 'review-rc2-again', 'review-rc2-outside', 'review-rc2-words', 'review-rc3-again', 'review-rc3-agents', 'review-rc3-fixes', 'review-rc3-models'],
} as const satisfies Record<string, readonly string[]>;
export type Area = keyof typeof AREAS;
/** They take two thirds of the time: real compilers, the real simulator, other programs, very large designs. The quick choice leaves them out and says so. */
export const SLOW = ['handoff', 'image', 'image-build', 'lab', 'large', 'research-security', 'review-1-3-again', 'review-rc3-agents', 'review-rc3-fixes', 'spice', 'tools'] as const;
export type Step = 'types' | 'build' | 'units' | 'browsers' | 'scan' | 'catalog' | 'demonstrations' | 'stories' | 'audit' | 'fresh' | 'endurance';
export interface Tier { says: string; /** Areas of the unit tests, or all. */ units: 'all' | 'fast' | readonly Area[]; browsers: readonly ('chromium' | 'firefox' | 'webkit')[]; steps: readonly Step[]; /** What this choice does not show. */ not: string }
export const TIERS = {
  quick: { says: 'After a small change, while you work', units: 'fast', browsers: [], steps: ['types', 'units'], not: 'It opened no browser and left out the slow tests. It says nothing about a release.' },
  engineering: { says: 'After a change to rules, circuits, data sheets, evidence or proposals', units: ['electrical', 'circuits', 'sheets', 'proposals', 'benches', 'circuitReviews'], browsers: [], steps: ['types', 'units', 'catalog', 'demonstrations'], not: 'It opened no browser and left out rights, keys and other programs.' },
  security: { says: 'After a change to rights, tasks, other programs, files, network or storage', units: ['rights', 'data', 'proposals', 'tools', 'rightsReviews'], browsers: [], steps: ['types', 'units', 'scan'], not: 'It opened no browser. It repeats known attacks, and it is no review.' },
  standard: { says: 'Before a commit that others get', units: 'all', browsers: ['chromium'], steps: ['types', 'build', 'units', 'browsers', 'scan'], not: 'It left out Firefox and WebKit.' },
  full: { says: 'After a change to the server, the build, storage or the look, and at the end of a piece of work', units: 'all', browsers: ['chromium', 'firefox', 'webkit'], steps: ['types', 'build', 'units', 'browsers', 'scan', 'catalog', 'stories'], not: 'It did not install a fresh copy and did not run for a long time.' },
  release: { says: 'Before a version gets a number that others rely on. It takes most of an hour and uses the network for the list of known vulnerabilities', units: 'all', browsers: ['chromium', 'firefox', 'webkit'], steps: ['types', 'build', 'units', 'browsers', 'scan', 'catalog', 'stories', 'audit', 'fresh', 'endurance'], not: 'It does not replace a review by somebody who did not write the change, or the held-out questions.' },
} as const satisfies Record<string, Tier>;
export type TierName = keyof typeof TIERS;
export const filesOf = (t: Tier): string[] => { const all = Object.values(AREAS).flat() as string[]; return t.units === 'all' ? all : t.units === 'fast' ? all.filter((x) => !(SLOW as readonly string[]).includes(x)) : [...new Set(t.units.flatMap((a) => AREAS[a] as readonly string[]))]; };
