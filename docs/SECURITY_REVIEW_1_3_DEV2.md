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
| Medium | Batteries | A pack with a wide range between empty and full is not treated as a battery. "PP3", "6LR61" and pack numbers are recognised since |
| Medium | Crossed SPI lines | Not seen through a level shifter. A data wire with another label is looked at since, when its device has any wire labelled SPI |
| Medium | Contradictions in a data sheet | A usual value against a damage limit without its mark is not compared, and two lines of one document with overlapping conditions are not |
| Medium | Sentences that move wires | No rule objects to a button on an I2C data line, or to one pin wired to two others in one sentence. |
| Low | Supply current from data sheets | "Average operating current" and a condition printed on the line below pass |

Corrected afterwards, tested and **not reviewed again**: a part that is assigned to the supply of a battery without a wire. A full voltage that is a guess or not on record now leaves the check open, and the empty battery is compared with the lowest voltage of the part. These two were rated high, and they are in 1.3.0-dev.2 on `main` until this work is merged. Batteries that are not recognised by their name stay open.

## Review of the new workbenches

One separate AI reviewer, on 28 December 2026, read-only, with probes of its own against the code of mechanics, the bench, firmware from the wiring, fabrication and their sentences. **No person has audited anything.**

**Nothing critical and nothing high.** No new route gets around the session, the write limit or the project. No sentence changed a design. Another program could propose nothing in the new areas. A made-up session could not become a reading. Names with markup in them did not get into a drawing, a program or a table.

Seven findings were rated medium. By cause:

| Cause | What happened | What was done |
| --- | --- | --- |
| Each reader of sentences had its own idea of what an order is | "Should I make the enclosure 10 mm wider?", "If the display still fits, make it 10 mm shorter" and "I shouldn't make it wider" each prepared a proposal. Two sizes in one sentence were paired wrongly | **One place** now decides for all workbenches: a question, a sentence with a condition and a sentence that says not to prepare nothing. Two sizes or two directions are asked about |
| What a mechanical item rests on was written down too narrowly | An item worked out for an older state was applied, and put a part outside the housing or into another one | A part that would stick out, overlap, block a post or pass a limit is now a stop like a wrong voltage: **the same gate** shows it, and it has to be read before the change is accepted. That holds for edits by hand too. A body cannot be resized out of its housing |
| An item could say for itself how far it is to be trusted | A body proposed by an AI program could call itself documented | What an AI program proposes is its suggestion, whatever the item says. Proposals for mechanics, the bench and fabrication from another program or a model are refused where proposals are stored, and not only at the tool |
| The new areas were not on the list of what a foreign file loses | A design from somebody else kept "entered by you", closed test plans and links to readings | Imported designs and copies lose them, as parts and steps always did. The file of a made piece has to be a place inside the project, also in a stored design |
| A pattern that reads the same empty lines again and again | 100 kB of empty lines in a program held the whole server for 13 seconds | The patterns no longer run over line ends, a comparison reads at most 2 MB, and the page waits in the queue for slow work |
| Every list of sessions read every sample | 200 large sessions would have held the server for seconds | The list remembers each session by the size and time of its file. Sessions can be removed. Lines that do not fit are counted and named. Pasted output of the virtual device stays made up. A negative number is a number in the table |
| A price with a shop beside it was called a quote | Also when an AI program had made it up | Only a price that a person or a shop stands behind is called a quote |

Smaller points that were corrected: one proposal can no longer place a body and remove it again as if both stood, a closed plan takes no findings, a removed body takes its mount along, an enclosure cannot be started larger than it can be resized, long names of openings no longer collide, a moved body takes its posts along, and the owner's own words are stored as the owner's wish.

**All of these corrections were tested, each with a test that fails without it, and none was reviewed again.**

Still open:

| Rated | What |
| --- | --- |
| Medium | Several items of one proposal that each look fine can together put parts into each other. The stop appears when they are accepted together, and not earlier |
| Low | A note in the laboratory or in the fabrication plan cannot be traced: whether an accepted note still stands is answered with "unknown" |
| Low | A sentence with "when", "once" or "if" is refused by the workbenches also where the condition is harmless |
| Not looked at | The pages themselves in a browser, the readers of sentences for fabrication, laboratory and firmware one by one, backup and restore of recorded sessions, and a live MCP connection |

## Second look at the corrections

