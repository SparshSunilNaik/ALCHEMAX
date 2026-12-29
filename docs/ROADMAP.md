# Roadmap

## Needs you, or real hardware

- Build the Cyberdeck bench prototype and record the first real readings
- Build one of the small example circuits, and compare a reading with the simulation
- Have someone with electronics experience review the rules, the current calculation and the catalogue
- Have a person review the security
- Close the supply rule: a part on a supply input pin of a wired board, a regulator known by its family only, the supply of a board that was only assigned, regulator inputs and logic levels that do their own sums. Until then the rules for supply range, logic levels and regulator headroom give no pass, and a supply wire is never "No detected issue"
- Reach 85, 80 and 80 of 100 unseen requests. Measured: 63 and 65 of 96
- Decide about 1.2.0 and 1.3.0. Neither is approved. [What is open](RELEASE_READINESS.md)
- Watch somebody who is new to hardware follow [Your first circuit with ALCHEMAX](FIRST_CIRCUIT.md), and write down where they stop
- Complete a task through Claude Code. [Five minutes, step by step](AI_INTEGRATIONS.md#try-claude-code-yourself)
- Say which Raspberry Pi 3 you have, and follow the replacement through on a copy of the Cyberdeck
- Flash one firmware image by hand and compare the board with the logic tests
- Listen to one real board with the serial monitor
- Print one enclosure corner and compare it with the model
- Install KiCad (1.5 GB), open the generated schematic, and run ERC and DRC
- Try ALCHEMAX with a screen reader, and on Linux and Windows
- Try general web search with a key of your own. Without one it hardly answers
- Measure the understanding with a large model of a plan you already have

## Where the next parts fit in

None of these exist yet. The table says where each one would connect, so that it does not need a rebuild.

| Not built | Where it would connect |
| --- | --- |
| Drawing a schematic with symbols | The [electrical model](ELECTRONICS.md#one-model-behind-every-view), which already feeds the diagram, the table and the checks |
| Laying out a circuit board | The same model through the KiCad files. The places in the diagram are only a drawing, and no board layout |
| Parametric mechanical parts and enclosures that follow the design | The fabrication records and the sizes in the library |
| Placing parts in space, and clearance between them | The dimension sheet. It needs mounting holes and connector positions in the library first |
| Making things: cutting, printing and ordering | The fabrication records. Orders stay with you |
| Reading instruments directly | The notebook, where a person types readings in today |
| Checking a design against its readings | The links between readings and requirements. A simulation can already stand beside a reading |
| Putting firmware on a board, with a confirmation for each one | The firmware builds. It needs a permission of its own |
| Stronger providers for conversation and engineering | The gateway in [PROVIDER_INTERFACES.md](PROVIDER_INTERFACES.md). They get the same tools and the same limits as every other client |
| Workflows across electronics, firmware and mechanics | The plan runner in [WORKFLOWS.md](WORKFLOWS.md) and the proposals, which already hold several kinds of changes at once |

## From the desk timer, waiting for the owner's word

1. Parts that nobody can identify yet: a design with "an ESP32, model unknown" instead of a stand-in. A budget with a limit. Setting up the firmware as a part of a proposal. The records of the Raspberry Pi 3
2. Three of eight sentences that the conversation misread: moving a button to another pin together with the program, "what changes if I use the Raspberry Pi instead", and "what assumptions still need verification"

## First, before anything else is built

1. **Close the supply model with a review of its own.** It is one function now ([how it works](SUPPLY_PATHS.md)), and it was reviewed three times in one night with findings each time. It needs somebody with time: a list of every kind of part and what it does to a voltage, checked against the catalogue, and regulator inputs and logic levels moved onto the same function. Then a review, and only then a merge
2. **Measure Claude Code and Codex with the 90 tools** on a new set of unseen requests. The small local model does not reach the goal, and the fixed rules never will. [The task to hand them](AGENT_ENGINEERING.md)
3. **Several wishes and follow-ups** through the structured request, for more than the short list of today

## Before 1.3 can become a candidate

In this order. The first two cost the least and give the most.

1. Moving a wire in words is read since the work towards 2.0. It was added after the last security review, so it still needs a review of its own
2. **A new set of unseen cases for conditions and old proposals.** The last one could not measure them, because of the sentence above
3. A last security review that finds nothing high. The last round still found two, and their corrections were not reviewed again
4. The two WebKit faults whose causes nobody knows
5. More correct values from data sheets without a wrong one: units in the head of a column, columns in another order, a table about a related product on the same page
6. One circuit built and measured by a person

## Next for the electronics

- Parts whose behaviour nobody can calculate from the record today: diodes, transistors, regulators at their limits. The simulation leaves them out and says so
- Current of all pins of a chip together, when its document gives a limit
- Inrush current, voltage drop in wires and decoupling
- Mechanical switches with more than two contacts, as what they are
- More kinds of pin tables: several packages on one page, and tables that are pictures

## Next for the understanding

The [unread conversations](LANGUAGE_BENCHMARK.md) show where it is weakest. More fixed rules did not help there, and nothing in 1.3 was made to change these numbers.

- Sentences that only make sense after the ones before: 6 of 30 right
- Wishes that contradict each other: 0 of 5 noticed
- "Is there another way?" without naming a part: 0 of 6 right
- Asking back when it matters, and not asking when it does not
- Circuit words that are not read yet: "Turn the LED around", "Change R1 to 1 kΩ", and conditions that name pins beside a wire that moves

## Later

- Comparison of more than two alternatives for one place in a design
- A search service that answers dependably without a key, if one appears
- PlatformIO, Arduino CLI and ESP-IDF builds with the real tools
- Import of oscilloscope captures
- Real CAD models on the table in place of the illustrations
- More parts
- Adapters for other agent systems. The interface exists, and no adapter does
- A public showcase with sample data only
