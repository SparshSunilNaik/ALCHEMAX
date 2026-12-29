# Towards 2.0: where it stands

**Version 1.9.0-dev.5, a development build.** It is no release candidate for 2.0. Two things decide that, and both were measured: the understanding of ordinary sentences is under its goal (52 of 96 on the newest unseen set by fixed rules; the goal is 85 of 100), and the review of the supply rule found something in every one of its looks, the last correction included. The table below was written for 1.9.0-dev.1. What changed since then: proposals can build on each other, every proposal goes through all checks, and a message is read as a whole. [What is new](../CHANGELOG.md) [Every checkpoint](CHECKPOINTS.md)

Start here: [Trying it yourself](OWNER_ACCEPTANCE.md).

## What the final ascent added

| | State | How far it was checked |
| --- | --- | --- |
| How high a supply can get, as one model | Done as a model, **not closed as a review** | One walk from every supply pin back to every source. Three reviews of it, each with findings, the last corrections not reviewed again. [The model](SUPPLY_PATHS.md), [what is open](SECURITY_REVIEW_1_3_DEV2.md) |
| The workbenches for other programs | Done | 25 new tools, 84 in all, the 59 old ones unchanged. A review found one high fault, the correction was reviewed again and came back clean. Only a test client has used them, no program with a model. [Guide](AGENT_ENGINEERING.md) |
| The real arrangement on the Invention Table | Done | Drawn to scale from the mechanical design, in three browsers. Designs without placement look as before |
| A model that reads without deciding | Done, and restricted | The local model fills in a strict form. What it reads is offered as buttons and never prepared. A review found it could prepare what nobody asked for, and the restriction was reviewed again with one medium finding, corrected. [How it works](CONVERSATION.md) |
| The ten sentences of the acceptance path | Done | One test runs all ten in one conversation, without a model |
| What a change touches across the workbenches | Done | In the conversation and on a waiting proposal |
| Follow-ups and several wishes | **Partly** | 3 to 4 of 8 and 1 of 8 in the unseen set |
| Claude Code, Codex, OpenCode with the new tools | **Not run** | They need you. [One task to hand them](AGENT_ENGINEERING.md) |
| Research on the web | **Not touched** | As before: it needs a key of your own to be dependable. [Sources](RESEARCH_PROVIDERS.md) |

## What was measured at the end

| Check | Result |
| --- | --- |
| Unit and integration tests | 5,876 passed, 0 failed, and 5 written down as not done yet |
| Three browsers | 533 passed in Chromium, Firefox and WebKit, 0 failed, 2 not run in WebKit on purpose |
| Demonstrations | All of the older ones, and the six inventions with the fifteen workflows: 86 steps done, 7 left out with the reason, 0 failed |
| A fresh copy: install, types, tests, start | Passed, on the same earlier commit |
| Steady use | 30 minutes without a pause, with a server killed halfway, passed, on the commit before the last three corrections of the supply walk |
| Unseen sentences | For 1.9.0-dev.1, 63 of 96 by fixed rules and 65 with the local model. For 1.9.0-dev.4, 59 of 96 on a harder set, on which 1.9.0-dev.3 had 44. For 1.9.0-dev.5, 52 of 96 on another set. No design changed without a decision |
| Security | **Not met.** The supply rule was rebuilt as one model and looked at four times in this step by separate AI reviewers. Every look found a way through, and the corrections after the last one were tested and not reviewed again. Known to be open: a tap on the supply input pin of a wired board, a regulator in family only, regulator inputs and logic levels |
| Your data | Unchanged, compared by checksum, also by the demonstration itself |

## Why it is not on `main`

The instructions for this work say: no merge while a high finding is known to be open in something that is switched on, or while the last corrections are not reviewed again. Both are the case for the supply rule. Everything else would allow it: your data is untouched, every test passes, the old tools are unchanged, and this branch is stricter than `main` in every place that was looked at. `main` itself still has the older, weaker supply rule.

It was brought into `main` on 29 December 2026 on the owner's word, after the supply results were restricted. That is no statement about safety, security or readiness.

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
