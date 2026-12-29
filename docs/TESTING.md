# Testing

## Commands

| Command | What it does |
| --- | --- |
| `npm run test:quick` | Types and the fast tests. For after every small change |
| `npm run test:engineering`, `npm run test:security` | Everything about one side of the program |
| `npm run test:standard`, `npm run test:full`, `npm run test:release` | Everything in one browser, in three browsers, and with a fresh copy and steady use. [Which one, and when](DEVELOPER_GUIDE.md) |
| `npm run check` | Types, unit and integration tests, build, scan for private data |
| `npm run e2e` | Browser tests in Chromium, Firefox and WebKit |
| `npx playwright install` | Downloads the test browsers. Needed once |
| `node scripts/check-catalog.ts` | Checks the component catalogue |
| `npm run measure` | Measures speed and memory, in about a minute |
| `node scripts/endurance.ts 31` | Uses a temporary copy for 31 minutes and restarts it halfway |
| `npm run local-model` | Gives a model in Ollama three small tasks on a fictional project |
| `npm run tools -- pico openscad` | Fetches optional tools, so that their tests run too |
| `npm audit` | Looks for known vulnerabilities |
| `npm run demonstrate-circuit`, `npm run demonstrate-integrity`, `npm run demonstrate-invention` | Go through 24 demonstrations with circuits, in about five seconds, 20 about proof and permission, in about 30, and six made-up inventions from a sentence to the export, in about three minutes |
| `node bench/v2.ts bench/v2-heldout-b.json` | Says 120 sentences to the conversation and compares what comes back. [Results](EVALUATION.md) |
| `node bench/electronics.ts bench/electronics-dev.json` | Asks questions about circuits that have one right answer. [Results](EVALUATION.md) |
| `node bench/run.ts bench/dev.json` | Holds the conversations of the language benchmark and scores them. `--model qwen3:4b` adds a local model. [Method and results](LANGUAGE_BENCHMARK.md) |
| `node bench/workflows.ts` | Runs 24 whole workflows with a real local model on made-up projects |
| `node bench/research.ts` | Asks real sources for 25 parts. This one uses the network |

Tests use temporary data folders. They never touch `data`, and they need no network, no hardware and no model.

## Results for 1.9.0-dev.5

On 29 December 2026, macOS, Apple M4, Node 26.15.1, all on `acab40f`, the last change to the program, unless it says otherwise.

| Check | Result |
| --- | --- |
| Types, build | No errors |
| Unit and integration | 6,372 passed, 0 failed, and 5 written down as not done yet |
| Chromium, Firefox, WebKit | 542 passed, 0 failed, 2 not run in WebKit on purpose. In a fresh copy from GitHub |
| Demonstrations | The older one: 23 of 24. Circuits: 24. Integrity: 20. The six inventions with the workflows: 85 done, 8 left out with the reason, 0 failed. No local model was running |
| Unseen requests, by the built-in reader | 52 of 96. [The set](EVALUATION.md) |
| Codex and OpenCode without a model | Codex 0.180.0 found all 90 tools and ran six of them. OpenCode 2.5.1 connected |
| **Claude Code with the tools** | **Not run.** No session was connected |
| Starting several servers at the same moment | Two at a time on the same data: 0 of 234 stopped, where 4 of 234 did before. Six at a time on new data: 0 of 396, where 1 of 468 did before. The second difference is too small to prove anything |
| The tools for AI programs | All 90 take the same inputs as in 1.9.0-dev.3, compared with a stored copy |
| Scan for private data | Nothing found |
| `npm audit` | 0 known vulnerabilities |
| The proposals that wait in the development data | All nine are judged as before, and the data is unchanged |

Not repeated for this version: the long run of steady use, and the runs with a local model.

## Results for 1.9.0-dev.4

On 29 December 2026, macOS, Apple M4 on battery, Node 26.15.1, all on `3ea58b4`, the last change to the program, unless it says otherwise.

