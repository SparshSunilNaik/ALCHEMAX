# Working on ALCHEMAX

## Which tests, and when

| You changed | Run | What it leaves out |
| --- | --- | --- |
| Anything small, while you work | `npm run test:quick` | Browsers, and eleven slow files, which it names at the end |
| Rules, circuits, data sheets, evidence, proposals | `npm run test:engineering` | Browsers, rights, other programs |
| Rights, tasks, other programs, files, network, storage | `npm run test:security` | Browsers |
| Something that others will get | `npm run test:standard` | Firefox and WebKit |
| The server, the build, storage, the look, or you are done with a piece of work | `npm run test:full` | A fresh copy, and half an hour of steady use |
| A version that others will rely on | `npm run test:release` | A review by somebody else, and the held-out questions |

Add `-- --list` to see what a choice would run. One file alone is `npx vitest run test/reach.test.ts`, and one page in one browser is `npx playwright test table.spec.ts --project=chromium`. The browser tests look at the built program, so run `npm run build` before.

**Quick is not a small release check.** It exists so that you run something after every change. `scripts/tiers.ts` says which file belongs where, and a test fails when a new file is missing in it.

Only documentation changed? `npm run scan` and a look at the links are enough. Two pages are made by a program and are compared by a test: `npm run matrix` and `npm run contracts` write them again.

## When everything has to run again

- before a pull request that touches the server, the storage, the build or a dependency
- after the last change of a piece of work. A run from before that change shows nothing about it
- when a test failed and you do not know why. Do not repeat it until it passes. Find out, or write down that it is open

## Adding a test

1. Write down the fault first, in the title: what went wrong, for whom. `a button that bridges a resistor counts as closed` says more than `reach works`.
2. Make it fail without your change. If it passes, it tests something else.
3. Expect the thing a person would notice: the finding, the number, the refusal. Not the wording of a sentence, unless the wording is the fault.
4. Use the made-up parts from `test/kit.ts`. Their numbers are round, so the expected value can be worked out by hand.
5. A new file goes into one area in `scripts/tiers.ts`.

## Not testing the same thing twice

- The same sentence may be asked at several layers: what was read, what was planned, what was said. That is no double. The same function with the same input and the same expectation is one.
- Many small cases go into one `it.each`. Each one still has a name and fails alone. Do not put them into one long test, where the first failure hides the rest.
- In the browser, starting is dear and looking is cheap. Look at several things on a page that is open anyway, with `expect.soft` and the name of the page in every message.
- A limit on time uses `within` from `test/kit.ts`. It takes the best of three tries. Do not raise the limit because a computer was busy.
- `test/kit.ts` closes every open lab after each test. So tests of one file cannot run side by side with `it.concurrent`. Use a second file.

## Keeping what was learned

The files `review-*`, `held-out-causes`, `electrical` and `large` hold faults that really happened. Before you shorten one of them:

1. Put the old fault back in a copy.
2. See that the old test fails and that the new one fails too.
3. Write it down in [Time and coverage of the tests](TEST_PERFORMANCE.md).

If you cannot make the old test fail, you do not know yet what it protects. Leave it.

## Changing engineering rules

1. Compare old and new on many designs. `test/audit.test.ts` draws random ones and asks a second program that was written separately.
2. A result that becomes milder needs a reason in the change: an error that turns into a warning, or a warning that goes. "The test expected something else" is none.
3. Raise `ENGINE_VERSION`, so that stored results show which rules they come from.
4. Unknown stays unknown. No default may stand in for a value that nobody stated.
5. The questions in `bench` that end in `heldout` were answered once. Do not improve the program until they are right and then report the number. See [Evaluation](EVALUATION.md).

More: [all commands and results](TESTING.md), [how it is built](ARCHITECTURE.md), [what may be trusted](INTEGRITY.md).
