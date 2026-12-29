# How high a supply can get

Every rule that compares a voltage with what a part stands asks one function: `src/core/supply.ts`. It answers, for each supply pin of each part, **how high the voltage there can get, and who says so.** It does not simulate anything. It follows what is connected and applies what is on record.

## How it works

From the pin it walks back over the wires and through everything that conducts, to every source that can reach the pin. **Who is judged:** every pin that takes a supply, and every pin that is recorded as giving one, such as the 5V pin of a board, when another source stands on its wire. A battery on the 5V pin of a Raspberry Pi is judged against what the Pi stands.

**Where a way back may end:** at a source, at ground, at a capacitor, at a load. Where it ends at anything else and no source was found, the answer is "unknown", with the part and the pin where it ended. Each wire is looked at once and each output is worked out once, so a large or tangled design costs no more than its number of wires. A part that is only assigned to a supply, without a wire, is judged by that supply. Where wires and assignment disagree, the wires count.

Each source gets one of four standings:

| Standing | Meaning | What happens |
| --- | --- | --- |
| Documented | A highest voltage is on record, from a document or from you. What a shop reported, or what came with a file from elsewhere, is not enough | It is compared. Above what the part stands: an error |
| Accepted | No highest voltage, but it is regulated equipment by its whole name, or made on a board from another voltage | It passes at its nominal voltage |
| Nominal | Only a label or a usual value | It is asked, unless the part has 20 % of room |
| Unknown | Nothing that could be compared | It is asked, unless the part has 20 % of room |

The 20 % are a margin chosen for a lithium cell, which is 14 % fuller than the 3.7 V it is called by. **Other batteries and sources go higher.** Four fresh NiMH cells stand at about 5.8 V and are called 4.8 V.

## What each thing on the way does

| On the way | What it does to the highest voltage | Why |
| --- | --- | --- |
| Wire | Hands it on | |
| Switch, button, jumper | Hands it on | For the highest voltage it is closed |
| A part without a record whose contacts you entered as plain ones | Hands it on | It is taken for what a switch or a jumper is |
| Resistor | Hands on the full voltage | It limits a current. Without a load it drops nothing |
| Diode, light | Hands it on | The drop is not relied on |
| Any other passive part | Hands it on | Nothing passive makes a voltage higher |
| Regulator with one documented output voltage | Its output is that voltage, whatever feeds it | Whether its input fits is another rule |
| Regulator or source with a range, such as 5 to 20 V | Nominal only. A part that stands less than the top of the range is asked | What it is set to is no record of the design |
| Battery | Its documented full voltage. Without one: unknown, and never the voltage it is called by. A full voltage that is only reported can show that a part gets too much, and can never show that it is safe | A battery is a source at whichever contact the wire arrives, also when its record calls them plain contacts |
| Several of one source | Unknown | The design does not say whether they stand in a row |
| Pin of a board with a printed voltage | See below | |
| A pin that another part drives (an output or a pin that can be both) | It gets no higher than the supply of that part, with the standing of that supply | A sensor that is fed from a pin of a controller |
| Plug or connector | What the supply says that names it. Otherwise unknown | It brings a voltage in from outside |
| A part with a life of its own and no record of what it does (load switch, charger, power-path chip, a transistor or relay whose contacts are recorded as signals) | Unknown, and the part is named | It could do anything |
| A supply with no part behind it | Accepted when its whole name is on the short list of regulated equipment ("USB 5 V", "Wall adapter", "Bench supply"). A name of USB equipment only with about 5 V: "USB" with 3.7 V is asked. A battery word: unknown. Anything else: nominal | |
| A mains supply from the library as the part that makes a supply (the official supply of a Raspberry Pi) | Accepted at its documented usual voltage, whatever the supply is called | Its record is of the family of supplies and says supply, adapter or charger |

## A voltage printed beside a pin

A label says what is meant. It does not say how high the pin gets.

