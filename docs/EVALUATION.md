# Evaluation of the electronics tools

Tests show that the program does what its author thought of. This page is about cases that somebody else thought of.

## What was compared

An AI agent that had seen neither the program nor its rules nor its tests wrote 152 cases. It got [a page about the form](../bench/ELECTRONICS.md) and the pin lists of the library, and worked out every answer itself. The file was sealed with a checksum before it was run, and it was run **once**, with the version that this page belongs to. Nothing was changed because of its results.

- The cases were written by an AI and not by an electrical engineer.
- Most parts in them are invented, so that no answer depends on what a rule happens to know about a real part.
- No language model takes part in the answers of ALCHEMAX here. They come from fixed rules and from the real simulator.

## Results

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

### What was wrong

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
- These cases have now been seen. They can be used again to notice that something broke, and never again as independent evidence.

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
```

[How a case looks](../bench/ELECTRONICS.md). The answers of the recorded run are in `bench/results/electronics-heldout.json`.
