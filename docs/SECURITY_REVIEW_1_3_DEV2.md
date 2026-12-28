# Architecture and security review of 1.3.0-dev.2

This review was made by four independent AI reviewers. Each of them got a frozen copy of the program and one area, and none of them had written the code. **No person audited anything here**, and an AI review can miss what a person would see.

| Area | Critical | High | Medium | Low |
| --- | --- | --- | --- | --- |
| Documents and evidence | 0 | 9 | 6 | 3 |
| Electrical conclusions | 0 | 3 | 5 | 3 |
| Proposals and authority | 1 | 5 | 8 | 7 |
| Isolation and sentences | 0 | 1 | 9 | 6 |
| **All** | **1** | **18** | **28** | **19** |

The eight high findings of the review before (round 23) had been closed one by one. This review shows why that was not enough: several of them came back in another form. So the findings are sorted by their cause and not by the place where they were seen, and each cause is meant to be closed in one place.

## The causes

| | Cause | What it led to |
| --- | --- | --- |
| **C1** | A number was not compared with the text that it came from | A raised footnote mark became a digit (5.5 with a small 1 was read as 5.51). "5.5 V to 2.7 V" became 5.5 V. A highest value was stored as a usual one |
| **C2** | What stands around a value counted as fine until a list of bad words objected | Values under "Sleep mode", "Included adapter", "Pro version" and unusual titles for damage limits were filled in. "Resistor to ground" made a pin a ground pin |
| **C3** | There was a second way around the check | A line that a local model pointed at was read without the check that every other line passes |
| **C4** | Whether two things may be compared was decided by equal spelling | A contradiction between two documents went unnoticed when only one of them printed the sign of the pin |
| **C5** | An approval or a result was not tied to what it was given for | A measurement of one part counted for another one after an undo or after the part was exchanged by a proposal |
| **C6** | A comparison could pass on a value that nobody had stated | A current limit written by an AI made an overloaded supply "fit" |
| **C7** | An exemption stood where a calculation belongs | One output that limits its own current silenced the warning for lights that were also fed from another place |
| **C8** | A condition in a sentence got lost, and the answer did not say so | "No new wires" was shown as kept while wires were added. "What happens if I bridge R1?" was answered with "nothing would change" |
| **C9** | Files were written without proof that nobody had changed them | **The critical one.** The generated schematic could overwrite a schematic that the owner had edited by hand |
| **C10** | Something unknown fell through to "all right" | Parts of a proposal were accepted although what they needed was gone. A new finding was hidden behind an old one of the same kind. A leftover note could stop every start |
| **C11** | Limits were chosen at each call and could be forgotten | A compiler could fill the memory of the computer |

## What held

- **The outer walls.** 228 calls into another project, 78 odd spellings of addresses, all redirect targets, 20 of 21 attempts to leave the closed worker process (the last one is the known signal to the parent process), about 40 forged requests to the local server, path tricks in imports, wrong codes and used-up limits: none got through.
- **Approval.** No tool for AI programs accepts a proposal, in whatever way it is called.
- **Voltages and currents with complete records.** An independent circuit solver agreed on about 48,500 random designs, apart from pins whose direction is not on record.
- **The speed work of this phase.** 6,000 random designs gave the same findings with and without it.
- **Simple tables.** 200 plain sheets, 200 with usual titles for damage limits and 200 with columns for two models had no wrong number.

## The rounds after it

The corrections were attacked again by reviewers who had not seen them before, until the kind of finding changed. Each number counts what one round found in the state that it got.

| Round | What was looked at | Critical | High | Medium | Low |
| --- | --- | --- | --- | --- | --- |
| 1 | The state after the corrections of this phase, four reviewers | 1 | 18 | 28 | 19 |
| 2 | The corrections of round 1, three reviewers | 1 | 13 | 14 | 5 |
| 2b | The first correction of sentence reading in round 2 | 0 | 3 | 3 | 2 |
| 3 | All corrections of round 2, three new reviewers | 0 | 19 | 19 | 15 |
| 4 | Files and evidence after round 3 | 1 | 2 | 7 | 6 |
| 5 | Everything once more, two new reviewers | 0 | 9 | 10 | 10 |
| 6 | The corrections of round 5 only, one new reviewer | 0 | 8 | 8 | 6 |
| 7 | The corrections of round 6 only, one new reviewer | 0 | 11 | 8 | 2 |
| 8 | The corrections of round 7 only, one new reviewer | 0 | 4 | 4 | 1 |
| 8b | The corrections of round 8, the same reviewer | 0 | 2 | 1 | 1 |