- **On the pin that takes the supply,** a label says what the part expects. It never ends the comparison. When the part has no highest voltage on record, its label or its usual voltage counts with 5 % on top.
- **On a pin that gives a supply,** the record cannot say today whether the board makes that voltage or only hands on what it gets. So the board itself is asked what feeds it:
  - something with about the same voltage: the pin may hold its voltage or only hand on what the board gets. Both are possible, so the higher of the two counts. Where both lie within what the part stands, it passes. Where what may be handed on is too much, that is **asked, and is no error**, because nobody recorded which of the two the pin does.
  - something with another voltage on record: the board has to make the labelled voltage, so it is accepted. Never for a pin that is called BAT, VBAT or LIPO, and never for a board that is a battery by its name.
  - something without a voltage on record, or nothing in the design: nominal only.
- A record can say `regulated: true` on a pin. Then the label is documented, but only in a record whose pins come from a document or from you, and not in one that came with a file from elsewhere. **No part of the library says so today,** because nobody has looked it up in the documents. The pins that would need it are the 3.3 V pins of the boards and the `3Vo` pins of the Adafruit modules.

## Two records that exclude each other

A supply that was entered with 5 V and a source part whose record says "at most 4.2 V" cannot both be true. That is said as a contradiction, and the record is not taken as the ceiling.

## What it cannot see

- What a part of unknown behaviour does to a voltage. It asks.
- A second source behind a part of unknown behaviour, when another source was already found for the same pin. The unknown end is only said when no source was found at all.
- A signal pin that is recorded as an input and still feeds something.
- A regulator that is one in its family only: a charger or a power-path board that is recorded as a regulator with one usual voltage is believed.
- How a source that can be set is set.
- How many cells stand in a row.
- Drift, ripple, and the drop along long wires.
- Whether the lowest voltage is enough behind a resistor or a diode. That stays with the rules for supplies and regulators.

It is connectivity and records, and no electrical simulation. Nothing here was built or measured.

## After the last look

- **A pin that gives a voltage out stands its own label and 5 %.** The supply range of a board speaks of the pins that take a voltage in.
- **Every source is judged by what is on record about itself.** One without a voltage of its own is asked about, whatever else reaches the pin.
- **A source that was found does not answer for a way that ends at something unknown.** The unknown end is named beside it, also when a diode or a resistor lies in between.
- **Pins of one part with one name, such as 5V.1 and 5V.2, are one piece of metal.**
- **A battery holder without any pin on record is still a battery.**
- A plug on a wire is asked about only where the part has little room above what the wire is called by.

Still not seen: a part that is a regulator only by its family is believed. A supply pin of a board that was assigned to a supply does not bring that supply onto its wire, so a part wired to the wrong pin of such a board can pass. Regulator input ranges and logic levels do their own sums. Where boards feed each other in circles, the answer could depend on the order of the wires in 4 of 6,000 random tangles, and the work stops with "nobody can say" after a fixed number of steps.

## After the closing look

- **A signal pin is no supply.** A pull-up resistor from a supply wire to a pin that a board drives ends there. Before, such a pull-up made an ordinary 3.3 V part look as if it could get the 5 V that feeds the board, and that was reported as an error. It was wrong, and it is gone.
- **Supply pins with one name are one piece of metal in every spelling:** "5V.1" and "5V.2", but also "5V", "5V (2)" and "5V (header)".
- **A part without a record that feeds a wire is named also when it is assigned to a supply.** It counts as a load only when the part that is judged hangs on the same supply and something else feeds the wire. Otherwise it is asked about, with the voltage of its supply as what it is called by, never as a ceiling.

Still not seen: a part that taps a supply input pin of a board (VSYS of a Pico while VBUS is fed), because no record says how the two are joined inside the board. A part that is a regulator only by its family is believed. A board that was only assigned to a supply does not bring that supply onto its pins. The voltage that a regulator takes in and the levels of signals are judged by other rules with their own sums. The answer no longer depends on the order of the wires.

## No pass while this is open

Because of what is still not seen, finding nothing is not counted as a pass. The rules for the supply voltage range, the logic levels and the regulator headroom say "No pass" with the reason, and a wire that carries a supply is "Missing evidence" and never "No detected issue". Errors, warnings and open questions are reported as before. This does not make the rule see more. It keeps what it misses from looking approved.
