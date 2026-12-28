# Architectural integrity

Written for 1.3.0-dev.2, before any code of this phase was changed. It answers one question: why did 23 rounds of review keep finding serious mistakes, although every one of them was corrected?

The short answer: most of them were not 23 different problems. They were a few permissive boundaries that were patched at one more place each time. This page names the boundaries. [What was changed](#what-was-changed) is filled in as the work goes on.

## Where trust changes hands

| # | Boundary | What comes in | What must never happen there | Where it is decided |
| --- | --- | --- | --- | --- |
| B1 | A sentence becomes an intention | Words of the owner | A part of the wish is dropped without a word | `core/plain.ts`, `core/intent.ts`, `core/planner.ts` |
| B2 | A model or another program asks for something | Structured requests | It writes something that counts as the owner's | `server/permit.ts`, `server/guard.ts`, `server/minds.ts`, `mcp/tools.ts` |
| B3 | A document becomes text | Bytes from strangers | Code runs, or the network is reached | `server/workers`, `server/worker.ts`, `server/research/net.ts` |
| B4 | Text becomes a candidate value | Lines and tables | A guess looks like a value | `core/extract.ts`, `core/datasheet.ts` |
| B5 | A candidate becomes a value of a part | Facts in a review | It goes in without a person, or loses where it came from | `core/research.ts`, `server/research/desk.ts` |
| B6 | Values become findings | Records and wires | Something unknown counts as fine | `core/checks.ts`, `core/reach.ts`, `core/verdict.ts` |
| B7 | A wish becomes a proposal | Items | It is applied to something else than it was worked out for | `core/proposal.ts`, `core/change.ts`, `server/store.ts` |
| B8 | A proposal, an edit or an old revision becomes the design | A whole design | It gets past a check that another way has | `server/store.ts`, `server/http.ts`, `server/bundle.ts` |
| B9 | A circuit is simulated | A netlist | Text in it reaches ngspice as a command | `core/circuit.ts`, `server/workers` |
| B10 | One project touches another | Ids | Something is read or written across | `server/store.ts`, `server/guard.ts` |

## Risk map

Each row is a root cause and not a single mistake. "Seen in" names the rounds in [the security page](SECURITY.md#review-of-130) that it explains.

| # | Weakness | Root cause | Boundary | What protected it so far | How it fails | Correction | Kept by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R1 | The reader of data sheets fills in a number unless a list of words objects | **Allowed by default.** About a dozen lists (names, makers, kinds, headings, relatives) decide what is *not* ours. A document that nobody thought of passes | B4 | A person has to approve. The line is shown as printed | A value of a sister model, of another column, or a damage limit stands in our field with full confidence. Seen in 14 to 23, in every round | Turn it round: a number is filled in only when a short list of conditions is proven. Everything else is an open candidate with the printed line and a reason | Tests on layouts that were never named in a list |
| R2 | Not every way into the design runs the same checks | Every way grew its own. Restoring a revision writes to the table directly. The question "does this bring in a confirmed incompatibility?" is asked for proposals only | B8 | Findings show it afterwards. Wires stay "provisional" | A wire that a proposal could not bring in without a warning comes in through an edit, a tool of a program, an undo or an old revision, and no one is told at that moment | One function that every write passes. It knows who asks, and it always runs all checks | One test per way in, and one that no other place writes to the table |
| R3 | How far a value can be trusted is spread over several fields | `basis`, `status`, `method`, `origin`, `limit` and `unclear` are read together, in slightly different ways in different places | B5, B6 | Values from models are marked. Only the maker with an address can be "verified" | Two pages say different things about the same value. A new place forgets one of the fields | One function that names the state of a value, with every step that is allowed from one state to the next | A table of all steps, and a test that no other step is possible |
| R4 | Contradictions are seen only between values of the same kind | Compared were lines with the same key and the same kind of limit | B4, B5 | Conflicts between two sources are shown | A recommended value above the damage limit has no word. Neither has a pin with two names | Compare what can be compared: order inside a line, working range against damage limit, sources, pins. Never two values only because the unit is the same | A list of pairs that must be reported, and one of pairs that must not |
| R5 | Whether a removal is dangerous was read from the words | The warning came from the sentence and not from the design that would result | B1, B6 | The findings of the changed design in the preview | Tried on 1.3.0-dev.1: "Can I skip the resistor?" gets "I could not match this", with no warning. The rule about lights asks for a resistor, even where a driver sets the current | Work out the design as it would be, and compare the findings. Ask for a mechanism that limits the current, not for a resistor | The same removal in many wordings, and by hand |
| R6 | Files and the database can part when the program ends in the middle | Firmware files are written inside the transaction, but a file does not roll back when the process dies | B7, B8 | An error in the running program puts the files back | After a crash the file is new and the design is old. The proposal can then not be accepted, because "the file changed" | Write down what is about to be written, and put it back at the next start when the design does not know it | A test that ends the process in the middle |
| R7 | Part of a wish can be left out | The reader is a long list of patterns. What no pattern takes is listed as "not understood", but conditions inside a sentence that was understood are not | B1 | Pieces that nobody read are shown | Tried on 1.3.0-dev.1: "Add another button, but do not increase the enclosure size." prepares the button, shows a table of sizes for the second half, and calls that "Done". The limit is lost and looks as if it had been kept | Conditions are read before anything else, stay with the wish, are checked against the result, and are named when they cannot be checked | A set of wishes with conditions, each of which has to appear in the answer |
| R8 | "Connected" can mean five things | One word for a setting, a program that was found, a connection, a tool that ran, and an answer | B2 | The page about programs already tells some of them apart | Somebody believes that a whole task was checked with a program, when only the connection was | Six separate states, each with its own proof | Tests that no state follows from the one before it |

## The same check in more than one place

- **Voltage against a limit** is worked out in `checks.ts` (findings), `verdict.ts` (one wire, one question) and `volts.ts` (voltages in a sentence). All three use `Flow` in `reach.ts` for what is known about a pin. They stay apart, because they answer different questions. The limit itself comes from one place.
- **Whether something belongs to our model** is decided in `extract.ts` by six functions that look at names, titles, tables, relatives, families and neighbours. This is R1.
- **Who may write what** is decided in `permit.ts` (which tool), `guard.ts` (which task) and `restrainAgent` (what it counts as). These are three layers and no duplicates: each one still holds when the one before it fails.
- **A fresh proposal** is checked when it is stored and again when it is decided. That is on purpose.

## What was not found to be weak

- The simulator gets numbers and names that ALCHEMAX writes itself. No text of a user, a document or a program reaches ngspice. It runs in a process without file access and without network.
- Documents are opened in a process of their own, with limits for memory, time and size. Its answer goes through a fixed form.
- The network goes through one door with rules for addresses. Addresses of the own network are refused, also after a redirect.
- Proposals, evidence, revisions and events cannot be changed in the database after they are written. Triggers refuse it.

## What was changed

### R2, one door to a design

`core/gate.ts` holds one function that every change of a design passes, and one table that says what each way in does about each check. `server/store.ts` has one line that changes a stored design and one that makes a new one. A test reads the source and fails when a second one appears.

| Way | Counts as a suggestion of an AI | "Reviewed" and ticked checks that do not hold | A confirmed incompatibility that was not there before |
| --- | --- | --- | --- |
| By hand | no | refused | has to be read first |
| By an accepted proposal | no | refused | has to be read first |
| By the tool of a program, or by a model | **always** | refused | **refused**, also when the program says that somebody read it. It can hand in a proposal |
| By ALCHEMAX itself | no | refused | refused |
| By undo, or by going back to a revision | no | opened again | comes in and is said, because that design existed |
| From a file, a copy or a draft | no, but imported claims are lowered | opened again | comes in and is said |

What the owner only found out, such as the true limit of a supply, is stored without a question, and what follows from it is said. Otherwise the program would push somebody to keep a wrong number.

New for the owner: a change by hand that does not go together opens a question. Before, it was stored, and only the findings showed it. New for programs: `wiring_connect` refuses such a wire. No form of a tool has changed.

### R3, one place that says how far a value has come

`core/evidence.ts` works out the state of a value from the review and stores it nowhere. It holds the table of all steps from one state to the next, with who can cause each. 300 random reviews with owner edits are run through, and every change has to be a step of that table. "Verified" is given in two files and nowhere else, and a test reads the source for that.

Three ways to get more trust than was earned are closed:

- The form for a part of your own accepted "verified" from whoever sent it. Now it can only say what the owner says. What was verified before stays so only while it is unchanged.
- A quote could be typed that does not stand in the document it names. Now it is looked up there.
- An approval survived when the part number, the version or the board revision was changed. Now it waits again.

One label was wrong as well: a pull-up resistor from the library was always called "verified" in a finding, whatever its record said.

### R1, a number needs proof

The reader used to fill a number in unless one of some twenty checks objected. Each review found another layout without its check. `core/admit.ts` turns this round. It knows no signs of trouble, only what a line must have to be understood, and everything else stays text with a reason. All ratings pass it, from one place in `core/extract.ts`.

What it replaced: three passes over documents about several parts are now one rule, and reading limits out of sentences is gone.

Measured on the 35 real documents and pages that were collected for 1.1.0: 42 numbers of 65 lines before, 7 of 69 after this step and 5 of 70 after [the review](#what-the-review-of-this-phase-changed). They were compared with the page by hand and are right. In the test, 400 clean and 1,500 messy made-up sheets are read, whose true values are known. Clean ones are read by more than 99 %, and no messy one gives a wrong number. 24,500 more were run once, with the same result. These sheets come from the same author as the reader, so this is no independent proof.

One careful mistake stays: a title in the middle of a table, without a header below it, can leave working values marked as damage limits.

### R4, contradictions by meaning

`core/contradict.ts` holds every comparison between values of one part. Before, only two values of the same kind were compared, so a working range beyond the damage limit went through, and 0.15 A against 250 mA was not seen.

- Only pairs that mean the same or depend on each other are compared. The list is short and written down in the code.
- Nothing is chosen. Both statements stay, and the answer names what cannot be concluded.
- In a library part that contradicts itself, both values count as assumptions, for the rules, the budget and the simulation at once. They still warn, and nothing passes because of them. The first version made them unknown, and the tests showed that this silenced warnings. This is done in one place, where a design asks for a part. It added the 38th rule.
- Programs that connect over MCP saw only contradictions between lines of tables. Now they see all of them.

### R5, what a change does, and what limits a light

The rule about LEDs asked for a resistor in every case. It now asks what limits the current. Three things count: a resistor in the path, a resistor that the record of the light names inside it, and an output whose documented record says how much it lets through. The last two are compared with what the light can take. An output whose record is silent gives a warning that says so, and a plain supply or a controller pin stays an error. What is assumed, or what a project writes about its own pins, does not count, so nobody can talk the error away.

The warning about leaving a part out looked for a resistor beside a light. `core/consequence.ts` now builds the circuit with a wire in place of the part, runs all rules over it and tells what is new, whatever the part is called. It finds two resistors in a row that must not both go, and a pull-up that would become a short. "No new finding" is told together with the sentence that this proves nothing.

All 38 rules were read again, and each is named by a test. The power sum could say "every rail stays within its limit" beside an error of the same supply, and the stored result was no failure. Both are repaired.

### R6, a proposal is there completely or not at all

What was already sound stays: the text of a proposal cannot be changed, not even in the database, accepting and applying are one step, each item rests on a fingerprint of what it names, and only the owner decides. No tool for programs can accept anything.

- **Files.** Before a proposal writes a firmware file, `server/pending.ts` puts down what was there and what will be. The next start compares that with the database. If the proposal counts, the files are finished, otherwise they are taken back. A file that somebody changed since is left alone and named. The tests kill a real process between two files and right after the database has agreed.
- **Two programs at once.** Three processes accept the same proposal at the same moment. One succeeds, and the design changes once.
- **Old proposals.** One from before 1.2.0 has no fingerprint. It now holds only for the very version it was made for.
- **A card.** `proposal_inspect` tells, under `about`, the project, the design version and revision it was made for, the operations, the parts, pins, nets and files it touches, new findings, evidence that is needed, what is unknown, stored results that no longer hold, and who decides. Input forms are unchanged.
- **Wires that go along.** A proposal that took out a part did not show which wires, pins and nets go with it. Now it does.

### R7, a condition stays with its wish

"Add another button, but do not increase the enclosure size." used to prepare the button and answer the second half with a table of sizes. Now `core/conditions.ts` cuts every sentence into wishes and conditions before anything else is read. Whatever was said is in one of the two, which a test checks with 2,700 combinations.

- A condition travels with the wish to the one place where rules store a proposal. There the design is compared as it is and as it would be. Numbers are read and judged by the code that was there for requirements.
- What clearly breaks a condition is not prepared, and the reason is named.
- "Kept" is only said when records show it. The enclosure keeps its size, but whether the button fits has not been worked out, so the answer is "not proven".
- What no rule can judge, such as "it must be waterproof", is named as such and written into the proposal.
- After a question in between, the condition still counts.
- One condition can be about several things: "do not make it larger and keep the fan". At first only the first of them was judged, and the second looked as if it had been kept. That was noticed when the page was looked at, and not by a test. Now each thing is a condition of its own and gets its own answer.
- "Remove the display and the button. Put the button back." prepares nothing and asks.

The reader of wishes itself did not grow, except for one line of [other words for a wire](#r5-what-a-change-does-and-what-limits-a-light). Without a change in the message, everything is read as before.

### R8, six facts instead of one word

"Connected" could mean a settings file, a program that was found, a connection, a tool that ran, a model that understood, or a finished task. `core/capabilities.ts` now keeps six lines, each with its own proof, and a test takes every single one away and checks that the others do not bring it back. A connection is written down when it opens, also when no tool follows.

Whether a model understands enough is only shown after the owner ran [24 frozen questions](PROVIDER_CHECK.md). Nobody has done that yet, and no program of the owner was started for this work.

## What the review of this phase changed

AI reviewers attacked the result in rounds ([what they found](SECURITY_REVIEW_1_3_DEV2.md)). The findings of the first round had eleven causes, and each cause was closed in one place where that was possible.

| | Cause | What closes it | Kept by |
| --- | --- | --- | --- |
| C1 | A number was not compared with its text | The reader marks raised and lowered figures as such. A lowest value above the highest one, or a value that would count as "usual" without the word, stays text | `test/admit.test.ts` |
| C2 | What stands around a value counted as fine | `core/above.ts` turns this round as well: every word in the titles, groups and column heads above a line has to be known. An unknown word is the reason to show the line and fill in nothing. The same goes for conditions and footnotes: both have a closed list of what is harmless, and everything else means no number. A supply current has to prove in its own line that the part was at work | 4,000 made-up sheets with 20 kinds of traps, no wrong number. `test/final-look.test.ts` |
| C3 | A second way around the check | A local model may point at a line. It never fills in a number any more, not even one that stands there. **This ability was taken away** | `test/research.test.ts` |
| C4 | Equal spelling decided what is compared | Pins, packages and signs are brought to one form first. What may differ is said to be uncertain | `test/contradict.test.ts` |
| C5 | A result was not tied to its part | Every result stores a fingerprint of all it stands on, piece by piece: the circuit with its values and the records behind it, the sources of the firmware, the case, or the KiCad files. What does not count is listed by its exact place, and a test changes every single field and fails when a rule notices something that the fingerprint does not. An inspection stands on circuit, program and case, unless every word of it speaks of wires and joints. A current or a voltage stands on the program, and "no program yet" is a state that the first program ends. A temperature, and whether something works, stand on the case as well. A resistance stands on the circuit alone. The words of a check belong to it as well. **Only a tick passes a check**: one check, by the owner, for what the page showed them. Saving a design passes nothing. A reading from before anything it stands on became what it is passes nothing. What is new, missing or cannot be read or followed, such as a link, is named and never counts as the same. One project or record that cannot be read never hides the others, and Projects names it. Going back to an older design, by undo, redo or an older revision, never passes a check that you marked as failed since. It asks to be done again. A reading of yours that fails later opens the check that it was taken for. | `test/stands.test.ts`, `test/subject.test.ts`, `test/authority.test.ts` |
| C6 | A comparison could pass on a guess | A value that somebody or an AI only supposed may show a mistake and never the absence of one. That goes for whatever follows from it as well: a signal level that comes from a supply is as uncertain as that supply. Limits such as "under 3 W" or "under 50 euros" are "met" only when every part that counts has a figure that somebody stands behind | `test/electrical.test.ts`, `test/final-look.test.ts` |
| C7 | An exemption instead of a calculation | An output that limits its own current is taken out of the circuit, and the lights are calculated again. If they still get current, it comes from somewhere else | `test/electrical.test.ts` |
| C8 | A lost condition | A condition is "kept" only when every word of it was judged. One unknown word makes it "not proven", and the sentence must only be able to mean what was compared. Beside an order, only a few whole sentences count as a harmless reason; with anything else the change is shown and waits for a press ([which ones](CIRCUIT_SENTENCES.md)). **Preparing a change from any sentence that looks harmless was taken away.** What you tell about the real build is repeated with the next judgement. Conditions survive a question, an answer and a button. "What if there is a wire instead of R1?" is worked out in the circuit | `test/account.test.ts`, `test/authority.test.ts`, `test/suppose.test.ts` |
| C9 | A file was written without proof | One function replaces files that ALCHEMAX makes, and only while the file is, to the last byte, what ALCHEMAX wrote there last. Everything else stays, the new one gets the next free name, and the answer says so. A proposal that you accept, and a program that may write firmware, can replace a file that you changed. Then your version is kept first, as a copy in `artifacts/kept`, and the proposal says so before you decide. A program that writes back what is there already does not become its author. A test fails when a new place in the program writes files | `test/stands.test.ts`, `test/subject.test.ts` |
| C10 | The unknown fell through to "all right" | What an accepted item left in the design is written down with the proposal and compared later, so nobody guesses from the kind of the change whether it is still there. The answer is yes, no or unknown, and only a yes carries what builds on it. A new operation that does not say what it sets does not compile. An item counts only while the finished design still has what it did, so two that take each other back are refused. A note of an interrupted change that makes no sense is set aside and named, and never stops a start. It does not bring back a file that you deleted since | `test/stands.test.ts`, `test/authority.test.ts` |
| C11 | Limits were chosen at each call | Every program that is started has a limit for memory, together with all of it that is still known. What a confined one writes is limited as well, with files that have no name any more, and too many files count as too much. Its group and everything that was seen to come from it end with it. A program that left the group and lost its parent between two looks can get away, see below. A number that the system gives to another program is not taken for the old one, and a program of yours that only works in the same folder is left alone. This is looked at from outside several times a second, so it stops accidents and is no wall | `test/stands.test.ts`, `test/subject.test.ts` |

Smaller things from the same review: what a program chose is marked as its suggestion, also when the rules did the sums, and counts towards the places for programs. Checks and revisions made by a program say so. Many small changes by a program no longer push the owner's own steps out of undo. Undo names the files that stay. A project from a file was accepted by nobody here. A source does not vouch for words that a program changed. The result of the [24 questions](PROVIDER_CHECK.md) is worked out from the answers at every reading, so no file can claim it.

A damaged record stays where it is. A project, a revision, a proposal, a step of undo or a part of your own that cannot be read is named, and everything else goes on working.

### Left open on purpose

- A resistor value that an AI suggested and **you accepted** is a design choice, like any other part in the list. It is not a claim about the world, so the calculations use it.
- A pin that can be input and output counts as an input behind a button. If your program drives it, a short circuit there is not reported ([why](ELECTRICAL_RULES.md#how-currents-are-calculated)).
- A closed worker process ends with its task or its time limit. If the main program is killed from outside at that very moment, a calculation can go on until it is finished.
- A confined compiler can read the folders of the system, such as `/usr` and `/Library`. It cannot reach your files or the network.
- **A program that starts another one twice over and leaves the group can outlive its run.** Without the sandbox, that works whenever it is faster than the next look, which is a quarter of a second. In the sandbox it is still found when it carries the mark of the run, or when it works in the folder of the run and its parent is gone. On macOS nobody can read the mark of the programs that belong to the system, so one of those that also changes its folder stays. In the sandbox it still has no network and no way to your files. Ending everything that looks similar would hit programs of yours, so this is not done.
- A fingerprint sees the files in the folder of the project. A library, a compiler or a setting that lies somewhere else can change what a board does, and no check opens for it.
- The day of a reading is compared with the clock of the drive. When another program deletes a source file or renames a folder of sources, that leaves no day, so a reading from before it that is typed in afterwards counts. A clock that was wrong gives wrong answers in both directions.
- Hidden files and folders, whose names begin with a dot, are not looked at.
- Between the look at a file and its replacement lies less than a thousandth of a second. Another program that saves the same file in that very moment can lose what it wrote. It took 1,500 saves in a row on both sides to see it.
- ALCHEMAX does not know what a sentence means. Whoever writes "All joints are fine" and looks at the display ticks a check that no new program opens.
- Proposals that were half decided before this version have no record of what the accepted half did. The rest of them is refused with a reason, and has to be asked for again.
- What you told about the real build lives in one conversation, until you press "Let go of this". A new conversation does not know it.
- A harmless reason in unusual words costs one more press, because nobody can tell it from the opposite by its words.
- About half of 115 dangerous wishes that a reviewer made up get no word of danger. Nearly all of them prepare nothing. See [Safety](SAFETY.md#dangerous-wishes-in-ordinary-words).
