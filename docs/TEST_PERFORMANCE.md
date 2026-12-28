# Time and coverage of the tests

Measured on 28 December 2026 on an Apple M4 with 10 cores, macOS, Node 26.15.1, with nothing else running. The baseline is 1.3.0-dev.1, commit `4b4ac30`.

## Baseline

| | Unit and integration | Browsers |
| --- | --- | --- |
| Tests | 3,802 in 81 files | 484, and 2 not run on purpose |
| Wall clock | **47.2 s** | **314 s** |
| Workers | 4 | 4 |
| Time of all tests together | 168 s | 1,237 s |
| Processor time | 207 s | 946 s |
| Memory of the largest process | 1.24 GB | 0.84 GB |
| Failed or repeated | 0 | 0 |

Everything together takes **361 s**. Until now that was the usual way to check a change, because there was no smaller choice than all or one file.

### Browsers

| | Tests | Time together | Middle test |
| --- | --- | --- | --- |
| Chromium | 170 | 424 s | 1.6 s |
| Firefox | 158 | 369 s | 1.9 s |
| WebKit | 158 | 444 s | 2.4 s |

Every test starts a program of its own with empty data. In Chromium that takes 0.27 s, and 0.11 s until the first page stands. **Sharing one program between tests would save at most a sixth of the time and would give up the isolation**, so it is not done.

The most expensive files are the conversation (209 s in three browsers), the engineers (156 s), the bench (109 s) and the look of all pages (107 s, in Chromium only).

### Unit and integration

| Where the time goes | Time |
| --- | --- |
| Building real firmware twice for four boards and the real OpenSCAD (`image`) | 28.3 s in one file |
| Findings of the reviews of 1.3 (`review-1-3-again`), of which four tests about speed take 12.9 s | 27.4 s in one file |
| Tool chains, sandbox, time limits (`tools`) | 14.2 s |
| Hostile documents and pages (`research-security`) | 7.6 s |
| Real ngspice (`spice`, `lab`) | 11.4 s |
| Everything else, 74 files | 79 s |
| Loading the modules | about 6 % of the whole |

What that says:

- **The number of tests is not the cost.** 2,271 of 3,802 take less than 5 ms each. All of them together take about 3 s. Deleting them would save nothing and lose what they remember.
- **One long file is the floor.** With 8 workers instead of 4 it takes 39 s and not 24 s, because files run side by side and tests in a file do not.
- **Loading is not the cost** either, so it is not worth giving up the separation between files.
- No test failed, was repeated, or depended on the order in these runs. Two things are known from before: one click in WebKit that failed once, and one time limit of 8 s that was passed by 0.3 s right after three browsers.

## What protects what

| Area | Files | Tests |
| --- | --- | --- |
| Electrical rules, paths, budgets, verdicts | `checks` `reach` `budget` `electrical` `overvoltage` `power` `verdict` `wiring` in `design` `connect` `pins` `support` `audit` | 390 |
| Circuits and simulation | `circuit` `circuit-tools` `spice` `lab` `lift` `examples` | 162 |
| Data sheets and research | `datasheet` `reader` `research` `research-security` `research-services` | 85 |
| Language | `intent` `plain` `planner` `wish` `pinask` `volts` `talk` `assist` `circuit-questions` `limits` `ways` | 541 |
| Proposals, changes, undo, restart | `change` `replace` `together` `impact` `effects` `recovery` `store` `workflow` | 145 |
| Rights, tasks, other programs, contracts | `permit` `sessions` `bridge` `gateway` `handoff` `findings` `providers` `crew-providers` `mcp-contract` `contract` `minds` `local` `security` `runtime` | 142 |
| Data: backup, import, upgrade | `backup` `store` `api` | 93 |
| Tools, firmware, geometry | `tools` `image` | 64 |
| What reviews and held-out cases found | `review-*` `held-out-causes` | 2,011 |
| What people see | 19 browser files | 484 |

