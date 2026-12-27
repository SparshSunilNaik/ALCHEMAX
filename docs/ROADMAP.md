# Roadmap

## Needs you, or real hardware

- Build the Cyberdeck bench prototype and record the first real readings
- Flash one firmware image by hand and compare the board with the logic tests
- Listen to one real board with the serial monitor
- Print one enclosure corner and compare it with the model
- Have someone with electronics experience review the rules and the catalogue
- Have a person review the security
- Install KiCad (1.5 GB), open the generated schematic, and run ERC and DRC
- Try ALCHEMAX with a screen reader, and on Linux and Windows
- Complete a task through Claude Code. [Five minutes, step by step](AI_INTEGRATIONS.md#try-claude-code-yourself)
- Say which Raspberry Pi 3 you have, and follow the replacement through on a copy of the Cyberdeck
- Try general web search with a key of your own. Without one it hardly answers
- Write a new held-out set for the language benchmark, best with sentences that real people typed. The one of 1.2.0-rc.3 is public now
- Measure the understanding with a large model of a plan you already have. Only small models were measured, because the others cost something
- Watch somebody who is new to hardware use ALCHEMAX for half an hour, and write down the sentences that were misunderstood. They are worth more than any benchmark

## Places where the next parts fit in

None of these exist yet. The table says where each one would connect, so that it does not need a rebuild.

| Not built | Where it would connect |
| --- | --- |
| Drawing and moving wires in a schematic | The wiring graph in the project, and `change_propose`, which already prepares wires for approval |
| Pin tables read from datasheets | The research review, where each statement keeps its page and waits for approval |
| Simulation of the whole circuit | The simulation tools, with the wiring graph as input |
| Parametric mechanical parts, enclosures and placing parts in space | The fabrication records and the sizes in the library |
| Finding connected boards | The list of serial ports, which is read only when you ask |
| Reading instruments directly, and changing a design after a reading | The readings, which today are typed in by a person |
| Flashing with a confirmation for each board | The firmware builds. It needs a permission of its own |
| Longer workflows | The tool registry and the plan runner in [WORKFLOWS.md](WORKFLOWS.md), which limit the number of steps today |
| Other agent systems | The MCP server and the adapter interface in [HARNESS_INTEGRATIONS.md](HARNESS_INTEGRATIONS.md) |

## Next for the understanding

The [unread conversations](LANGUAGE_BENCHMARK.md) show where it is weakest. More fixed rules did not help there.

- Sentences that only make sense after the ones before: 6 of 30 right
- Wishes that contradict each other: 0 of 5 noticed
- "Is there another way?" without naming a part: 0 of 6 right
- Asking back when it matters, and not asking when it does not

## Later

- Pin tables and package drawings read from datasheets
- Mounting holes and connector positions in the library
- Comparison of more than two alternatives for one place in a design
- A search service that answers dependably without a key, if one appears
- Footprints and board layout support in KiCad
- PlatformIO, Arduino CLI and ESP-IDF builds with the real tools
- Import of oscilloscope captures
- Real CAD models on the table in place of the illustrations
- A circuit simulation taken from the wiring graph
- Flashing a board, with a separate confirmation for each one
- More parts
- Adapters for other agent systems. The interface exists, and no adapter does
- A public showcase with sample data only
