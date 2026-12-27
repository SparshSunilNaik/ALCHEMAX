# Electrical audit for 1.0

Version 0.9.0 missed a supply wired straight to a signal pin. Before 1.0, every electrical rule was therefore read again as if it were wrong.

## How it was done

1. Read each rule next to the real catalogue data and ask: which design would pass although it is wrong?
2. Write those designs down as tests, with answers worked out by hand. At first, 40 of 45 failed. Some of them tested the coverage list, which did not exist yet.
3. Correct the rules. One test turned out to be wrong and was corrected: an LED whose resistor was rejected is an open circuit, not an error.
4. Write a second, much simpler model without looking at the rules, and compare both on 8,000 random designs. Half use the real catalogue. Both agree on every pin that a supply drives above its limit, and on every supply shorted to ground.

5. Store limits for single pins, so that a board with one 5 V-tolerant pin is not judged by one number.

The tests are in `test/audit.test.ts`.

## What was wrong

| Design that passed before | Why it is wrong | Now |
| --- | --- | --- |
| LED with a resistor beside it instead of in its path | Nothing limits the current | Error |
| LED with a resistor that is far too small | Only its presence was checked | Current is calculated for the LED and the pin |
| Part that you rejected still counted as fitted | A removed resistor "protected" an LED | Rejected parts and their wires are left out |
| 5 V analog sensor on a 3.3 V ADC pin | Analog nets were never compared | Warning |
| 5 V buffer driving a 3.3 V pin | Any level converter switched the check off | Error. Each side of a converter is checked |
| Level converter with its two sides swapped | Same reason | Error |
| Pull-up or divider that holds a pin above its limit | Resistors were not followed | Error |
| Button that puts 5 V on a 3.3 V pin, or shorts the supply | Pressed contacts were not considered | Error |
| Raspberry Pi assigned to a 3.3 V rail | Its 3.3 V output matched | Warning |
| 5 V rail made by a 3.3 V regulator | The two were not compared | Error |
| Regulator above its power rating | The rating was ignored | Error |
| Two supply outputs of equal voltage joined | Only different voltages were reported | Error |
| Adjustable supply on a 5 V part | Its range was ignored | Warning |
| Too many parts on the 3.3 V output of a board | Only rails were added up | Error |
| Sensor powered from a GPIO pin | Only currents typed into the project counted | Error, or unknown |
| Output wired to ground or to a supply | Those nets were skipped | Error |
| Electrolytic capacitor or LED the wrong way round | No rule existed | Error, or warning |
| Signal wire labelled "ground" | The label switched the checks off | The pins decide, and the label is reported |
| Two SPI devices that share MISO correctly | They were reported as an error | Accepted |

## Silence that looked like a pass

- When only a typical current was published, it also counted as the peak. That is now an unknown.
- Half a supply range counted as a full one. That is now an unknown.
- A supply net without any source was not mentioned. That is now an unknown.
- An empty project was stored as a passed check. It is now stored as information only.
- The report now lists what became of every rule (29 in version 1.0, 31 since 1.1, 36 since 1.3), and names what no rule looks at.

## Effect on the Cyberdeck

It still has 0 errors and 0 warnings. The five known unknowns are unchanged. There is one more: only a typical current is published for the status display, so its peak is unknown.

## What this audit is not

It was done by the program's author, not by an independent electrical engineer. It checks the rules against documents and arithmetic, not against a real circuit.
