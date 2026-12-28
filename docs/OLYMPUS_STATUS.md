# The night towards 2.0: where it stands

**Version 1.8.0-dev.1, a development build.** It is no release candidate for 2.0, and it says so because of what was measured, not because time ran out: of 120 sentences that nobody had seen, 48 were handled as a careful engineer would expect, and of a second 120, 76. The goal is 85 of 100. The work is on the branch `development/v2-olympus`. [Every checkpoint](CHECKPOINTS.md#the-road-to-20-branch-developmentv2-olympus)

Start here: [Trying it yourself](OWNER_ACCEPTANCE.md).

## Your data

- Before anything else, both ALCHEMAX servers were stopped, and your data folder was copied to `Documents/alchemax-backups/before-olympus-2026-12-28`. Every file was compared by checksum with the original, and the list is in `SHA256SUMS.txt` there.
- Your usual installation in `Documents/alchemax` was not changed: same code, same data. At the end of the night the Cyberdeck in it was compared once more, and it is the same, byte for byte.
- The new work uses its own copy of the data in `Documents/alchemax-1.3/data`, with five made-up projects beside a copy of the Cyberdeck.

## Starting it again

| What | Command |
| --- | --- |
| The new work, on a copy of your data, as it was left running | `cd ~/Documents/alchemax-1.3 && npm run build && npm start` |
| Your usual ALCHEMAX, as before | `cd ~/Documents/alchemax && npm start` |

Both use port 4747, so run one of them at a time, or give one another port: `ALCHEMAX_PORT=4748 npm start`.

## The road, step by step

| Step of the road | State | How far it was checked |
| --- | --- | --- |
| 1.3 Electronics, made firm | Done in part | Wires move by words. Two rules and two corrections from before were reviewed, and what the review found is corrected. Conditions that name pins beside a moved wire are still not weighed |
| 1.4 Mechanics | First version | Real solids, compared with OpenSCAD. 13 checks. Bodies are boxes, placement is a start, and the table still shows its illustration |
| 1.5 Laboratory | First version | No real port was opened, on purpose. A made-up device stands in, and is labelled so |
| 1.6 Firmware | First version | Compiled for the Raspberry Pi Pico. For ESP32 and Arduino a program is written and never compiled, because no compiler is installed |
| 1.7 Fabrication, assembly, materials | First version | No price is looked up. Nothing says that a piece can be made |
| 1.8 One model across the workbenches | First version | Where a part appears, what a change makes stale, thirteen stages, the whole plan for a drafted invention, the export |
| 1.9 Intelligence and reliability | **Mostly not done** | Done: three separate reviews with corrections, and "Did you mean …?" from a local model. Not done: anything about Claude Code, Codex and OpenCode, anything about research on the web, and a conversation that follows up |
| 2.0 One coherent whole | **Not reached** | The parts are there and joined. The conversation, which should be the way in, understands a short list of sentences for each workbench |

## What was measured at the end

| Check | Result |
| --- | --- |
| Unit and integration tests | 5,603 passed, 0 failed, and 5 written down as not done yet |
| Three browsers | 521 passed in Chromium, Firefox and WebKit, 0 failed, 2 not run in WebKit on purpose |
| Demonstrations | 23 of the 24 from 1.2 (one needs a language model), 24 of circuits, 20 of integrity, and the six inventions with 70 steps done, 7 left out with the reason and 0 failed |
| A fresh copy: install, types, tests, start | Passed |
| Steady use | 30 minutes without a pause, with a server killed halfway, passed. The run ends with a failure if anything unexpected happens, and it did not |
| Unseen sentences, twice | 48 of 120, then 76 of 120 by another writer. No design changed without a decision in either |
| Security | **Not met.** Six looks by separate AI reviewers in one night. Three high findings about how high a supply can get are open, two of them older than this work, and the last corrections were not reviewed again |
| Your data | Unchanged, compared by checksum |

## Why it is not on `main`

Nothing in it touches your data, every test passes, and the old tools for AI clients are unchanged. It was left on its branch for two reasons. Three high findings of the last review are open, and the instructions for this night say that such work stays on its branch. Two of the three are in `main` today as well, and this branch is stricter than `main` everywhere else, so merging it would make nothing worse: but that is yours to weigh. And what it calls itself, a step towards 2.0 that did not arrive, is yours to accept.

To merge it when you want it there: open a pull request from `development/v2-olympus` into `main` on GitHub and choose **Create a merge commit**, or run `gh pr create --base main --head development/v2-olympus --fill` and then `gh pr merge --merge`.