| Check | Result |
| --- | --- |
| Types, build | No errors |
| Unit and integration | 6,272 passed, 0 failed, and 5 written down as not done yet |
| Chromium, Firefox, WebKit | 539 passed, 0 failed, 2 not run in WebKit on purpose. In a fresh copy from GitHub |
| Demonstrations | The older one: 23 of 24. Circuits: 24. Integrity: 20. The six inventions with the workflows: 85 done, 8 left out with the reason, 0 failed. No local model was running. One circuit demonstration failed at first, see below |
| Unseen requests | 59 of 96 on `2fd4979`, and 44 of 96 for 1.9.0-dev.3. The three corrections after that changed none of these answers from right to wrong. [Both sets](EVALUATION.md) |
| The tools for AI programs | All 90 take the same inputs as in 1.9.0-dev.3, compared with a stored copy |
| Scan for private data | Nothing found |
| A fresh copy from GitHub: install, types, build | Passed |
| `npm audit` | 0 known vulnerabilities |
| The proposals that wait in the development data | All nine are judged as before, and the data is unchanged |

**The desk timer again.** The eight sentences that the owner's timer was tried with were said to a copy of the data. Each got a fitting answer. "Move a button to another suitable pin and update the firmware" became one proposal: one wire from IO32 to IO23, and one number in `src/pins.h`. The other files of the program were left alone and named. One weakness: "Actually, don't change the enclosure" looks at the newest waiting proposal only, and an older one that would make the enclosure smaller is not mentioned.

**What went wrong on the way.** The demonstration "A voltage that does not fit" failed at first. It expected a proposal with a warning, and since this version such a wire is refused with the reason. The program was left as it is, and the demonstration now checks the refusal and the danger that it names.

Not repeated for this version: the long run of steady use, and the runs with a local model.

## Results for 1.9.0-dev.3

On 29 December 2026, macOS, Apple M4 with the charger connected, Node 26.15.1, all on `3074b5f`, the last change to the program.

| Check | Result |
| --- | --- |
| Types, build | No errors |
| Unit and integration | 5,975 passed, 0 failed, and 5 written down as not done yet |
| Chromium, Firefox, WebKit | 539 passed, 0 failed, 2 not run in WebKit on purpose |
| Demonstrations | The older one: 23 of 24. Circuits: 24. Integrity: 20. The six inventions with the workflows: 85 done, 8 left out with the reason, 0 failed. No local model was running |
| Known parts | 60,000 random designs in which one part replaces another: the same wires as 1.9.0-dev.2 |
| Ideas | 600 drafted ideas compared with 1.9.0-dev.2: the same parts, wires and questions |
| Scan for private data | Nothing found |
| A fresh copy from GitHub: install, types, build | Passed |
| `npm audit` | 0 known vulnerabilities |
| The proposals that wait in the development data | All nine are judged as before |

**A timer without any model, through the real server.** On a copy of the data, a brief that says "an ESP32, a small OLED display and two buttons, under 2,000 rupees" became one proposal with four open parts, their wires, the budget and the starting files: 14 calls, none failed, 25,249 characters. No board was chosen. Naming the board afterwards puts the display on IO21 and IO22 of an ESP32-DevKitC V4, and on GP2 and GP3 of a Raspberry Pi 3 Model B+. It was called by a script that Claude Code wrote, and not by Claude Code through its own connection.

**What went wrong on the way.** The first complete browser run had 59 failures. Most came from the copy it ran in, which only pointed to its modules. The others used the Raspberry Pi 3 as a part that the library does not have. These tests now get a library without it. A speed limit of 20 seconds was missed twice while ten test processes ran at once. With five, and alone, it holds, and the old version is as fast.

Not repeated for this version: the long run of steady use, and the unseen sentences.

## Results for 1.9.0-dev.2

On 29 December 2026, macOS, Apple M4 on battery, Node 26.15.1, all on `f9e240c`, the last change to the program, unless it says otherwise.

| Check | Result |
| --- | --- |
| Types, build | No errors |
| Unit and integration | 5,944 passed, 0 failed, and 5 written down as not done yet |
| Chromium, Firefox, WebKit | 536 passed, 0 failed, 2 not run in WebKit on purpose |
| Demonstrations, on `fb4fc6c` | The older one: 23 of 24. Circuits: 24. Integrity: 20. The six inventions with the workflows: 85 done, 8 left out with the reason, 0 failed. One more than last time was left out, because no local model was running |
| Scan for private data | Nothing found |
| A fresh copy from GitHub: install, types, build, start | Passed |
| `npm audit` | 0 known vulnerabilities |
| The owner's data | Projects, revisions and the eight waiting proposals compared by checksum before and after the database got its new columns: the same |