The 2,011 tests of the reviews are single sentences, tables and circuits that once went wrong. They are cheap and they stay. What can be shortened in them is written down [below](#what-was-put-together).

## What was put together

Four things. The search went through all titles and all sentences of 3,915 tests. 50 groups looked alike. 46 of them ask different layers the same question, such as the reader of a sentence and the whole conversation, and those stayed.

| What | Before | Now | Why nothing is lost |
| --- | --- | --- | --- |
| The look of all 22 pages (`e2e/look.spec.ts`) | 11 tests. Every page was loaded four times, 11 of them five times | 6 tests. Every page is loaded twice, on a desk and on a phone that then grows | Four faults were put into a built copy: too wide at 390 px, too wide at 820 px, weak contrast, no mark for the focus. Old and new tests named the same 22, 22 and 9 pages. The focus is now looked at on 22 pages and was on 11 |
| Four sentences in `test/intent.test.ts` | Each asked twice, with the same function and the same answer | Asked once | The other copy asks for more: also whether the reader is sure |
| Limits on time in 14 files, 17 places | One try. A busy computer could make them fail | `within` in `test/kit.ts`: the best of three tries, with **the same limits** | A reader that was slowed down on purpose fails both of its tests, three times each |
| The four largest designs of the 1.3 reviews | At the end of a file with 800 lines, which made the whole run wait | `test/large.test.ts`, word for word | With the limits of the path search taken out, the old fault, the design with hundreds of supplies fails again |

**Tests removed: four of 3,915 unit tests, all of them exact doubles.** In the browser, 12 tests of the look became 7 and check more. No test about a fault of the past, security, electricity, isolation or data was removed.

One thing changed in what is looked at: a page on a tablet and on a large screen is no longer loaded at that size. It is loaded at 390 px and then grows. A fault that only shows when a page is opened at exactly 820 px would not be found.

## After

**The baseline was measured with the charger connected, and the runs below on battery.** macOS then uses the slow cores more and lowers the speed: the same unchanged baseline took 60 to 73 s and not 47 s. So old and new were run in turns, under the same conditions, and only such pairs are compared.

| | Before | Now | |
| --- | --- | --- | --- |
| All unit tests, one pair after the other | 71.3 s and 72.5 s (3,802 tests) | 80.6 s and 62.3 s (3,911 tests) | **No difference that can be shown.** The mean is the same, with 109 tests more |
| The longest file | 52 s | 34 s | Shorter by a third, with more files at once |
| A part with 1,000 wires, checked and calculated | 1.18 s and 1.54 s | 0.47 s and 0.72 s | **More than twice as fast, and that is the program itself** |
| The look of all pages, Chromium | 20.7 s | 12.1 s | 42 % less, with more pages looked at |
| All of Chromium, 4 and 6 workers | 109 s | 98 s | 10 % less |

What was learned:

- **All unit tests together are limited by the work in them.** This computer has four fast cores. Four processes did 124 units of work in five seconds, and six did 144. More workers do not help on battery, so there are still four.
- **Making an empty lab with its database takes 4 ms.** Sharing it between tests would save nothing and give up the separation.
- **The path search built a text for each pair of nets** and read the name of a part again for each pair of pins. Now it is a number, and the name is read once. 6,000 random designs with 11,429 findings gave the same result before and after, sign by sign.
- **Running three firmware builds at once in one file does not work.** `test/kit.ts` closes every open lab after each test, also those of the neighbours. They have a file of their own and still run one after the other.

So the time is saved by choosing what to run, and not by a faster whole.

### What each choice takes

Measured on battery, one after the other. In the same state all unit tests of the baseline take 60 to 73 s.

| Choice | Unit tests | Browser tests | Time | Against everything as before |
| --- | --- | --- | --- | --- |
| `test:quick` | 2,594 | none | **26 s** | 93 % less |
| `test:engineering` | 2,204, and the catalogue and 24 demonstrations | none | **32 s** | 91 % less |
| `test:security` | 1,322, and the scan | none | **48 s** | 87 % less |
| `test:standard` | 3,916, and the scan | 166 in Chromium | **168 s** | 53 % less |
| Before, everything each time | 3,802 | 484 in three browsers | 361 s with the charger | |

The last column compares with a run that had the charger connected, so it is on the careful side. **It compares different amounts of checks.** Less is run, and that is the reason. What each choice leaves out is printed at its end.

A test that was broken on purpose and a type that was broken on purpose both end with "Failed" and with an exit code that is not zero.

One test had been wrong since checkpoint 4 and was found here: it gave a sensor for 5 V the supply with 5.1 V and expected no question. Since that checkpoint the program asks, and it is right to. The test now expects the question and then takes the right supply. **All of Chromium had not been run between checkpoints 4 and 13**, which is why it was found so late.

## At the end of this phase

After the security review there are 822 more tests than at the measurement above, 4,733 in all. Measured on battery at the end:

| Part of `npm run test:release` | Time |
| --- | --- |
| Types and build | 1 s |
| 4,733 unit and integration tests | 94 s, while other checks ran beside it. 71 s alone |
| 488 browser tests in three browsers | 318 s |
| 67 demonstrations | 18 s |
| Private data, catalogue, known vulnerabilities | 1 s |
| A fresh copy: install, types, tests, start | 88 s |
| 30 minutes of steady use | 1,804 s |
| **All of it** | **2,324 s, 39 minutes** |

`test:full` leaves out the last three and took 403 s.

### Compared directly

| | Original | Now | Difference | Tests | What is covered | Limit of the comparison |
| --- | --- | --- | --- | --- | --- | --- |
| After a small change | 47.2 s, all unit tests | 26 s, `test:quick` | 45 % less | 2,594 of 3,916 then | Fast tests of all areas, no browser | The original had the charger connected, so the real gain is larger. Fewer tests are run, and that is the reason |
| Before a commit | 361 s, everything | 168 s, `test:standard` | 53 % less | All unit tests and Chromium | Everything except Firefox and WebKit | As above |
| Everything | 361 s, 3,802 unit and 484 browser tests | 403 s, 4,733 unit and 488 browser tests, and 67 demonstrations | 12 % more | 24 % more unit tests | More than before | On battery against charger. **The whole did not get faster, and nothing here claims it** |
| A part with 1,000 wires | 1.18 s and 1.54 s | 0.47 s and 0.72 s | About half | The same | The same | Two pairs of runs |

**Tests that were taken away:** four unit tests that were letter for letter the same as others. In the browser, tests that opened the same page twice were put together, and faults that were put back on purpose were still found. No other test was removed or switched off.

