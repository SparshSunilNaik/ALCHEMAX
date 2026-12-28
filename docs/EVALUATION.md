# Evaluation of the electronics tools

Tests show that the program does what its author thought of. This page is about cases that somebody else thought of.

There are two sets. **Their percentages must not be compared:** the second one asks other questions, and mostly about what the first one did not touch.

| Set | Run with | Right |
| --- | --- | --- |
| [150 cases about integrity](#the-integrity-set-of-130-dev2) | 1.3.0-dev.2 | 98 |
| [152 cases about circuits](#the-circuit-set-of-130-dev1) | 1.3.0-dev.1 | 122 |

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