A third separate AI reviewer, on 29 December 2026, read-only. It looked again at every correction of the two sections above, and at three parts that nobody had reviewed: the model across the workbenches, the export of an invention, and the plan for a drafted invention. **No person has audited anything.**

**Nothing critical. One finding was rated high.** No probe changed a design without an accepted item, and no probe brought another program or a model into mechanics, the bench or fabrication through a way that exists.

What became of the earlier findings:

| Earlier finding | Verdict of the second look | What was done now |
| --- | --- | --- |
| A question, a condition or a refusal prepares something at a workbench | Closed only for the sentences that had been reported. About 35 others still prepared a proposal: "Maybe make…", "Assuming it fits, make…", "It would be a mistake to make…", an order with a second line that takes it back | The cause is corrected, not the list. A workbench now prepares something only from **one plain order**: a verb from a short list at the start, and only words that the workbenches know or that name something in the design. Everything else prepares nothing. [The rule](../src/core/order.ts) |
| Ordinary orders were refused after the first correction | New: "Please make the enclosure 10 mm wider when you can" and "…, no rush" | These are orders again. A few polite words before and after are known |
| Two sizes or directions paired wrongly | Closed | |
| A mechanical item brings an error in unread | Closed, with one low variant | A second body of the same name that goes outside counts as new |
| An item says for itself how far to trust it | Closed on every way that exists, with gaps that no way reaches | Another program can write nothing into mechanics, bench and fabrication of a design, and a proposal for them is taken from the owner alone |
| An imported design keeps "entered by you" | Partly, and one thing was made worse: an estimate arrived as "documented", and a price as "quoted" | Nothing in these three areas arrives with more trust than an estimate, unless it names a document. A price never does |
| A slow pattern in the comparison of programs | Partly: other inputs took up to 24 seconds | Line numbers come from one pass, findings of one file are counted after 40, and the routes of the Readiness page run in the queue for slow work |
| The limit of 2 MB | Worked, and hid that sources were out of date | The pin file is read first, a file that is too large leaves only itself out, and what was not compared counts as out of date |
| Telemetry without bounds, and pasted made-up output | Closed, with low leftovers | A session that can no longer be read can be removed. The mark of the made-up device is found also when spaces or capitals changed |
| A battery on a supply with a guessed full voltage | **Partly, rated high:** closed only for a battery with a record in the library | A battery is known by its own name and by the name of its supply, also without a record. Several of them, of which nothing says how they are joined, leave the check open. A sensor called HC-SR04 and a solar cell are no batteries |
| The sentences that move wires | Closed | A wire to a supply or ground pin gets a remark, also when no rule objects |

New in the three parts that had not been reviewed:

| Rated | What | What was done now |
| --- | --- | --- |
| Medium | "Physical validation recorded" was called done with a reading of an older state of the design, and with a measurement check that had failed | A reading counts only for the design as it is now. Whether it does is decided as for every stored result, by what it was taken on. A failed check is a conflict |
| Medium | "A solid was computed" for a computation that had failed | A failed try computed nothing |
| Medium | The export read only files with known endings for keys, and did not clean the texts it writes itself | Every file that is text is read, and the texts are cleaned of keys and of more kinds of folders of a computer |
| Low | A solid of unknown state stood among the present ones in the export | It has a folder of its own |
| Low | The reader of packages took a file name with a drive letter | Refused |

Still open after this:

- "Is there a test plan for…?" and thoughts about a test plan are answered now. Other thoughts that an **older** reader takes as an order were not looked for: the plain-order rule holds for the new workbenches only.
- A battery pack with a wide range between empty and full, and brands that are not on the short list, are not recognised by name.
- A session file that is damaged does not show in the list. It can be removed by its name only.
- A valid `from` of a made piece can name a file that a copied or imported project does not have.
- Crossed SPI lines through a level shifter.
- The plain-order rule refuses orders with a word that it does not know. That is intended, and it will refuse too much before it refuses too little.

**These corrections were tested, and have again not been reviewed by anybody else.**

## Third look

A third separate AI reviewer looked at the corrections of the second look (commit `dc4684a`), read-only, on 29 December 2026. **Critical: none. High: one.** No probe changed a design without an accepted item, and nobody but the owner got into mechanics, the bench or fabrication. No person has audited anything.

