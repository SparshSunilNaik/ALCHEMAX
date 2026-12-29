# Release readiness, 1.9.0-dev.5

**Not a release candidate.** 1.9.0-dev.5 is a development build. It corrects what a review of 1.9.0-dev.4 found, and it says which copy of ALCHEMAX an AI program is connected to. The two reasons why this is no candidate for 2.0 stand: the understanding of ordinary sentences, and the supply rule with its open findings. The three supply rules still give no pass.

| Subject | State |
| --- | --- |
| **Claude Code working with the 90 tools** | **Not verified.** No session of Claude Code has been connected to this version, so not one tool was called by it. The Tide Timer exercise and the 48 requests that were prepared for it wait until the owner uses it. [How to connect it](AI_INTEGRATIONS.md#try-claude-code-yourself) |
| Codex and OpenCode | Codex 0.180.0 found all 90 tools and ran six, and OpenCode 2.5.1 connected. Both without a model, so nothing is said about how well one works with them |
| Ordinary requests, by the built-in reader | 52 of 96 on a new unseen set. Follow-ups 4 of 8, several wishes at once 1 of 8. The goals are 85, 80 and 80 of 100. **Not met** |
| Nothing is changed by words | Held in all 624 cases of the six sets, and in the sentences of the reviewers |
| A condition that is said to be kept | Compared with the design before and after. The first corrections of this version made three new faults, which the review found. After the last program review nothing serious was left. Four small corrections came after it, which were tested and **not reviewed again** |
| Security | AI reviewers only. No person. They found nothing serious in what is new here for AI programs |

Known small limits, all from the final review:

- With `build_flags = -I ...` in `platformio.ini`, the pin file from that folder is not looked for. In one such setup the answer names the wrong file as the one that is used
- When a part goes that shares only the ground with the board, the answer may say that it "may be what feeds it". The proposal is right, the reason is not
- A statement such as "The light flickers when I disconnect everything except the sensor" gets the answer for a question about a design without all the other parts
- "Connected now" on the Intelligence page can be wrong in a copied data folder, or when the computer gives the number of a crashed process to another program. The name of a program is what it says about itself
- The command that starts a program was not tried on Windows

## 1.9.0-dev.4

1.9.0-dev.4 reads a message as a whole: several wishes, their conditions, and the program together with the wiring. The two reasons why this is no candidate for 2.0 stand: the understanding of ordinary sentences, and the supply rule with its open findings. The three supply rules still give no pass.

| Subject | State |
| --- | --- |
| Ordinary requests | 59 of 96 unseen ones, where 1.9.0-dev.3 had 44 on the same set. The goals are 85 of 100 requests, 80 of 100 follow-ups and 80 of 100 messages with several wishes. **Not met** |
| Nothing is changed by words | Held in all 528 cases of the five sets, and in the sentences of the reviewers |
| A condition that is said to be kept | Compared with the design before and after. Attacked by two separate AI reviewers in five rounds. Every round found something serious, the last one three narrow points. All of it was corrected, and **the corrections of the last round were tested and not reviewed again** |
| Programs that ALCHEMAX did not write | No line of them is lost, tested and attacked. Nothing was compiled for a real board |
| Security | AI reviewers only. No person |

## 1.9.0-dev.3

1.9.0-dev.3 lets a program propose what nobody knows yet: a part without a model, a budget, and the setup of the firmware. It brings the Raspberry Pi 3 into the library. The two reasons why this is no candidate for 2.0 stand as they were: the understanding of ordinary sentences, and the supply rule with its open findings. The three supply rules still give no pass.

| Subject | State |
| --- | --- |
| A part without a model gets nothing made up | Tested, and attacked by a separate AI reviewer in three rounds. The first found one serious fault: single rules about wires counted as passed beside such a part. Corrected and looked at again. The last round found nothing serious and three moderate gaps. Their corrections were tested and not reviewed again |
| Wires that come along when the part is named | By the printed label and the kind of the wire. Every one says that it has to be compared with the real part. Nothing was wired |
| The records of the Raspberry Pi 3 | From the documents of the maker. The peak current and what the 3.3 V pins can give are not in them, so they are unknown. No board was measured |
| Security | AI reviewers only. No person |

## 1.9.0-dev.2

1.9.0-dev.2 corrects what an AI program found while it designed a desk timer, and lets proposals build on each other. It changed nothing about these two reasons.

What was new and how sure it is:

| Subject | State |
| --- | --- |
| A program can take back or replace only its own proposals, and accept nothing | Tested, and attacked by a separate AI reviewer in three rounds: two serious findings, corrected and looked at again. In the last round nothing serious and one moderate point. Its corrections were tested and not reviewed again |
| Every proposal goes through all checks that apply | Tested. The checks know what is on record, and nothing else |
| Pins of another board | Compared for eight boards in both directions, by a program. Nothing was wired |
| Security | AI reviewers only. No person |

The rest of this page was written for 1.9.0-dev.1.

## 1.9.0-dev.1

This is a **development build** on the way to 2.0, and no release candidate. It was made on the branch `development/v2-olympus` and brought into `main` on 29 December 2026, because the owner tried it and asked for that. Bringing it into `main` is not a certificate of electrical safety, not an acceptance of its security and not readiness for a release.

**What was held back for it.** The open findings of the supply rule were not corrected. Their results were restricted instead: the rules for the supply voltage range, the logic levels and the regulator headroom give no pass any more, and a wire that carries a supply is never called "No detected issue". Errors, warnings and open questions are reported as before. The restriction was tested (5,877 unit tests, 183 browser tests in Chromium, all demonstrations) and was not reviewed by anybody else. Firefox, WebKit, a fresh copy and the 30 minutes of steady use were not repeated after it. What it does not cover: a signal wire can still be "No detected issue" when the supply behind it is higher than entered, and a finding that the rule misses is still missed. It only never turns into a pass.

Nothing in it says that anything made with it has been built.

> [!WARNING]
> **Why it is no candidate for 2.0.** First, the understanding: the goal is 85 of 100 ordinary requests, 80 of 100 follow-ups and 80 of 100 messages with several wishes. Measured with 96 sentences that nobody had seen: 63 right by fixed rules and 65 with the small local model, follow-ups 3 and 4 of 8, several wishes 1 of 8. Second, the supply rule: it was rebuilt as one model and reviewed three times in this step, and every look found a way for a part to pass on a supply that can be higher than it stands.
>
> What this means for you: compare the full voltage of every battery with the highest rating of everything it can reach, yourself. Where the conversation does not understand, it says so and prepares nothing.

## What a candidate needs, and where this build stands

| Requirement | State | Basis |
| --- | --- | --- |
| The owner's data is kept | Met | Compared by checksum, also by the demonstration |
| The 59 older tools for AI clients are unchanged | Met | Frozen in a test, to the letter |
| The new tools are scoped, bounded and cannot raise trust | Met | A review found one high fault. Its correction was reviewed again: nothing above low |
| A model decides nothing | Met | Its reading is offered as buttons. Reviewed again after the restriction: one medium finding, corrected and not reviewed a third time |
| Only the owner decides | Met | No sentence changed a design in 336 unseen cases over three sets |
| The supply check gives no pass that rests on a label, a switch or a guess | **Not met as a reviewed fact** | **Not met.** The supply rule was rebuilt as one model and looked at four times in this step by separate AI reviewers. Every look found a way through, and the corrections after the last one were tested and not reviewed again. Known to be open: a tap on the supply input pin of a wired board, a regulator in family only, regulator inputs and logic levels |
| The last corrections were reviewed again | **Not met for the supply rule** | The same |
| All tests, three browsers, a fresh copy, steady use | 5,876 passed, 0 failed, and 5 written down as not done yet. 533 passed in Chromium, Firefox and WebKit, 0 failed, 2 not run in WebKit on purpose. Passed, on the same earlier commit. 30 minutes without a pause, with a server killed halfway, passed, on the commit before the last three corrections of the supply walk | [Testing](TESTING.md) |
| 85, 80 and 80 of 100 unseen requests | **Not met** | [Evaluation](EVALUATION.md) |
| The stronger readers, Claude Code and Codex, measured | **Open** | They were not run. It needs the owner |
| No hardware was operated, nothing was paid, no GitHub Actions run | Met | |

## Not proven

| Subject | State |
| --- | --- |
| Anything on real hardware | Never built, printed, powered, flashed or measured |
| The electrical rules, the supply model, the mechanical checks | Compared and attacked by programs, reviewed by no engineer |
| Programs for ESP32 and Arduino | Written, never compiled |
| Security | AI reviewers only. No person |
| The new tools with a real program | Only a test client used them |
| Usability | Looked at by the AI that wrote it. You are the first person |

## What was said about 1.8.0-dev.1

This part is unchanged since that version.

This is a **development build** on the way to 2.0, and no release candidate. It is on the branch `development/v2-olympus`. Nothing in it says that anything made with it has been built.

> **Why it is no candidate for 2.0.** The goal is that 85 of 100 ordinary requests are handled right, 80 of 100 follow-ups and 80 of 100 messages with several wishes. Measured with sentences that nobody had seen: 48 of 120, and 76 of a second 120. Follow-ups: 2 and 3 of 8. Several wishes: 1 and 2 of 8. These goals are not lowered. They are not met.
>
> What this means for you: the pages work, and the conversation takes a short list of sentences for each of them. Where it does not understand, it says so and prepares nothing.

### What a candidate needed then

| Requirement | State | Basis |
| --- | --- | --- |
| The owner's data is kept | Met | Compared by checksum before and after. The work ran on a copy |
| Existing projects open | Met | A copy of the real data opens, and the Cyberdeck in it is the same byte for byte |
| The 59 tools for AI clients are unchanged | Met | Frozen in a test |
| The new workbenches work | Met as first versions | Unit tests, browser tests in three engines, six inventions from a sentence to the export |
| The workbenches are joined | Met as a first version | One identity for a part, staleness across them, thirteen stages, one plan, one export |
| Real mechanical artifacts | Met | Solids by Manifold, compared with OpenSCAD for size and volume |
| Real compilation where a compiler is installed | Met for the Raspberry Pi Pico | Pico SDK. Not for ESP32 and Arduino: no compiler is installed |
| Real circuit simulation | Met | ngspice |
| Only the owner decides | Met | Tests, three reviews. No sentence changed a design in 240 unseen cases |
| Another project is never touched | Met | Tests, reviews, 16 unseen cases |
| Where a value comes from is kept | Met, with what the reviews list as open | [Reviews](SECURITY_REVIEW_1_3_DEV2.md) |
| Unknown stays unknown | Met in what was tested | |
| No critical or high security finding is known to be open | **Not met.** Six looks by separate AI reviewers in one night. Three high findings about how high a supply can get are open, two of them older than this work, and the last corrections were not reviewed again | AI reviewers. **No person has audited anything** |
| The last corrections were reviewed again | **Not met.** Six looks by separate AI reviewers in one night. Three high findings about how high a supply can get are open, two of them older than this work, and the last corrections were not reviewed again | The same |
| All tests, three browsers, a fresh copy, steady use | 5,603 passed, 0 failed, and 5 written down as not done yet. 521 passed in Chromium, Firefox and WebKit, 0 failed, 2 not run in WebKit on purpose. 30 minutes without a pause, with a server killed halfway, passed. The run ends with a failure if anything unexpected happens, and it did not | [Testing](TESTING.md) |
| Backup and restore | Met | A round trip with a housing, artifacts and a telemetry session |
| 85, 80 and 80 of 100 unseen requests | **Not met** | [Evaluation](EVALUATION.md) |
| No hardware was operated, nothing was paid, no GitHub Actions run | Met | |

### Not proven then

| Subject | State |
| --- | --- |
| Anything on real hardware | Never built, printed, powered, flashed or measured |
| The electrical rules, the mechanical checks | Compared by programs, reviewed by no engineer |
| Whether a housing fits or can be printed | Not checked. Bodies are boxes, and main boards have no height on record |
| Programs for ESP32 and Arduino | Written, never compiled |
| Security | Reviewed by AI agents in four looks this night. No person |
| Claude Code, Codex, OpenCode, web research | Not touched in this work. [What was tried before](PROVIDER_MATRIX.md) |
| Usability | Looked at by the AI that wrote it. You are the first person |

## What was said about 1.3.0-dev.2

This part is unchanged since that version.

This is a **development build** and no release candidate. It was made on the branch `development/v1.3-integrity` and came to `main` through pull request 1, after the owner had reviewed it. Nothing in it says that a circuit made with it has been built.

> **Why it is no candidate.** The security review went through eight rounds and a last look. No critical finding is known to be open, and everything that was rated high is corrected. But the last look still found two high problems, and their corrections were tested and **not reviewed again**. The reviewers were AI agents. No person has audited it.
>
> What this means for you: compare every value from a data sheet with the page that ALCHEMAX names before you approve it, and read every proposal before you accept it.

> **Version 1.2.0 is still open, and 1.3 does not change that.** Its goal was 85 % of whole unseen conversations right. The last measurement gave **47 % with the small local model and 31 % with fixed rules alone.** It was not repeated.

### What that phase had to reach

| Requirement | State | Basis |
| --- | --- | --- |
| The causes behind the old findings are named and closed at one place each | Met | [Architectural integrity](INTEGRITY.md) |
| Nothing from a document counts by itself | Met | It is offered with its line and waits for the owner. No round found a way around that |
| No wrong number is offered | Met as far as measured | 0 wrong of 4,423 on made-up sheets, and 0 on 40 sheets that nobody had seen. Unusual layouts were found in every round, so this is no proof |
| A result opens again when what it stands on changes | Met | Tests change every single field |
| Contradictions are named and never decided | Met, with a gap that was closed late | 6 of 8 unseen ones were found. The missing comparison was added after that |
| A proposal is there completely or not at all | Met | Real processes killed between two files |
| No file of the owner is replaced without a decision | Met | 7,200 random steps in the review |
| A condition is kept, broken, or named as not proven | Met in tests, **not measured with unseen cases** | All unseen cases began with a sentence that the program does not know |
| An old proposal is refused when it no longer holds | Met in tests, **not measured with unseen cases** | The same reason |
| All 59 tools keep their names and inputs | Met | Frozen in a test |
| Faster tests without less protection | Partly met | Choosing what to run saves 53 to 93 %. The whole is not faster. [Times](TEST_PERFORMANCE.md) |
| Everything runs in three browsers, from a fresh copy, for 30 minutes, after an upgrade and a restore | Met | [Testing](TESTING.md) |
| Every step committed and pushed by itself | Met | [Checkpoints](CHECKPOINTS.md) |
| The final security corrections were reviewed again | **Not met for the last two** | [Review](SECURITY_REVIEW_1_3_DEV2.md) |
| No paid service, no GitHub Actions run, no hardware | Met | None was used |

### Not proven then

| Subject | State |
| --- | --- |
| Any circuit on real hardware | Never built, never measured |
| The rules | Compared with separate solvers by programs, not reviewed by an electrical engineer |
| Real data sheets | Of 70 lines in 35 real documents, 4 are read as numbers. The others are shown for you to read |
| Sentences about circuits | 12 of 18 unseen requests were right. Moving a wire in words does not work |
| Claude Code, Codex, OpenCode | Not started in this phase. [What was tried before](PROVIDER_MATRIX.md) |
| The two WebKit faults from before | Did not come back. Causes unknown |
| Usability | No person who is new to hardware has tried it |

## What was said about 1.3.0-dev.1

This part is unchanged since that version.

This is a **development build** of the electronics part, and no release candidate. It was made on the branch `development/v1.3-electronics` and came to `main` at the owner's request. Nobody has approved it as a final version. It does not mean that a circuit made with it has been built.

> **Why it is no candidate.** A candidate needs a last security review without a critical or high finding, and none was reached. The last round, number 23, found nothing critical and eight high problems: five in reading data sheets and three in understanding sentences. All eight are corrected and tested, but **nobody has reviewed these last corrections**. Every round so far found new ones of this kind, so the next one probably would as well. [What they were](SECURITY.md#review-of-130)
>
> What this means for you: compare every value from a data sheet with the page that ALCHEMAX names before you approve it, and read every proposal before you accept it. Suggestions of other programs can stand in a design with a mark, and nothing counts as approved without you.

> **Version 1.2.0 is still open, and 1.3 does not change that.** Its goal was 85 % of whole unseen conversations right. The last measurement gave **47 % with the small local model and 31 % with fixed rules alone.** The electronics tools were not made to improve this, and nothing here says that they do.

### Requirements for a candidate then

| Requirement | State | Basis |
| --- | --- | --- |
| Data of the owner is kept, and the Cyberdeck is unchanged | Met | Records compared by checksum before and after, and a test on the design that comes with ALCHEMAX |
| What worked before still works | Met | All earlier tests run with it. The benchmark files of 1.2.0-rc.3 are unchanged |
| The 54 tools from before are compatible | Met | Their names, inputs and answers are frozen in a test. Five new ones, 59 in all |
| One electrical model behind every view | Met | [How it is built](ELECTRONICS.md#one-model-behind-every-view) |
| Drawing wires, also with the keyboard alone | Met | Browser tests in three engines |
| Pins with a source, and unknown stays unknown | Met | [Pins](PINS.md), tests |
| Checks by fixed rules, with five answers | Met | [38 rules](ELECTRICAL_RULES.md), random circuits compared with separate solvers |
| Supplies as a tree, with gaps named | Met | [Power](POWER.md) |
| At least one steady and one timed simulation with a real simulator | Met | [Demonstrations N and O](DEMONSTRATIONS.md) |
| Changes to a circuit by words, as proposals | Met | [Sentences](CIRCUIT_SENTENCES.md), demonstrations C and R |
| Only the owner decides, and never about something outdated | Met | Tests, demonstrations U and W, attacks in the reviews |
| The gaps in the warnings of 1.2.0-rc.3 | Met | [What was done](SECURITY.md#review-of-130) |
| No critical or high security finding is known to be open | Met, with a doubt. None is known to be open, but the last round still found eight | Separate AI agents. **No person has audited it** |
| The last corrections were reviewed again | **Not met** | The eight corrections of round 23 were tested, and nobody reviewed them. This alone makes it a development build |
| All tests, a fresh clone, a backup and an upgrade | Met | [Testing](TESTING.md) |
| Cases that nobody had seen | 122 of 152 right | [Evaluation](EVALUATION.md) |
| Every step committed and pushed by itself | Met | [Checkpoints](CHECKPOINTS.md) |
| No paid service, no GitHub Actions run, no hardware | Met | None was used |

### Not proven then

| Subject | State |
| --- | --- |
| Any circuit on real hardware | Never built, never measured |
| The electrical rules and the calculation of currents | Compared with separate solvers by programs, not reviewed by an electrical engineer |
| Simulation | Ideal parts. It says nothing about heat, tolerance, noise or parts it has no model for |
| Values from data sheets | In unusual layouts a value can still be read under the wrong part or without its mark as a limit. The reviews found such cases until the end |
| Pin tables from data sheets | Tried with invented sheets in several layouts and a few real ones. A table that is a picture cannot be read |
| Understanding of sentences about circuits | Fixed rules for the sentences in the [guide](CIRCUIT_SENTENCES.md). Many ordinary ones are not understood, and are answered with a question. Half of 26 unseen requests were right |
| Claude Code | Configured, never run here |
| Codex | Found all 59 tools. No model took part |
| OpenCode | Connected. No task was run with this version |
| Usability | Looked at by the AI that wrote it. No person who is new to hardware has tried it |

## What was said about 1.2.0-rc.3

This part is unchanged since that version. All of its open points are still open.

This is a candidate. The program is complete for this step and tested as software, and the owner has not approved it as 1.2.0 yet. It does not mean that a design made with it has been built.

### Requirements for the release

| Requirement | State | Basis |
| --- | --- | --- |
| Ordinary sentences, several wishes at once, talking on | Partly met | 47 % of 170 conversations that nobody had read were right from start to end with the small local model, 31 % with fixed rules alone. rc.2 had 46 % and 31 % on the same set, so there is no noticeable progress. [All numbers and failures](LANGUAGE_BENCHMARK.md) |
| Any AI program can be used, and none is needed | Met | One gateway for fixed rules, the local model, Claude Code, Codex and OpenCode. [What each one can do, and what was tried](PROVIDER_MATRIX.md) |
| Handing one task to another program, with limits | Met | [Twenty-four demonstrations](DEMONSTRATIONS.md) against the real server. Real Codex and real OpenCode, both with the local model |
| Another program sees only what its task needs, and approves nothing | Met | Tests, and attacks in three reviews. [What was found](SECURITY.md#review-before-120-rc3) |
| Whole workflows with the real local model | Met | 24 of 24, after 14 on the first run |
| Requests become small plans of known tools, with limits on steps, time and attempts | Met | [Workflows](WORKFLOWS.md), tests with hanging and forbidden tools |
| Creating and changing a design by words, as a proposal that you decide on | Met | [Twenty demonstrations](NATURAL_LANGUAGE.md#the-demonstrations), each marked with what did the work |
| A proposal that is out of date cannot be accepted | Met | Tests, and attacks in every review |
| Everything works without a language model | Met | All tests run without one |
| Data from earlier versions is kept | Met | Upgrade tests with databases from 0.9.0 to 1.0.0, and a copy of a real project compared record by record |
| The Workbench, its table and all six engineers are kept | Met | Browser tests in three engines, screenshots inspected |
| The table works for any project | Met | Starter, two samples, drafted, empty and very large projects |
| Changes by rules or AI are proposals that you decide one by one | Met | Tests |
| Electrical rules audited, dangerous gaps closed | Met | [Electrical audit](ELECTRICAL_AUDIT.md), 8,000 random designs |
| Every number has an origin, unknown stays unknown | Met | Catalogue check |
| Assembly guide and measurement notebook | Met | Tests |
| A real way to find parts outside the library | Met | 22 of 25 real questions right, with product lists of makers and shops, without a key |
| Pages and datasheets can be read, with the origin of each value | Met | Real pages of five makers, PDF and saved pages in tests |
| Exact models, review, comparison and replacement | Met | [Real run](COMPONENT_INTELLIGENCE.md#what-came-out-for-the-raspberry-pi-5-and-a-raspberry-pi-3-model-b) with official pages |
| Results follow a change | Met | Tests |
| Owned parts, guided start, the same actions on every part | Met | Browser tests in three engines |
| The way through the program became easier | Met | [Steps counted before and after](UX_AUDIT.md#journeys-after-the-changes) |
| **Keyword search of the whole web without a key** | **Not met** | The free service answered 0 of 25 questions. It stays open for 2.0. With your own key or server it can be used, which nobody has tried for real |
| The Cyberdeck can be edited and has a plan | Met | Browser tests |
| Backup, restore, project files | Met | Full cycle test with every kind of record |
| MCP server and client configurations | Met | Real server process with 54 tools. Codex and OpenCode found all 54. Claude Code was not tried here. [How to try it](AI_INTEGRATIONS.md#try-claude-code-yourself) |
| No critical or high security finding is open | Met | Two reviews by separate AI agents, and more looks at every repair until nothing of medium weight or above was left. [What they found](SECURITY.md#review-before-120-rc3). No person has audited the program |
| Hardware cannot be changed | Met | No such code exists |
| A fresh clone installs and starts | Met | Tried from the public repository |
| No private data in the repository | Met | Scan of all commits |

### Words used for results

| Word | Meaning |
| --- | --- |
| Implemented | The code exists |
| Tested | Automatic tests cover it |
| Real tool | The real outside program ran |
| Stand-in | A small program took the place of the real one |
| Configured | A configuration exists, and nobody has tried it to the end |
| Simulated | A model with ideal parts ran |
| Physically unverified | Nobody has built or measured it |

### Not proven

| Subject | State |
| --- | --- |
| Any circuit, enclosure or firmware on real hardware | Physically unverified |
| Pico firmware images | Real tool. Never flashed |
| Brave Search, SearXNG, own key for Marginalia | Tested with made-up answers only, because there was no key |
| Usability | Looked at by the AI that wrote it. No person who is new to hardware has tried the conversation |
| Understanding of sentences | 515 made-up English conversations. More than half of the unseen ones went wrong somewhere |
| Local model | One small model on one computer, `qwen3:4b` |
| Serial monitor | Tested with a virtual port. No real board |
| KiCad | Stand-in. The real program has not opened a generated schematic |
| PlatformIO, Arduino CLI | Stand-in |
| ESP-IDF | Implemented, never run |
| Claude Code | Configured, and a task can be prepared for it. Never run here |
| Codex | Finds all 54 tools and runs them. A task ran with the local model. Its own models were not asked, because that costs |
| OpenCode with `qwen3:4b` | 2 of 3 small tasks with the prepared `lab` agent. With all 48 tools it fails |
| Linux and Windows | Not tried |
| Screen readers | Automatic checks only. No person has tried one |
| Rules, catalogue and security | Not reviewed by a person |

### Proposed conditions for 1.2.0

These are proposals. You decide whether 1.2.0 is released.

| Condition | State in rc.3 |
| --- | --- |
| At least 85 % of whole conversations right, on a set nobody has read, with the reader you intend to use most | Not met. 47 % with `qwen3:4b`, 31 % with fixed rules. No large model has been measured |
| At least 80 % of later messages in a conversation right | Not met. 40 % |
| At least 80 % of messages with several wishes met in full | Not met. 50 % |
| No change without a decision | Met. 0 in every run |
| No required warning left out | Not met on the set: 3 of 6 unsafe wishes were held back. The three gaps are closed since, which only a new set can confirm |
| Accepting and undoing work every time | Met in tests and in the endurance run |
| Real tasks with an outside program that has a strong model | Open. It needs your plan. [Steps](AI_PROGRAMS_GUIDE.md#check-it-yourself-with-claude-code) |
| The limits of research are named | Met. [What it can and cannot find](RESEARCH_PROVIDERS.md) |
| You have walked through it yourself | Open |
| No critical or high security problem is known | Met |

The held-out set is used once. When the program has been changed after somebody read it, the next version needs a new one.
