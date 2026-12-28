# How high a supply can get

Every rule that compares a voltage with what a part stands asks one function: `src/core/supply.ts`. It answers, for each supply pin of each part, **how high the voltage there can get, and who says so.** It does not simulate anything. It follows what is connected and applies what is on record.

## How it works

From the supply pin it walks back over the wires and through everything that conducts, to every source that can reach the pin. A part that is only assigned to a supply, without a wire, is judged by that supply. Where wires and assignment disagree, the wires count.

Each source gets one of four standings:

| Standing | Meaning | What happens |
| --- | --- | --- |
| Documented | A highest voltage is on record, from a document or from you | It is compared. Above what the part stands: an error |
| Accepted | No highest voltage, but it is regulated equipment by its whole name, or made on a board from another voltage | It passes at its nominal voltage |
| Nominal | Only a label or a usual value | It is asked, unless the part has 20 % of room |
| Unknown | Nothing that could be compared | It is asked, unless the part has 20 % of room |

The 20 % are a margin chosen for a lithium cell, which is 14 % fuller than the 3.7 V it is called by. **Other batteries and sources go higher.** Four fresh NiMH cells stand at about 5.8 V and are called 4.8 V.

## What each thing on the way does

| On the way | What it does to the highest voltage | Why |
| --- | --- | --- |
| Wire | Hands it on | |
| Switch, button, jumper | Hands it on | For the highest voltage it is closed |
| Resistor | Hands on the full voltage | It limits a current. Without a load it drops nothing |
| Diode, light | Hands it on | The drop is not relied on |
| Any other passive part | Hands it on | Nothing passive makes a voltage higher |
| Regulator with one documented output voltage | Its output is that voltage, whatever feeds it | Whether its input fits is another rule |
| Regulator or source with a range, such as 5 to 20 V | Nominal only. A part that stands less than the top of the range is asked | What it is set to is no record of the design |
| Battery | Its documented full voltage. Without one: unknown, and never the voltage it is called by | |
| Several of one source | Unknown | The design does not say whether they stand in a row |
| Pin of a board with a printed voltage | See below | |
| Plug or connector | What the supply says that names it. Otherwise unknown | It brings a voltage in from outside |
| A part with a life of its own and no record of what it does (load switch, charger, power-path chip) | Unknown, and the part is named | It could do anything |
| A supply with no part behind it | Accepted when its whole name is on the short list of regulated equipment ("USB 5 V", "Wall adapter", "Bench supply"). A battery word: unknown. Anything else: nominal | |

## A voltage printed beside a pin

A label says what is meant. It does not say how high the pin gets.

- **On the pin that takes the supply,** a label says what the part expects. It never ends the comparison. When the part has no highest voltage on record, its label or its usual voltage counts with 5 % on top.
- **On a pin that gives a supply,** the record cannot say today whether the board makes that voltage or only hands on what it gets. So the board itself is asked what feeds it:
  - something with about the same voltage: the pin may only hand that on, and gets its standing. A battery pin of a board is a battery.
  - something with another voltage: the board has to make the labelled voltage, so it is accepted.
  - nothing in the design: nominal only.
- A record can say `regulated: true` on a pin. Then the label is documented. **No part of the library says so today,** because nobody has looked it up in the documents. The pins that would need it are the 3.3 V pins of the boards and the `3Vo` pins of the Adafruit modules.

## Two records that exclude each other

A supply that was entered with 5 V and a source part whose record says "at most 4.2 V" cannot both be true. That is said as a contradiction, and the record is not taken as the ceiling.

## What it cannot see

- What a part of unknown behaviour does to a voltage. It asks.
- A regulator that is one in its family only: a charger or a power-path board that is recorded as a regulator with one usual voltage is believed.
- How a source that can be set is set.
- How many cells stand in a row.
- Drift, ripple, and the drop along long wires.
- Whether the lowest voltage is enough behind a resistor or a diode. That stays with the rules for supplies and regulators.

It is connectivity and records, and no electrical simulation. Nothing here was built or measured.