| Earlier finding | What the third look said |
| --- | --- |
| A battery with a guessed full voltage passes | **Partly, still high.** Recognised by a name that says battery. Not under an everyday name such as "VBAT", "Batt", "LIR2032" or "1S" |
| Questions, conditions and refusals prepare something at a workbench | Partly. The reported sentences were closed. Names in a design could bring "not" and "if" back in, and copied or struck-out lines passed |
| Ordinary orders are refused | Closed for the two that were reported. Others are still refused |
| An imported file keeps how far something is trusted | Partly. Sizes and prices were lowered. Where a value of the bench comes from was not, and "https://x" counted as a document |
| Comparing programs with the wiring is slow, and the limit hides stale sources | Partly. Line numbers were fixed. Taking out comments was still slow, and a file of 200 kB or more was passed over without a word |
| A failed solid is called computed | Closed in one of two places |
| The export lets keys and paths through | Partly. A key with a zero byte, or in UTF-16, went in |
| Everything else of the second look | Closed, or not looked at again: telemetry, sentences that move wires |

What was done after it:

| Rated | Finding | Now |
| --- | --- | --- |
| High | A battery under an everyday name passes | **The name no longer decides alone.** A supply from outside whose highest voltage nobody has established leaves the check open for a part with less than a fifth of room above the nominal voltage, unless it is a USB port, a power bank, or a wall, bench or mains supply, or its part has a documented highest output. The name of a supply is read also when a part stands behind it. "USB-C holder", "Button holder", "Fuel cell" and their like are no batteries |
| Medium | Names in a design switch off the refusal | A name gives its nouns and numbers and never its small words, and the order itself is looked at once more for a refusal or a condition |
| Medium | "Make it 20?" is carried out, and "make that N" reaches back over other talk | A question mark is no correction, and it corrects only the answer right before it |
| Medium | Copied lines, comparisons, ranges and two materials pass as an order | A line that begins with a mark is no order. "Than", "less", "another", a minus sign, a range, a fraction and a second material prepare nothing |
| Medium | Taking out comments is slow | One pass over the text |
| Medium | A large source file is passed over | It is named, and counts as not compared, which counts as out of date |
| Medium | A failed solid is called computed in the list of what is not verified | The same words as in the stages. An outcome that does not say that it came out is not called computed |
| Medium | A key with a zero byte goes into the export | A small file with zero bytes is read as UTF-8 and as UTF-16 before it goes in |
| Medium, low | An imported value of the bench keeps "from a data sheet", and any address counts as a document | It becomes an estimate unless it names a document. A document is an http or https address with a host that has a dot, and never this computer. A source that could be none is dropped, also for a size that a proposal brings |
| Low | Windows paths with doubled backslashes, `file:` addresses and lower-case folders in exported text | Recognised |
| Info | The program itself could write into the three workbenches | Only when it says that it changes the form of an old design |

Still open:

- **Low. "Make the enclosure smaller?" prepares a proposal** through a reader from before this work. The rule of the plain order holds for the new workbenches only.
- **Low. Ordinary orders that are refused or go to the wrong reader:** "Just make the enclosure 10 mm wider", "exactly 10 mm", "so the cable fits", a smiley, "pls", a curly apostrophe, a dash before "thanks", "Widen the enclosure by 10 mm", "Reduce the height by 5 mm", "Use screws for the lid". The list of known words is short on purpose.
- Low. A solid that was changed on disk after it was computed is still filed with the present ones in the export, with a note.
- Low. A battery is still judged by its name where a name says so. What changed is that a supply without such a name is no longer cleared by it.
- A supply that an owner entered without saying what it is now shows "highest voltage is not on record" for parts with little room above. That is more questions than before, on purpose.
- Not looked at by the third reviewer: telemetry and its files, the sentences that move wires, crossed SPI lines, the pages in a browser, and a live connection of another program.

**These last corrections were tested and not reviewed again. So this review is not complete, and no round so far has ended without a finding.**

## Fourth look

A fourth separate AI reviewer looked at the corrections of the third look and at the suggestions from a local model, on 29 December 2026, read-only. **Critical: none. High: three, all in the rule about how high a supply can get.** No sentence changed a design, and no suggestion was carried out without a press. No person has audited anything.

What it said about the third look:

| Finding of the third look | Verdict of the fourth |
| --- | --- |
| A battery under an everyday name passes (high) | Partly, and one thing made worse: see the three high findings below |
| Names in a design switch off the refusal | Partly: any word that is not on the list of turning words still came through |
| "Make it 20?", "make that N" reaching back | Closed |
| Copied lines, comparisons, ranges, two materials | Partly: "10 x 20 mm wider" |
| Taking out comments is slow | Closed for speed, made worse for correctness |
| A large source file is passed over | Closed |
| A failed solid called computed | Closed |
| A key with a zero byte goes into the export | Partly: above 200 kB it still went in |
| An imported bench value keeps its origin, any address is a document | Partly |
| The program could write into the three workbenches | Closed |