**What went wrong on the way.** The first complete browser run had two failures in Firefox, while the demonstrations ran beside it. One of them came back alone, once in ten. It was a real fault: the button "Accept" was ready while the card above it still grew, so a press could miss. After the correction both tests passed 30 times in a row. A speed limit of 20 seconds was missed once, with 26.6 seconds, right after the browser tests. Alone and side by side with the old version, the same test takes 9 seconds in both.

Not repeated for this version: the long run of steady use, and the unseen sentences. The conversation was not changed.

## Results for 1.9.0-dev.1

On 29 December 2026, macOS, Apple M4 with the charger connected, Node 26.15.1. **Two runs, and it is said which one saw what.**

| Check | Result | On which state |
| --- | --- | --- |
| Types, build | No errors | `f75b16a`, the last change to the program |
| Unit and integration | 5,876 passed, 0 failed, and 5 written down as not done yet | The same |
| Chromium, Firefox, WebKit | 533 passed in Chromium, Firefox and WebKit, 0 failed, 2 not run in WebKit on purpose | The same |
| Demonstrations | All of the older ones, and the six inventions with the fifteen workflows: 86 steps done, 7 left out with the reason, 0 failed | The same |
| Catalogue, scan for private data | No problems, nothing found | The same |
| A fresh copy: install, types, tests, start | Passed, on the same earlier commit | `c678419`, before the last two corrections of the supply walk |
| Steady use | 30 minutes without a pause, with a server killed halfway, passed, on the commit before the last three corrections of the supply walk | The same |
| `npm audit` | 0 known vulnerabilities | The same |
| The owner's data | Unchanged, compared by checksum, read-only | At the end |
| Unseen sentences | 63 of 96 by fixed rules, 65 of 96 with the local model. [What that means](EVALUATION.md) | `742a82c` |

Speed limits in tests were missed several times while four or five jobs ran on the computer at once. Each of those tests passes alone with room to spare. A count of calls to a misbehaving local model went from 4 to 5 on purpose: one for the reading of the whole request.

## Results for 1.8.0-dev.1

On 29 December 2026, macOS, Apple M4 with the charger connected, Node 26.15.1. **Two runs, and it is said which one saw what.**

| Check | Result | On which state |
| --- | --- | --- |
| Types, build | No errors | The final one |
| Unit and integration | 5,603 passed, 0 failed, and 5 written down as not done yet | The final one |
| Chromium, Firefox, WebKit | 521 passed in Chromium, Firefox and WebKit, 0 failed, 2 not run in WebKit on purpose | The final one |
| Demonstrations | 23 of the 24 from 1.2 (one needs a language model), 24 of circuits, 20 of integrity, and the six inventions with 70 steps done, 7 left out with the reason and 0 failed | The final one |
| Catalogue, scan for private data | No problems, nothing found | The final one |
| A fresh copy: install, types, tests, start | Passed | `1d2209d`, three commits before the end. After it only two rules, two readers and texts changed |
| Steady use | 30 minutes without a pause, with a server killed halfway, passed. The run ends with a failure if anything unexpected happens, and it did not | The same |
| `npm audit` | 0 known vulnerabilities | The same |
| Backup and restore | A design with a housing, three artifacts and a telemetry session came back the same, and the session was still called made-up | Tried once by hand, on `d9c12c1` |
| The owner's data | The Cyberdeck is the same byte for byte in the original, the backup and the copy | At the end |
| Unseen sentences | 48 of 120 and 76 of 120. [What that means](EVALUATION.md) | `7cba874` and `dc4684a` |

The first complete run in three browsers, earlier in the night, found six failing tests. Two were real faults in the new pages. [Checkpoint 17](CHECKPOINTS.md)

A 503 from the test server appeared once in WebKit while another test was failing. It did not come back in three complete runs, and its cause is unknown. The two older WebKit faults did not come back either, and their causes are still unknown.

Speed limits in tests were missed three times in the night, each time while other jobs ran on the same computer, and each test passes alone with room to spare.