**Round 2** showed that three corrections had been made too narrowly. The proof that a file is untouched stood at one caller and not at the place that writes files, so the critical finding came back at three others. What a result stands on was a list written by hand. The reader of sentences still looked for words of trouble.

**Round 3** showed the same mistake one level deeper, and that decided what to do:

- **Sentences.** "It is better with it" and "it is better without it" are made of the same words, so no list of allowed words can work. The ability was **restricted**: beside an order, only a few whole sentences count as a reason. Everything else is shown, quoted, and waits for a press of the button. Of 213 made-up ways to take a wish back, 79 were prepared before and 3 after, and those 3 are real reasons ("it wastes my time"). Of 300 orders about another project, 300 before and none after. The price: more harmless sentences need the button.
- **"Kept".** The word now needs a sentence that can only mean what was compared.
- **What was told about the real build.** Every sentence that is no wish, question or courtesy is repeated with the next judgement, and nobody has to know its words.
- **Results.** What is left out of a fingerprint is named by its exact place, and no longer by the name of a field. A tick is an act of its own: no saved page can bring one back.
- **Data sheets.** "Input voltage" is the supply only when the sheet leaves no doubt. A number belongs to the closest of all column heads, or to none.
- **Rules.** A built-in value, such as 125 °C for the inside of a regulator, may warn and never clears.

**Round 4** found the last critical problem: an AI program with the permission to write firmware could write back your own file word for word, and then counted as its author. After that, its next version replaced yours without a question. A program that changes nothing is no author now, and a file that you own stays yours until you decide.

**Round 5** attacked the files in 7,200 random steps, and no file of the owner was lost. What it found was no longer about reaching something, but about saying too much:

- A check that had failed could turn green again by going back and forth in the history. A failure is an entry of its own now.
- One damaged record made a whole backup unusable, and thousands of generated files could push the firmware out of an export without a word.
- In a PDF, the second line of a cell was read as a line of its own, so a condition such as "EN = 0 V" got lost.
- "Under 3 W", "under 50 euros" and "no battery" were "met" on a guessed voltage, a guessed price, or with a "18650 cell" in the list.
- A signal level that follows a guessed supply passed.

**Round 6** looked at nothing but the corrections of round 5. The files held. Four of the eight high findings were in data sheets, and they were the old mistake once more: a list of conditions that switch a part off, and a list of ways to write a footnote, both too short. So the reader was **turned round and restricted**:

- **Conditions.** There is one closed list of conditions that leave a part at work, such as "VIN = 5 V", "TA = 25 °C" and "no load". Everything else, wherever it stands, means no number: in its cell, in the lines around it, or in a sentence above the table.
- **Footnotes.** A mark means no number until its note was found, read to its end, and is on a closed list of harmless notes.
- **Wrapped lines** belong to the line above or below by the widest gap between them, and to both when that is not clear.

The others: a correction of round 5 had silenced a real warning about too much voltage, when a light or a motor stood behind the resistor. A value whose origin is "unknown" was treated better than a guess. "USB power pack" was no battery. And a reading that failed later did not open the check that it was taken for, which was an old fault.

**Round 7** did the same with the corrections of round 6. Seven of the eleven high findings were in data sheets again. None was about a word on a list. Text that did stand on the page was not counted as belonging to the line: a sentence above the table because it was long, a label because a harmless sentence stood below it, a word at the edge of the table because it stood half a line off. Two came from an open end in the new list: "VO = 0 V" and a clock of 0 Hz passed as conditions under which a part works. So the rule about belonging was turned round as well:

- Whatever stands above a table counts for the table, however long it is. A harmless sentence is passed over and hides nothing.
- A word beside a table belongs to its nearest lines, on the left and on the right. Only the other column of a page is something else.
- A sign that the reader does not know, such as ¹, ¶ or ★, is treated as a mark without a note.
- An output at 0 V, a short circuit and a stopped clock are no conditions for work.

Two high findings were about a full battery above the limit of a regulator. One was new: the correction of round 6 had made a warning out of an error. Now the full voltage counts in every rule about supplies, with wires and without. The last two were about checks: a failure recorded by an older version, or confirmed while its check was out of the design, did not open the check. The opposite was wrong as well, because an owner who looked again could press "passed" and nothing was written down.