New, and what was done:

| Rated | What happened | Now |
| --- | --- | --- |
| **High**, made by the third correction | A battery passed when "USB" or "power bank" stood anywhere in the names: "USB LiPo battery", "LiPo with USB-C charging" | A word for a battery wins over every other word |
| **High** | A supply called "VBAT" with a connector or a jack as its part passed, because a part that is no battery counted as holding its voltage | Only the name of regulated equipment lets a supply pass. What the part is not says nothing |
| **High**, older | A documented highest output above the limit of a part passed for a source that is no battery | It is always compared: an error for a battery, an open question for a source that can be set |
| Medium, made by the third correction | `//` with `/*` in it, or a string with these signs, hid the rest of a program from the comparison | Comments are found as a compiler finds them, in one pass |
| Medium | "Remove the removable lid" and "Give up on the removable lid" prepared a screwed lid, and "Delete the bill of materials" prepared steps | "Remove" and "delete" are orders only for ventilation slots. A small word behind the verb ("give up", "move on") is no order. Every part of a message with several wishes has to be a plain order by itself |
| Medium | A body of an imported design could supply the words that made a sentence pass | A name gives its reference, its pieces with a digit, and a word only when the library record of its part has the same word. Never a verb |
| Medium | A key behind a zero byte in a file over 200 kB went into the export | Every file is read to its end in three encodings, whatever its size |
| Low | The embedding model that was checked was not the one that was asked | The exact name is asked, and only when Ollama says that it runs on this computer |
| Low | An address of numbers or of the local network counted as a document. An imported value kept "simulated" | Refused. Simulated and calculated become estimated on import |
| Low | A supply called "VBUS", "Type-C", "Phone charger", "Lab supply" or "PoE splitter" asked for its highest voltage | These names say regulated equipment. "5 V", "VCC" and "Barrel jack" still ask, on purpose |

Still open after this look:

- An invented address with a dot in it, such as `https://made.up/sheet.pdf`, counts as a document. Nothing here can look whether it exists
- A supply called "5 V", "VCC" or "5 V from the Pi" asks for its highest voltage when a part has little room. That is more questions than before, and it is meant
- A source that can be set higher than a part stands is an open question, and no error
- Some ordinary orders are refused, and a question mark still prepares through one older reader, as listed under the third look
- A pressed suggestion is read with three guards relaxed that only concern what is shown. It still only prepares a proposal

**These corrections were tested and not reviewed again.** Four looks found something each time, the last three in the same rule. So this review is not complete, and the rule about supplies in particular should be read by a person.

## Fifth look

A fifth separate AI reviewer looked at one thing above all: whether the rule about how high a supply can get was closed after four tries. **It was not. Nothing critical, four high findings, all in this rule.** No sentence changed a design, and nothing was trusted more than before.

| Rated | What was found |
| --- | --- |
| High | A battery under a spelling that the list did not know passed when a regulated word stood beside it: "USB VBAT", "Bench BAT+", "USB Li Ion", "USB 1S", "USB UPS", and a part called "BT1" behind a supply called "USB" |
| High | The regulated words were looked for inside a name, so "Unregulated wall adapter", "Wall transformer", "USB solar panel", "Wall sensor rail" and "not USB" passed |
| High | A supply of kind "regulator" with a part behind it skipped the question whenever that part had no highest output on record, also when the part was a battery |
| High | A part that was only wired to a battery, and not assigned to its supply, was never asked. The rule lived in one of the two places |
| Medium | Two sources of one kind, or a highest output that was only a guess, switched the comparison off and nothing took its place. A usual voltage of a regulator counted as its highest on a supply called a battery |
| Medium | Pins could still be hidden from the comparison of a program with the wiring: C++ raw strings, a digit separator, a line break of two signs, and in Python a # inside a string |
| Medium | Sentences read as something else: "Delete vents from the removable lid", "Read the assembly guide", "Make a test with the enclosure 10 mm wider", "5 mm wider per side", "Print the lid in cardboard", "Make a plan". A supply with the record name "bob-thinks" made "Bob thinks" known words |

