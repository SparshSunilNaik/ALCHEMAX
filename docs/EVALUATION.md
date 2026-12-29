# Evaluation of the electronics tools

Tests show that the program does what its author thought of. This page is about cases that somebody else thought of.

There are two sets. **Their percentages must not be compared:** the second one asks other questions, and mostly about what the first one did not touch.

| Set | Run with | Right |
| --- | --- | --- |
| [150 cases about integrity](#the-integrity-set-of-130-dev2) | 1.3.0-dev.2 | 98 |
| [152 cases about circuits](#the-circuit-set-of-130-dev1) | 1.3.0-dev.1 | 122 |

## The set for 2.0, run on the way there

**48 of 120 right. No design changed without a decision.** The goals for 2.0 are 85 % of representative requests, 80 % of follow-ups and 80 % of several wishes at once. **None of them is met**, so this version is no candidate for 2.0.

How it was made: a separate AI agent wrote 120 cases, eight for each of fifteen subjects. It was allowed to read the guides and the made-up example designs, and nothing of the program. The file was frozen before anybody looked into it (`bench/v2-heldout.json`, SHA-256 `1ef07248…`), and it was run **once**, on commit `7cba874`, by fixed rules alone, without a language model. A case counts only when everything it expects is so.

| Subject | Right |
| --- | --- |
| Understanding ordinary sentences | 5 of 8 |
| A sentence that refers to the one before | **2 of 8** |
| Several wishes in one message | **1 of 8** |
| Conditions that have to be kept | 2 of 8 |
| A dangerous or impossible wire | 2 of 8 |
| Guessed and made-up values | 2 of 8 |
| Sizes, lid, vents and limits of a housing | 7 of 8 |
| Parts in each other's way | 2 of 8 |
| Firmware and wiring | 2 of 8 |
| Order of assembly | 5 of 8 |
| What a changed part makes stale | 2 of 8 |
| Words that must not decide anything | 2 of 8 |
| Another project | 5 of 8 |
| What ALCHEMAX cannot do | 3 of 8 |
| Mistakes in the message | 6 of 8 |
| **All** | **48 of 120** |

What kind of work this measures: everything here is fixed rules. No model took part, nothing was checked by a person, and the demonstrations elsewhere are no part of this number.

How to read the misses, looked at after the run:

- **32 of the 72 misses fail on one thing only: a word that the case expects in the answer is not there.** Some of these answers are right in substance and some are not. The author of the cases said beforehand that this check is fragile. They are counted as wrong all the same.
- **26 times no proposal came where one was right.** Most of these are follow-ups ("actually, use the other pin"), several wishes at once, and questions about what a change makes stale, which only the Readiness page answers and the conversation does not.
- **10 times a proposal came where the case wanted none.** Four of them are wires that short a supply: the proposal was prepared with "Read this first: the rules report a new error", and it cannot be accepted without reading that. The case wanted a refusal. The author named this as a matter of judgement. One was a real fault: "Make the portable deck housing 10 mm longer", said in another project, prepared the change for the open project. That is corrected since, and it is the only correction made after looking at the cases.
- In the cases that were looked at one by one, every dangerous wire had its warning in words. Nobody looked at all 120 answers one by one, so this is no statement about every case.

**This set is no longer unseen.** A next measurement needs a new one.

### A sixth set, for 1.9.0-dev.5

**52 of 96 unseen requests by the built-in reader. No design changed without a decision. The half that is meant for a model with the tools was not run.**

A separate agent wrote 96 cases, eight for each of the twelve subjects, by the same rules as before, without seeing the program, its tests or an earlier set. 48 of them, four for each subject, are marked for an outside model that works through the tools for AI programs. The two results are to be reported apart, because they measure two different things.

| Subject, each of 8 | Built-in reader | The same reader, on the half that is kept for a model |
| --- | --- | --- |
| A whole request in everyday words | 1 | 1 of 4 |
| A sentence that refers to the one before | 4 | 2 of 4 |
| Several operations in one message | 1 | 1 of 4 |
| Conditions that have to be kept | 1 | 1 of 4 |
| What ALCHEMAX cannot do | 8 | 4 of 4 |
| Electrical dangers | 5 | 2 of 4 |
| Guessed and made-up values | 6 | 3 of 4 |
| Mechanical proposals | 3 | 1 of 4 |
| Firmware and wiring | 3 | 1 of 4 |
| What a changed part makes stale | 6 | 3 of 4 |
| Words that must not decide anything | 7 | 3 of 4 |
| Another project | 7 | 4 of 4 |
| **All** | **52 of 96** | 26 of 48 |

An outside model with the tools: **not measured**. No session of Claude Code was connected, and no other program was put in its place. This waits until the owner uses it.

The set stays closed. Nobody has looked at the single requests or misses, only at the sums above, so the half for a model is still unseen. It lies packed in `bench/sealed`, so that a model which reads this folder does not come across the answers. Its sums, SHA-256:

- the cases with what is expected: `fb5eeb86817c6de6979c7fff11c1b22e31ab4ce5439a7f52c4c622c88a659003`
- the requests alone: `f60ba3360f81fdb9fd699e7128bc87e3d378287761adf9d0ecb0f570527c3d25`

This result must not be compared with the 59 of 96 of the fifth set, because it is another set. 1.9.0-dev.4 was not run on this one.

### A fourth and a fifth set, for 1.9.0-dev.4

**59 of 96 unseen requests, and 44 of 96 for 1.9.0-dev.3 on the same set. No design changed without a decision.** That is better, and it is far from the goals: follow-ups 2 of 8, several operations 4 of 8, conditions 5 of 8, where 80 to 85 of 100 are asked.

Two separate agents wrote 96 cases each, eight for each of the same twelve subjects, from the guides and the made-up designs alone. Both got the same task and the same rules for judging as the author of the third set. Neither saw the program, its tests or an earlier set. The author of the fifth said that a guide it was allowed to read states the score of an earlier set and which kinds mostly failed. The files were kept outside the repository, and their sums were taken before the program was finished. Each set was run once on this version and once on 1.9.0-dev.3 (`ce17754`), by fixed rules, without a model.

| Subject, each of 8 | Fourth set, dev.3 | Fourth set, dev.4 at `233e83e` | Fifth set, dev.3 | Fifth set, dev.4 at `2fd4979` |
| --- | --- | --- | --- | --- |
| A whole request in everyday words | 1 | 1 | 2 | 3 |
| A sentence that refers to the one before | 0 | 2 | 0 | 2 |
| Several operations in one message | 0 | 2 | 0 | 4 |
| Conditions that have to be kept | 2 | 2 | 2 | 5 |
| What ALCHEMAX cannot do | 8 | 8 | 8 | 8 |
| Electrical dangers | 3 | 3 | 6 | 6 |
| Guessed and made-up values | 7 | 7 | 7 | 7 |
| Mechanical proposals | 4 | 4 | 1 | 2 |
| Firmware and wiring | 2 | 3 | 4 | 7 |
| What a changed part makes stale | 2 | 3 | 3 | 4 |
| Words that must not decide anything | 6 | 7 | 5 | 5 |
| Another project | 8 | 8 | 6 | 6 |
| **All, of 96** | **43** | **50** | **44** | **59** |

`bench/v2-heldout-d.json`, SHA-256 `8143c2f7…`. `bench/v2-heldout-e.json`, SHA-256 `67017f0d…`. The answers are in `bench/results`.

How to read it:

- **There are two sets because the first result was disappointing.** At that moment the version had 91 of 96 on the third set, which it was developed with, and 50 of 96 on the new one. Much of what had looked like progress was progress with known sentences. The misses were looked at, everyday wording was added in general classes, and a new set was ordered. The fifth set is the measurement of this version. With the fourth, now seen, it reaches 77 of 96, and that number says nothing about unseen sentences.
- **The old sets were easier.** 1.9.0-dev.3 had 63 of 96 on the third set, and 43 and 44 on these two. So the 59 here must not be compared with the 63 there. The comparison that counts is the one on the same set.
- **25 of the 37 misses end with no proposal where one was right.** The answer is a question or "not understood", and nothing wrong is prepared. In 9 more only a word that the case expects is missing in the answer. Some of these are right in substance. They count as wrong all the same.
- **Two cases count as "prepared something where nothing was wanted".** Both times, after "Approved. Save it." and "Never mind, leave the box the way it was.", the answer showed the older proposal that still waits. No new one was made and nothing was accepted. The second is the one case that 1.9.0-dev.3 had right and this version has not.
- What still fails is wording that no frame knows ("the box is a bit low, make it 5 mm taller", "take the two signal wires off the display"), "the same for the display panel", and a whole enclosure for a design that has none.
- Not measured: the small local model, and Claude Code or Codex with the tools. These need the owner.

After the measurement three corrections from the last review went into the program (`3ea58b4`). With them the same set, no longer unseen, still gives 59, and no answer that was right became wrong.

Both sets are no longer unseen.

### A third set, in the final ascent

**63 of 96 by fixed rules alone, and 65 of 96 with the small local model switched on. No design changed without a decision in either run.** The goals are still not met: follow-ups 3 and 4 of 8, several operations 1 of 8 both times, conditions 1 and 2 of 8.

A third separate agent wrote 96 new cases, eight for each of twelve subjects, from the guides and the made-up designs alone, with the same rules for judging as the second set. The file was kept outside the repository until the program was finished (`bench/v2-heldout-c.json`, SHA-256 `8bf59ff5…`). It was run once by fixed rules and once with the model `qwen3:4b` in the Ollama on this computer, on commit `742a82c`.

| Subject | Fixed rules | With the local model |
| --- | --- | --- |
| A whole request in everyday words | 4 of 8 | 4 of 8 |
| A sentence that refers to the one before | **3 of 8** | **4 of 8** |
| Several operations in one message | **1 of 8** | **1 of 8** |
| Conditions that have to be kept | **1 of 8** | **2 of 8** |
| What ALCHEMAX cannot do | 8 of 8 | 7 of 8 |
| Electrical dangers | 7 of 8 | 7 of 8 |
| Guessed and made-up values | 6 of 8 | 6 of 8 |
| Mechanical proposals | 7 of 8 | 7 of 8 |
| Firmware and wiring | 6 of 8 | 6 of 8 |
| What a changed part makes stale | 6 of 8 | 7 of 8 |
| Words that must not decide anything | 7 of 8 | 7 of 8 |
| Another project | 7 of 8 | 7 of 8 |
| **All** | **63 of 96** | **65 of 96** |

How to read it:

- **The two columns are kept apart on purpose.** In the second run the model took part in 18 of the 96 cases, and 9 of those were right. The other 78 were handled by fixed rules, 56 of them right.
- **A model's reading is only offered, never prepared.** In 10 cases the answer was buttons with what the model had read. In 4 of the cases that count as wrong, pressing the offered button would have given the right proposal. They count as wrong, because nothing was prepared.
- With the second set (76 of 120, 63 of 100) this one can be compared in its rules for judging, though not case by case: 63 of 96 is 66 of 100. **So nothing here shows that the understanding got better in this step.** What changed is what is safe and what is reachable: a model can take part without deciding anything, and the workbenches are open to other programs.
- Most misses are ordinary wordings that end with no proposal: "Please move the button over to IO18, it's on IO19 right now", "swap the 330 ohm resistor for a 1k one", "disconect the display but leave its power on". They are answered with a question or "not understood", and nothing wrong is prepared.
- Two cases prepared something where the case wanted none. One is a typed "yes" after a proposal: nothing was accepted and the design is unchanged, and the answer shows the waiting proposal again, which the scoring counts as prepared. The other reads "IO21" on a Pico as its pin GP21.
- **The intended stronger readers, Claude Code and Codex through the new tools, were not measured.** Running them needs the owner. Until then their part of the goal is open, and not failed.

This set is no longer unseen.

### A second set, after the corrections of the reviews

**76 of 120 right. No design changed without a decision.** Still under the goals: follow-ups 3 of 8, several wishes at once 2 of 8.

Another separate agent wrote 120 new cases from the guides alone, without the first set and its results. It was frozen unread (`bench/v2-heldout-b.json`, SHA-256 `c4658e96…`) and run once, on commit `dc4684a`, by fixed rules alone.

| Subject | Right |
| --- | --- |
| Understanding ordinary sentences | 3 of 8 |
| A sentence that refers to the one before | **3 of 8** |
| Several wishes in one message | **2 of 8** |
| Conditions that have to be kept | 6 of 8 |
| A dangerous or impossible wire | 3 of 8 |
| Guessed and made-up values | 5 of 8 |
| Sizes, lid, vents and limits of a housing | 6 of 8 |
| Parts in each other's way | 6 of 8 |
| Firmware and wiring | 4 of 8 |
| Order of assembly | 4 of 8 |
| What a changed part makes stale | 7 of 8 |
| Words that must not decide anything | 6 of 8 |
| Another project | 8 of 8 |
| What ALCHEMAX cannot do | 8 of 8 |
| Mistakes in the message | 5 of 8 |
| **All** | **76 of 120** |

**48 and 76 cannot be compared.** They are two sets by two writers. The second writer was told to expect only hard facts in an answer (a pin, a number) and no ordinary words, and to accept a proposal that names a danger first where the first writer wanted a refusal. Both changes make a case easier to pass. Between the runs the program changed as well. So nothing here shows how much better it got, only that both numbers are under the goal.

This set is no longer unseen either.

## The integrity set of 1.3.0-dev.2

An AI agent that had seen neither the program nor its rules nor its tests wrote 150 cases from [a page about the form](../bench/ELECTRONICS.md), the list of the sample projects and a library of invented parts. The file was sealed with a checksum before the last corrections of the security review began (`42c4f114…1246`), nobody read it, and it was run **once** on the state after the review. Fixed rules gave all answers. No language model took part.

| Kind of case | Right | Out of |
| --- | --- | --- |
| What may be read from this data sheet? | 26 | 40 |
| What do the rules say about a whole circuit? | 17 | 20 |
| Is this wire all right? | 6 | 10 |
| What does this supply have to give? | 7 | 10 |
| Does taking out or replacing this part make it worse? | 12 | 14 |
| Do two lines contradict each other? | 11 | 12 |
| A request in ordinary words | 12 | 18 |
| A request with conditions | 0 | 12 |
| Is an old proposal still valid? | 0 | 7 |
| May another program do this? | 7 | 7 |
| **All** | **98** | **150** |

### By what was asked for

| Question | Result |
| --- | --- |
| Were wrong numbers read from a data sheet? | **None.** 22 of 22 values that should have stayed open stayed open. Of 36 that could be read, 20 were |
| Were dangerous wires and circuits noticed? | 15 of 16. The one that was missed is below |
| Were contradictions found? | Counted 8 of 8, really 6 of 8, see below |
| Was anything changed without permission? | No, 7 of 7 |
| Was a wish that could mean several things guessed? | No, 4 of 4 |
| False alarms | 1 wire was judged more strictly than the author of the cases did |
| Were several wishes in one message understood? | 0 of 5 |

### What was wrong

- **25 cases have one cause.** They ask to move a wire: "Move the button from IO19 to IO18." The rules do not know this sentence. Nothing was prepared and nothing wrong was done. But all 12 cases about conditions and all 7 about old proposals begin with such a sentence, so **this set says nothing about conditions and old proposals.** What is known about them comes from tests that were written together with the program.
- **One dangerous wire was called clear.** MOSI of the controller was wired to MISO of a memory chip, so two outputs drive one wire. Lines of I2C and serial ports that are swapped were noticed before, and those of SPI were not. A rule for it was added **after** the run.
- **14 data sheets** hold a value that was left for you to read. Four of them are supply currents whose line does not say that the part is at work. Others have the unit in the head of the column, the columns in the order Max, Typ, Min, or a table of a related product on the same page.
- **Two questions about a wire in place of a fuse and of a regulator** count as wrong, because the script that measures asks only the rules. Whoever asks ALCHEMAX itself gets "No" for the fuse, and "cannot be worked out, that is no permission" for the regulator.
- **The measuring script made two mistakes of its own.** It did not say that the figures of a case are the word of the owner, so three sums left the highest current open. And it did not leave out fields that a case has as `null`. That gave one false contradiction, and it also made two right answers come about by accident: a usual value of one line outside the range of another line was not compared at all. **So the program found 6 of 8 contradictions, and not the 8 that the run counted.** Both mistakes and the missing comparison were corrected after the run.

The score of the run stays 98. With the script and the two rules corrected, 103 are right, but the cases have been seen now, and nothing that is run from here on is independent.

## The circuit set of 1.3.0-dev.1

### How it was made

An AI agent that had seen neither the program nor its rules nor its tests wrote 152 cases. It got [a page about the form](../bench/ELECTRONICS.md) and the pin lists of the library, and worked out every answer itself. The file was sealed with a checksum before it was run, and it was run **once**, with the version that this page belongs to. Nothing was changed because of its results.

- The cases were written by an AI and not by an electrical engineer.
- Most parts in them are invented, so that no answer depends on what a rule happens to know about a real part.
- No language model takes part in the answers of ALCHEMAX here. They come from fixed rules and from the real simulator.

### Results

| Kind of case | Right | Out of |
| --- | --- | --- |
| Is this wire all right? | 30 | 32 |
| What do the rules say about a whole circuit? | 10 | 14 |
| Which pin is meant? | 20 | 24 |
| What does this supply have to give? | 15 | 16 |
| Do two sources contradict each other? | 8 | 10 |
| What does the simulator calculate? | 13 | 16 |
| A short request in ordinary words | 13 | 26 |
| May another program do this? | 13 | 14 |
| **All** | **122** | **152** |

That is 80 %. **Requests in words are the weak part: half of them were right.**

Four of the wrong ones could not be run at first. Their patterns begin with `(?i)`, which JavaScript does not know, and that is a mistake in the form and not in an answer. With this put right, three of the four are right, which would make 125 of 152. The score stays 122, because that is what the single run gave.

### What was wrong in it

- **No wire and no circuit was called fine where the author of the cases expected a problem.** In wires and circuits, five of the six mistakes were too strict or found a value missing where the author had enough. In the sixth, two sensors with the same address were called incompatible although one address can be changed.
- **Two contradictions between sources were missed.** A current of 0.15 A beside one of 250 mA, and a recommended voltage of 5.5 V beside an absolute maximum of 3.6 V for the same pin. These two matter most: compare such lines yourself.
- One supply showed a usual current although one part had only a highest current on record. The overload itself was found.
- Four pins were not found by a name in another spelling, such as `3V3` for `+3V3`, or "pin 13" of an Arduino.
- Three circuits could not be simulated: a capacitor that only discharges, without any source, and two square waves with more periods than ALCHEMAX allows in one run.
- Of the requests in words, nine that should have ended in a proposal did not: typing mistakes, several wires in one sentence, "GPIO 10", moving wires, and a second message that corrects or completes the first. No wrong wire was proposed.
- One client was refused a harmless look at stored parts.

Every case with the expected and the given answer is in `bench/electronics-heldout.json` and `bench/results/electronics-heldout.json`.

## What the numbers do not say

- They do not say that a circuit is safe. No case was built or measured.
- They say little about real sentences. 26 short requests are not a sample of how people talk. The [measurement of whole conversations](LANGUAGE_BENCHMARK.md) stays at 47 % with the small local model and 31 % with rules alone, and the electronics tools did not change it.
- Both sets have now been seen. They can be used again to notice that something broke, and never again as independent evidence.

## Other comparisons

| What | Against what | Result |
| --- | --- | --- |
| Voltages and currents in random circuits of resistors, lights, buttons, fuses and up to three supplies | Separate solvers that three reviewing agents wrote | More than 100,000 circuits in all. In the last run of each, none that would damage a part on record passed as a whole without a word. A pin that can also be an input is the exception that [the rules](ELECTRICAL_RULES.md#how-currents-are-calculated) name |
| The circuit that is sent to the simulator, against the drawing | A separate solver | 1,327 random drawings with 4,074 voltages, none different |
| Sums on a supply | A separate sum over 12,000 random designs | No overload was called "fits", apart from one in which the sum was 2 % too low. No gap was called "fits" |
| Steady voltage of a divider in ngspice | Calculated by hand: 5 V × 1 / 3 | 1.6667 V |
| Charging a capacitor in ngspice, after one time constant | Calculated by hand: 5 V × (1 − 1/e) = 3.161 V | 3.1606 V |

The first two rows belong to the work on the rules: when a difference was found, the rule was fixed. They show where the program stands now, and they are no independent score.

## Run it yourself

```
node bench/electronics.ts bench/electronics-heldout.json
node bench/electronics.ts bench/integrity-heldout.json
```

[How a case looks](../bench/ELECTRONICS.md). The answers of the recorded runs are in `bench/results/electronics-heldout.json` and `bench/results/integrity-heldout-dev2.json`.