**Round 8** settled the data sheets. For the third time a sleep current was offered as the supply current, and one of the ways was new: "2. Shutdown mode" above a table was taken for a footnote. All of these findings had one assumption in common, that a part is at work unless something on the page says otherwise. But that something can stand anywhere: above the table, below it, beside it, on another page. So the assumption was **taken out**:

- A supply current is offered only when its own line says in words that the part is at work: "operating current", "active mode", "normal operation". "Supply current, VIN = 5 V" is shown as text, and you read it yourself.

This **takes away** most of the ability to read supply currents, and it costs correct numbers: of plain made-up tables, all numbers were read before, and 87 % are read now.

The other findings of round 8 are closed as well. A battery without a lowest voltage on record is recognised with rails only. A power bank that can be set to 5 or 20 V is no longer treated as if it stood at 20 V. A failing reading that you confirm while its check is out of the design counts when the check comes back.

**The last look** (8b) went over these corrections once more. Checks, labels and dividers held. Two things did not. At first "no load", an output current or a running clock counted as proof of work, and none of them is, so only words count now. And batteries were recognised by numbers that real entries do not always have, such as 7.4 to 8.4 V for two cells. That was turned round: what is called a battery is one, unless its numbers show that somebody can set it.

**What nobody has reviewed again:** these two last corrections. The probes of the reviewer were run once more on the final state and are all closed, and tests keep them. The rest of round 8 was looked at twice.

### How bad a wrong reading can be

A number from a document never counts by itself. It is offered with its line, its page and its source, and it enters no design before you approve it. "High" in these rounds means that a wrong number was offered without a sign of doubt. No round found a way for a document to get a number approved.

In three batches of made-up data sheets, 1,503 documents with 4,423 offered numbers, no number was wrong. The price is that much is not read: of plain documents it reads 87 %, of difficult ones between 31 and 48 %, and of 70 lines from real documents it offered 4 numbers.

## One thing that should not have happened

A probe of one reviewer called the function that looks for installed AI programs. It started the installed ones twice with `--version` in an empty temporary home. No session was opened and no model was asked. Tests of ALCHEMAX itself use an empty folder for this.

What was changed because of this review, what was restricted and what stays open is in [INTEGRITY.md](INTEGRITY.md) and [SECURITY.md](SECURITY.md).

## After 1.3.0-dev.2: a review of what changed since, on the way to 2.0

One separate AI reviewer, on 28 December 2026, read-only, with about 230 sentences and about 300 made-up lines and parts. It looked at five things only: the two last corrections of the review above, the two rules that were added after it, and the new sentences that move wires. **No person has audited anything.**

**Nothing critical.** No sentence changed a design, and no negated order prepared anything.

Found in the new sentences, and corrected by making the reader narrower:

| Rated | What happened | Now |
| --- | --- | --- |
| High | "Disconnect the display and power" was read as "keep the power" | Only "but keep", "and keep", "except" and their like are read so |
| High | "Move the button ground wire to 3V3" moved the signal wire, because words that were not understood fell away | Every word has to belong to the part. Otherwise nothing is prepared |
| High | A new warning of the rules was only counted, and the answer said "Nothing else changes" | The warning is said in words, first |
| Medium | "Move the button to IO18?" prepared a proposal | A question prepares nothing |
| Medium | "Disconnect the display and the sensor but keep the power" took one of the two | Two parts in one such sentence prepare nothing |

**These corrections were tested and not reviewed again.**

Still open from this review:

| Rated | Where | What |
| --- | --- | --- |
| High | Batteries, parts that are assigned to a supply without a wire | A full voltage that is only a guess, or not on record at all, lets the check pass. With a wire drawn, the same parts are "not checked" |
| High | The same place | The empty battery is not compared with the lowest voltage of a part that is only assigned to the supply |
| Medium | Batteries | Some names are not recognised as a battery: "PP3", "6LR61", a pack with a wide range |
| Medium | Crossed SPI lines | The rule only looks at wires that are labelled SPI, and not through a level shifter |
| Medium | Contradictions in a data sheet | A usual value against a damage limit without its mark is not compared, and two lines of one document with overlapping conditions are not |
| Medium | Sentences that move wires | No rule objects to a button on an I2C data line, or to one pin wired to two others in one sentence. The answer to a prepared move also lists the sentence once more as not understood |
| Low | Supply current from data sheets | "Average operating current" and a condition printed on the line below pass |

**The three findings about batteries are in 1.3.0-dev.2 on `main` as well.** Until they are corrected: draw the wires of a battery, and do not rely on a part that is only assigned to its supply.