**Why lists of words could not close it.** Every version decided "may pass" by finding a word in a name: first words for batteries, then words for regulated supplies, then one list winning over the other. A name can say anything, in any spelling, and a word inside it says nothing about the words beside it. Each list closed what the reviewer before had typed, and the next reviewer typed something else.

**What the rule is now.** A part with less than a fifth of room above the nominal voltage of its supply is asked how high the supply can get, unless a record settles it: one source part with a highest output voltage that is documented or entered by the owner; or a regulator of one fixed documented voltage that makes the supply; or a documented voltage on the output pin of the source part. Only where there is no such part, the whole name of the supply may settle it, and only when all of it is one entry of a short list ("USB", "Wall adapter", "Bench supply" and their like, with or without a voltage). A word for a battery still leaves the check open, but that list can now only make the rule stricter. One function decides this for a part that is assigned to a supply and for a part that is wired to one. [The rule in full](ELECTRICAL_RULES.md)

Also corrected: the reading of comments and strings in C, C++ and Python, and the seven sentences above.

**Still open after this look:**

- The fifth of room is a margin for a lithium cell. Four fresh NiMH cells or a solar panel go higher, and a supply with a fifth of room or more is not asked. The question says so, and the rule cannot know better without a record
- An exact fifth passes
- More supplies are asked than before: "5 V", "VCC", "12 V input", "USB-C holder", "Lab bench". That is the price of the rule, and naming the supply or choosing its source part answers it
- Invented web addresses still count as a document, and the reader of sentences is still a list of known words
- `redact` fails on one unbroken run of several megabytes, and then the export fails as a whole

**This correction was tested and not reviewed again.** Five looks found this rule open five times, so nobody should take it as closed because a sixth has not happened. No person has audited anything.

## Sixth look, and where it was left

One more separate AI reviewer looked at this one rule in commit `84979dd`. **Nothing critical, three high findings, and the rule is not closed.** What the fifth look found is closed: no supply passes any more because of a word in its name, apart from the short list of whole names. The new findings are in the code around it:

| Rated | What still passes without a question | Since |
| --- | --- | --- |
| High | **A battery behind a switch or a resistor.** The rule looks at sources on the same wire as the part, and not through parts that conduct. Four fresh NiMH cells behind a switch at a sensor for 5 V: nothing is said | Older than this work |
| High | **A part whose supply pin is labelled with its voltage,** or whose record gives only a usual voltage. Both leave the rule early, also where a source with a documented higher voltage stands behind. An ESP32 board on a source that can give 20 V: nothing is said | Older than this work |
| High, at the border to medium | **A voltage printed on a board pin that only passes a battery through.** No part of the library has such a pin today | New with the fifth correction |
| Medium | A record of a single cell behind a supply with a higher voltage, a regulator in family only, a supply called "USB" that is fed by one called battery, and names on the list that are not fixed by nature ("Bench supply") | Mixed |

**These are not corrected.** Six looks found this area open six times, each correction was made in a hurry of minutes, and the last three each opened something else. Another correction in the same night would be the seventh of that kind. What was done instead: the rule now says on screen, under "what it cannot see", exactly these three things.

What this means for you: **do not take a passed supply check as proof that a part stands its supply when a battery is anywhere in the design.** Look up the full voltage of the battery (a lithium cell: 4.2 V, four fresh NiMH cells: about 5.8 V) and compare it yourself with the highest rating of everything it can reach. With a USB or bench supply of a fixed voltage the rule is as good as it was.

The right correction is one piece of work with its own review, not a seventh patch: one function that says how high any point of the circuit can get, walking from every source through everything that conducts, used by every rule that compares a voltage. It is the first item of the [roadmap](ROADMAP.md).

**The security review of this version is therefore not complete, and no person has audited anything.**

## The three open findings, corrected at their cause

The sixth look left three high findings open, and said what the right correction would be: one answer to "how high can this point get", used by everything that compares a voltage. That is built now. [How it works](SUPPLY_PATHS.md)