## Results for 1.3.0-dev.2

`npm run test:release` on 28 December 2026, on the final code. macOS, Apple M4 on battery, Node 26.15.1.

| Check | Result |
| --- | --- |
| Types | No errors |
| Unit and integration | 4,733 passed, 0 failed |
| Chromium | 168 passed, 0 failed |
| Firefox | 161 passed, 0 failed |
| WebKit | 159 passed, 0 failed, 2 not run, because Safari reaches links with the Tab key only after a setting of the system is changed |
| Demonstrations | 24 of 24 for circuits, 20 of 20 for integrity, 23 of the 24 from 1.2. One needs a language model and was left out |
| Random circuits against a separate solver | 6,000 circuits. No danger on record passed without a word |
| Made-up data sheets | 1,503 documents, 4,423 numbers offered, none wrong. [How much is not read](DATASHEETS.md#when-a-number-is-shown-as-a-number) |
| Cases that nobody had seen | 98 of 150 right. [What that means](EVALUATION.md) |
| Cases of the version before, as a check for losses | 127 of 152, and 122 when they were new |
| Catalogue | 67 parts, 0 problems |
| Fresh copy | Installed, types correct, all tests passed, started, in 88 s. It is a copy of the files |
| Clone from GitHub, commit `a41fe24` | Installed, types correct, 4,726 tests passed and 7 skipped, because they need the Pico SDK or OpenSCAD in the folder. It started. No private data in any commit |
| Upgrade | Copies from database versions 1, 2, 3, 4, 6 and 11 opened, among them a copy of real data. All projects, revisions, readings and events are the same |
| Backup and restore | Every record in all 16 tables is the same. Restoring over existing data is refused |
| `npm audit` | 0 known vulnerabilities |
| Scan for private data | Nothing found |

The two WebKit faults from before, a click that chose nothing and typed text that was gone, did not come back in any run of this version. **Their causes are still unknown, so both stay open.**

### Steady use of 1.3.0-dev.2

30 minutes without a pause passed as the last part of `npm run test:release`, with a server that was killed halfway. The program ends with a failure if anything unexpected happens, and it did not.

That run did not keep its figures, so it was done a second time with the same code: 777 actions with made-up projects and without a language model. Among them were 36 wires that were proposed, approved and undone, 36 runs of the simulator, 36 data sheets, 210 messages and 35 tasks for another program. **0 problems.** The server was killed once halfway, and the open window went on working. Its memory was between 188 and 290 MB, with 221 MB early and 226 MB at the end, so it did not climb. The page stayed at 9.4 MB. All rules over the design took 10 ms or less in 95 of 100 cases, and a message was answered in 61 ms, at the longest in 136 ms.

## Results for 1.3.0-dev.1

Run on 28 December 2026 on macOS, Apple M4, Node 26.15.1.

| Check | Result |
| --- | --- |
| Types | No errors |
| Unit and integration | 3,802 passed, 0 failed |
| Chromium | 170 passed, 0 failed |
| Firefox | 158 passed, 0 failed |
| WebKit | 156 passed, 0 failed, 2 not run |
| Random circuits against separate solvers | Run again on the final state. No circuit from complete records that would damage a part passed without a word, with the exceptions that [Security](SECURITY.md#review-of-130) names |
| Demonstrations | 24 of 24 for circuits, 23 of the 24 from 1.2 |
| Questions about circuits that nobody had seen | 122 of 152 right. [All of them](EVALUATION.md) |
| Catalogue | 67 parts, 0 problems |
| Fresh clone | Installed, types correct, 3,795 tests passed and 7 skipped, because they need the Pico SDK or OpenSCAD on the computer |
| Backup, restore and upgrade | A backup of real data was read back and restored, and every record is the same. Five copies, from database versions 2, 3, 5, 6 and 11, were opened with a forced stop in between, and the projects and revisions are unchanged |
| `npm audit` | 0 known vulnerabilities |
| Scan for private data, all commits | Nothing found |

The WebKit fault from 1.2, where typed text was gone, did not come back in this version. That does not prove that it is solved.

One other WebKit test failed once during the work: a click on the Invention Table chose nothing. It passed in 124 repeats and in the final run. The cause is not known, so it counts as open.

A test with a time limit of 8 seconds took 8.3 once, while three browsers had just finished. Alone it takes 3.3 seconds, and the whole set passed when it was run again.

### Steady use

`node scripts/endurance.ts 30` used the program for 30 minutes without a pause, with made-up projects and without a language model. 777 actions, among them 36 wires that were proposed, approved and undone, 36 runs of the simulator, 36 data sheets, 210 messages and 35 tasks for another program. The server was killed once halfway, and the open window went on working. **0 problems.** The memory of the server was between 162 and 266 MB, with 176 MB early and 202 MB at the end, and did not climb steadily. Half of the messages were answered within 36 ms, the slowest took 138 ms.

## Results for 1.2.0-rc.3

Run on 27 December 2026 on macOS, Apple M4, Node 26.15.1.

| Check | Result |
| --- | --- |
| Types | No errors |
| Unit and integration | 2,239 passed, 0 failed |
| Chromium | 155 passed, 0 failed |
| Firefox | 143 passed, 0 failed |
| WebKit | 141 passed, 0 failed, 2 not run |
| Accessibility, axe on 22 pages and the conversation | No violations |
| Page width at 390, 820 and 1920 px | Nothing runs off the side |
| Catalogue | 67 parts, 0 problems |
| `npm audit` | 0 vulnerabilities |
| Scan for private data, all commits | Nothing found |

The accessibility and page width tests run in Chromium only. Seven of the unit tests need the optional Pico SDK or OpenSCAD. Without them these tests are skipped, so a fresh clone reports 2,232 passed and 7 skipped. Two keyboard tests do not run in WebKit, because Safari reaches buttons with the Tab key only after a system setting is changed.

One WebKit test failed once in an earlier run: the text that was typed into the line was gone. What was done about it:

- 235 repeats before and 215 more at double load, all passed.
- The life of the input line was recorded in WebKit and Chromium with a slow connection, 24 and 12 page loads and 16 and 12 messages. The line is never replaced while a page loads. When the panel opens, the keyboard moves to the new line within the same millisecond.
- Reading the code then showed a real fault with the same symptom, in every browser and every time: text that was typed on an empty table was out of sight as soon as the first project arrived. It is repaired, and a new test covers it.

The new test then failed once itself in WebKit, with three browsers and other work running at the same time: the line was empty again. It did not fail in 460 more repeats at high load with a record of every input event. ALCHEMAX moves the keyboard by itself only after a key was pressed and the focused button is gone, which was not the case here. Playwright puts the text in with two separate steps, first the focus and then the text, and text that arrives between them has no place to go. That fits, but it is **not proven**. So one rare failure in about a thousand runs stays open. Both tests now check the text right after typing, which will tell the browser and the program apart the next time. In the runs for rc.3 it did not come back, which does not prove that it is solved.

The browser tests use a made-up internet. Real pages were read by hand, as described in [Component Intelligence](COMPONENT_INTELLIGENCE.md#what-came-out-for-the-raspberry-pi-5-and-a-raspberry-pi-3-model-b).

## Steady use

With 1.2.0-rc.3, a script used a copy with a fictional project for 31 minutes, with `qwen3:4b` for the sentences the rules are not sure of. It asked questions, wrote everyday sentences, asked for several things at once, accepted half of a proposal, took it back, stopped a running request, edited, checked, built solid models, opened every kind of page let an AI client read and write, and handed out tasks. In turn a task was finished after a question, its program was killed in the middle, or it was stopped. Halfway it killed the server and started it again.

| | After 2 minutes | At the end |
| --- | --- | --- |
| Actions | 56 | 794, with 53 tasks for another program |
| Problems | 0 | 0 |
| Server memory | 150 MB | 226 MB, between 150 and 245 MB in between, with no trend |
| Page memory, after clean-up | 7.3 MB | 7.1 MB |
| Database | 4.9 MB | 10.9 MB |
| Rules, 95 % faster than | 4 ms | 5 ms |

318 messages were answered, half of them in under 38 ms. The longest took 6.2 seconds, with the model. A run before it, with the browser tests going on at the same time, had 768 actions, no problem and one answer that took 22 seconds.

**With rc.2 the first two attempts failed**, and that is why such a run is worth its time. In one, the model read a sentence with three short wishes worse than the rules did. In the other, no proposal could be made after nine minutes, because undoing and asking again left a new one each time, and twenty is the limit. Both are repaired.

The database grows because evidence, messages and events are never deleted. Half an hour does not show what happens after days.

## What is covered

- **Calculations**: units, rounding, budgets, regulators, and each electrical rule with good and bad designs
- **Electrical rules**: 8,000 random designs compared with a second model of the same circuit
- **Work at the bench**: assembly log, readings, uncertainty, striking out, proposals item by item, undo
- **Component research**: telling models apart, reading tables and sentences, damage limits, contradictions, who published a page, searches that fail, newer copies, working offline
- **Web safety**: private addresses, changing names, redirects, sizes, time limits, packed bombs, scripts in pages, addresses offered to AI clients
- **Sentences**: several hundred with their meaning, unclear references, several requests in one sentence, numbers with two meanings, questions about safety
- **Conversation**: one question at a time, restart, cancelling, buttons, memory, isolation between projects, nineteen demonstrations from the sentence to the record
- **Several wishes at once**: contradictions, partial failure, accepting one wish of three, words that were not understood
- **Refusals and exceptions**: more than a hundred ways to say that a part should stay, go or be asked about
- **Limits**: met, not met and unknown, with missing sizes and prices
- **Plans**: forbidden tools, hanging tools, limits, foreign projects, wrong answers of a model
- **Out of date**: a proposal after every kind of change below it
- **Replacement**: every kind of consequence, partial acceptance, undo, old results
- **Owned parts, guided start, next steps, search by task**
- **Walkthrough**: one test for each serious problem that the usability walkthrough found
- **Backup**: a full cycle with every kind of record, damaged backups, backups that were changed to deceive, data from 0.9.0, 0.9.1 and 1.0.0
- **Serial monitor**: a virtual port, never a board
- **Failures**: a process killed while it decides, a locked database, broken and endless model answers, six approvals at once, a refresh and a change of project during work
- **Durability**: restart, interrupted jobs, conflicting edits, migrations, export and import, damaged files
- **Tools**: missing, outdated, broken, slow, too much output, cancelled
- **Tasks for other programs**: a real server process as the other side, limits, foreign projects, stopping, a program that dies, answers to questions
- **Too much voltage**: how it is said, and the net that looks at the numbers only
- **Real programs**: clang logic tests, Cortex-M objects, the macOS sandbox, ngspice, Manifold
- **Security**: session key, foreign sites and hosts, path escapes, symbolic links, imported projects, permissions
- **MCP**: real server process, permissions, limits, marking of AI suggestions
- **Table**: selection, perspectives, separation, saved and damaged layouts, project switching, empty and very large projects, wiring mistakes shown everywhere
- **Instruments and questions**: sources of values, no signal before one is recorded, answers without a model, marking of model answers
- **Engineers**: act only on recorded events, never celebrate early, stand on no name or control, replay starts nothing, reduced motion, no frames at rest, lost connection

## What is not covered

- PlatformIO, Arduino CLI, KiCad and Ollama are replaced by stand-in programs in the tests. Ollama was also tried by hand with a real model.
- ESP-IDF builds have not run at all.
- Brave Search and SearXNG answer from made-up data. Marginalia was asked for real and mostly refused.
- Linux and Windows
- Real hardware of any kind
- A person using a screen reader

## Speed

| Measurement | Result |
| --- | --- |
| Start | 169 ms, or 183 ms with a new data folder |
| Workbench drawn, files already cached | 67 ms |
| From a change to its event in the browser | 2.7 ms |
| A question in words, without a model | 3 ms |
| A change in words, up to its proposal | 12 ms |
| All rules and budgets on the Cyberdeck | 0.7 ms |
| ngspice RC run | 362 ms |
| Cyberdeck enclosure model | 93 ms |
| Pulling the invention apart | 60 frames per second |
| Focus mode at rest | No frames, main thread 0 % busy |
| Living mode | Main thread 4.5 % busy |
| Server | 131 MB memory, 0.1 % of one core with one window open |
| Page | 13 MB JavaScript heap, 613 kB main script before compression |

These are medians from one computer and a headless browser. Yours will differ.