| Finding of the sixth look | Now | How |
| --- | --- | --- |
| High: a battery behind a switch or a resistor | Closed in the tests | Every supply pin is followed back through everything that conducts. A switch is closed, and a resistor hands the full voltage on |
| High: a labelled supply pin, or a rating with only a usual voltage, left the rule early | Closed in the tests | A label on the pin that takes the supply says what the part expects, and ends nothing. A usual voltage counts with 5 % on top |
| High: a voltage printed on a board pin that only passes a battery through | Closed in the tests | A board pin with about the voltage of what feeds the board takes the standing of that. A battery pin of a board is a battery |
| Medium: a record of a single cell behind a supply with a higher voltage | Closed | Said as a contradiction |
| Medium: a supply called "USB" that is fed by one called battery, with no part | Restricted | A supply that is said to come from a regulator and names no part is nominal only, whatever it is called |
| Medium: a regulator in family only | **Open** | A charger or a power-path board that is recorded as a regulator with one usual voltage is believed |
| Medium: names on the list that are not fixed by nature ("Bench supply") | **Open**, by decision | Listed in the guide |

How it was done: the older rules were not rewritten. A last pass in `runChecks` asks the new function for every supply pin and speaks wherever no older rule already spoke of that part with the same weight. So no early exit of an older rule can let a part pass any more, and nothing is said twice.

What changed for existing designs:

- **The Cyberdeck starter shows five new open questions.** Its supply is called "5.1 V main" and names no part, so nothing says what it is. The Raspberry Pi 5 and what hangs on its 5 V pins have little room above 5.1 V. Naming the power supply as the part that makes this supply answers them. The starter was not edited.
- No other starter, example or demonstration invention changed.
- A test of an older review set a supply to 12 V by an edit, with parts for 5 V on it. That is refused now as an error, which is right, and the test uses a smaller change.

**This was tested with the inputs of the sixth reviewer and with 31 new cases. It was not reviewed again by anybody else, and no person has audited anything.** Six looks found this area open six times.

## Review of the tools for other programs

A separate AI reviewer looked at the 25 new tools (commit `e9b454e`) on 29 December 2026, read-only, with a hostile client. **Nothing critical, one high finding.** No tool changed a design, and the 59 older tools are unchanged. No person has audited anything.

| Rated | What was found | What was done |
| --- | --- | --- |
| High | **An accepted item of a program could end as "entered by you", and its supplier as "Quoted by".** Three operations kept the trust of the entry they changed: a supplier and a quantity on a piece of hardware, a mount with new numbers, a clearance of a connector | Trust is no longer decided by each operation. One function compares an area before and after any operation of a program and marks every entry that is new or different as an AI suggestion, in every mark it has. A test goes through every operation of the three workbenches, and fails when a new one has no example |
| Medium | A program could name a document, call a value "from a data sheet", call an expected value a specification, and leave a note that read like the owner's | The same function drops a document that a program names, stores its values as calculated or estimated and its expected values as calculated, simulated or other, and begins its notes with "Note by an AI program" |
| Medium | "One project" and "an old proposal is refused" held only inside a task | Every proposing tool takes the design version that was read and refuses an older one, and requires it outside a task. The guide and the manifest say that only a task keeps a program to one project |
| Medium | The solids could be computed without end outside a task | Six times in ten minutes for one project |
| Low to medium | A folder of this computer in the log of a build, and the device name of a port, could reach a program outside a task | Every answer of the new tools has such folders taken out, and a port is called "a serial port" |
| Low | Three sentences of the manifest were not true | Rewritten |
| Low | A program's firmware proposal named the rules as its author | Its reason begins with the program that asked |

Still open:

- A connection without a task reaches every project by its id, with the new tools as with the old ones. That is how such connections were made, and it is said in the guide.
- An entry of the owner that a program changed counts as a suggestion as a whole, also in fields the program did not touch. That is too careful and not wrong.
- The author field of a firmware proposal still says "ALCHEMAX rules"; the program is named in the reason.
- What the pages show for an entry that a program changed was not looked at in a browser.

**These corrections were tested and not reviewed again.**

## Review of the model that reads requests

One separate AI reviewer, with a stand-in for the model that answered whatever it chose. **Nothing critical or high: no design changed.** Eight findings, seven of them medium: each a proposal that was prepared although the owner had not asked for it.

| Rated | Found | Now |
| --- | --- | --- |
| Medium | A question, a refusal or a report became a prepared change, because the model's word "order" was believed: "I refuse to remove the display", "My friend says remove the display", a line quoted from a data sheet | **Restricted by construction.** What a model reads is never prepared. A change is offered as a button with the sentence that the fixed readers know, and exists only after the owner pressed that sentence, which is then read like a typed one |
| Medium | The model was asked before the older readers and replaced their reading | It is asked only when the fixed readers take the message neither whole nor in part |
| Medium | Operations that nobody asked for passed when they needed only a part of the design: up to five proposals from one answer of the model | The same restriction: at most six buttons, and no proposal |
| Medium | A number was accepted when its digits stood anywhere: the 18 of IO18 as 18 mm | A number counts only by itself or with a length, and never inside a reference, a pin or another quantity |
| Medium | "I like the display too" and "not the display too" repeated the wish before for the display | The words before "too" have to be the part and nothing else |
| Medium | A part of the message could fall away unsaid | The answer lists what no operation speaks of, as "Not read" |
| Medium | What the rules computed was stored as entered by the owner when a model had read the wish | The model path prepares nothing any more. A pressed sentence is filed as a typed one is |
| Low | A slow model held a message for up to three minutes | 25 seconds |

Also: "make that 5" after "Move SW1 to IO 18" no longer makes another pin of it.

Still open: "Not read" goes by pieces between commas and "and", and by a short list of words for each operation, so it can name a piece that was read, and miss one inside a piece. A question or a thought gets no button, also where a button would have been harmless. The older use of the local model, which sorts a sentence that the rules are unsure about, was not part of this review and is unchanged.

**These corrections were tested with the reviewer's inputs and not reviewed again.** No person has audited anything.

## The supply-path model, reviewed and completed

A separate AI reviewer looked at the new function that answers "how high can the voltage at this pin get" (commit `336828f`), with the real library and with made-up parts. **Nothing critical, two high findings, six medium.** The three findings of the sixth look were closed only in part. No person has audited anything.

| Rated | What was found | What was done |
| --- | --- | --- |
| High | **A part that is fed through a pin recorded as an output was never judged.** Four NiMH cells with a documented 5.8 V on the 5V pin of a Raspberry Pi, or a cell on the 3V3 pin of an ESP32 board: nothing was said | Every pin that gives a supply is judged like one that takes it, as soon as another source stands on its wire, against its label and what the board stands |
| High | **The way back ended without a word** at a switch without a record whose contacts the owner had entered, at a transistor or relay whose contacts are recorded as signals, and at a battery whose terminals are recorded as plain contacts | Such a switch hands the voltage on. A battery is a source at any contact. Where a way ends at anything but a source, ground, a capacitor or a load, and no source was found, the answer is "unknown" and names the place |
| Medium | A wrong error on a regulated pin of a board that is fed by a documented battery | A pin at about the voltage of its feed is a question where what may be handed on is too much, and never an error |
| Medium | The walk stopped silently after 60 wires, and took minutes on a tangle of boards | Every wire is looked at once and every output is worked out once. 40 boards on one wire take a millisecond |
| Medium | A battery pin of a board on USB, and a board whose feed has no voltage, were taken as regulated | Only a feed with a voltage on record counts, and never for a pin called BAT, VBAT or LIPO |
| Medium | A file from elsewhere could bring "regulated" and a documented highest voltage | Only a document or the owner makes these firm. A reported highest voltage can show that a part gets too much, and never that it is safe |
| Medium | "USB" with 3.7 V passed | A name of USB equipment is accepted only with about 5 V |
| Low | The official supply of a Raspberry Pi as the maker of a supply did not answer the question. A connector on a wire asked every part on it. A part's own question could hide behind another part's finding | All three corrected |

Still open after this:

- A second source that hides behind a part of unknown behaviour is not seen when another source was already found for the same pin.
- A signal pin that is recorded as an input ends a way back for good, also when something is fed through it.
- A regulator in its family only, such as a charger that is recorded as a fixed regulator, is believed.
- "Bench supply" and "Wall adapter" are accepted at any single voltage, although some of them can be set or are unregulated.
- Regulator input ranges and logic levels still do their own sums and do not use this function.
- **The owner's Cyberdeck now shows five open questions** (the Pi, the cooler, the display, the fan and the ESP32), because its supply "5.1 V main" names no part that makes it. Naming the power supply PS1 as that part answers all five. Nothing was changed in the Cyberdeck.

**These corrections were tested with the inputs of the reviewer and were not reviewed again.** Seven looks found this area open seven times, so nobody should take it as closed because an eighth has not happened.

## The last look of the final ascent

One more separate AI reviewer looked at the three corrections of this step in commits `742a82c`, `7d1804f` and `3692c29`. **Nothing critical. Four high findings, all in the supply-path model. The tools for other programs: nothing above low. The model that reads requests: one medium.** No person has audited anything.

| Rated | Found | Now |
| --- | --- | --- |
| High | A pin that gives 3.3 V out was judged against what its board takes in, so a lithium cell on a 3.3 V output pin passed | Corrected: such a pin stands its label and 5 % |
| High | A battery without a voltage on record passed when something else with a voltage reached the same pin, such as a pull-up from a signal pin | Corrected: every source is judged by its own record |
| High | A way still ended without a word behind a part of unknown behaviour when a diode or a resistor lay in between, or when another source was found | Corrected: the unknown end is named beside whatever else was found |
| High | Two pins of one board with the same name were not one node, so a part on the second passed | Corrected |
| Medium | A battery holder without pins, assigned to a supply | Corrected |
| Medium | The answer depended on the order of wires in 17 of 6,000 random tangles | **Partly.** 4 of 6,000 now, and in 3 of them an error is there in one order and not in the other. Only answers that no circle cut short are kept, and the work is bounded |
| Medium | A button that a model's reading offered was read with less care when another message came in between | Corrected: it is recognised from the stored answers of the conversation, also after a restart (by the code; a restart was not run) |
| Low | Remarks, conditions and findings that a program writes into an entry were not marked as its words | Corrected |
| Low | Folders of this computer in the log of a build that a program reads | Corrected for the new tools |

Open after this:

- A part wired to the wrong pin of a board that was only assigned to its supply can pass: the supply pin of such a board does not bring the supply onto its wire. An attempt to add this made a made-up example ask a wrong question, and was taken out again.
- The order of wires can still change the answer in rare tangles of boards that feed each other.
- A regulator in family only is believed. Regulator input ranges and logic levels do their own sums.
- A false question for a plug on a regulated bus, and for a jack before a regulator with room, was not looked at.
- One button of a model's reading can say two orders, and an older fixed reader prepares a check from "The data sheet says: remove the display before soldering".

**These corrections were tested with the inputs of the reviewer and were not reviewed again.** Eight looks found the supply area open eight times. It is far tighter than it was, every way through that was found is closed or named above, and nobody should take it as closed.

Added right after: the walk now goes through wires and parts in one fixed order, whatever order they were entered in. The reviewer's own test with 6,000 random tangles, each in two orders, shows no difference any more (it showed 17, then 4 with 3 errors that appeared in one order only). The same design now always gets the same answer. That does not make the answer for a tangle with circles more right, only the same every time.

## The closing look

One more separate AI reviewer looked at the supply model in commits `dd7d16f` and `8be8b9c`, for about twelve minutes. **Nothing critical. Two high findings, one false error on ordinary designs, one medium.** Of the six corrections of the look before, three were closed, three partly.

| Rated | What it found | What was done |
| --- | --- | --- |
| High | A part without a record that feeds a wire ("Solar panel", "boost module", "charger module") was dropped as a source as soon as it was assigned to a supply. The part behind it passed | It is named now, with the voltage of its supply as what it is called by. It counts as a load only when the judged part hangs on the same supply and something else feeds the wire |
| High | Supply pins with one name were joined only in the spelling "5V.1" and "5V.2". On a real board of the library with "5V", "5V (2)" and "5V (header)" a 3.6 V part on one of them passed | Every spelling of the library is one node |
| Low, but shown as an error | **A false error on ordinary designs:** a 3.3 V part on the 3.3 V pin of a board, with a pull-up resistor to a signal pin, was told that it can get the 5 V that feeds the board | A signal pin is no supply. A way ends there and brings no voltage back |
| Medium | A part that taps a supply input pin of a board (VSYS of a Pico while VBUS is fed) passes | **Open.** No record says how the two pins are joined inside the board |

After these corrections the reviewer's own wirings show: all of the two high findings and the false error behave as they should, the earlier probes are unchanged (two passes, both named as open: the wrong pin of a board that is only assigned to a supply, and a plug beside a board's supply), 6,000 random tangles give the same answer in both orders, and no example or starter gets a supply finding. The Cyberdeck keeps its five questions.

**Still open:** the tap on a supply input pin, a part that is a regulator only by its family, the voltage that a regulator takes in and the levels of signals (judged by other rules with their own sums), and a board that was only assigned to a supply and does not bring it onto its pins.

**These last corrections were tested and not reviewed again. Every look at this rule so far has found something, this one included. So the review of the supply rule is not complete, and nobody should read the absence of a further look as a clean result. No person has audited anything.**

