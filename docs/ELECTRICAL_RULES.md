# Electrical rules

ALCHEMAX has 38 rules for circuits. They are plain calculations in `src/core/checks.ts` and the files next to it. No language model takes part, so the same design always gives the same answer.

## What the five answers mean

| Answer | When |
| --- | --- |
| **Confirmed incompatibility** | Two values on record exclude each other. A change that brings one in has to be confirmed by you, with the finding in front of you |
| **Potential incompatibility** | Something speaks against it, and a person has to decide |
| **Missing evidence** | A value is not on record, so nothing was compared. It is never filled in |
| **Informational** | Worth knowing, and no objection |
| **No detected issue within the implemented checks** | Every comparison that the rules know was possible, and none objected |

The last answer is no approval. It says what was looked at, and not that the circuit is safe. Each answer has a symbol and words besides its colour.

A line that you draw says nothing about whether two pins fit together. It is compared like every other wire.

## The rules

| Rule | What it compares | What it cannot see |
| --- | --- | --- |
| Exact part chosen | Every part should name an exact catalogue variant, because ratings belong to variants. | It cannot tell whether the board in your hand is that variant. |
| The record of a part contradicts itself | The values of each part are compared with each other: a usual value outside its own range, a signal level above what its own pins survive, a current above what its recommended supply gives, a temperature above what its chip may reach. Both values then count as assumptions: they can still warn, and nothing passes because of them. | It compares only quantities that depend on each other. Two wrong values that fit together are not noticed. |
| Supply voltage range | Rail voltage must lie within the documented supply range of each part on it. | It uses nominal voltages. Real supplies drift, and long wires drop some of it. |
| Voltage along the whole path | Every supply and every output is followed through the parts that conduct, to each pin that has a limit on record. | It follows steady voltage only. A network of resistors is calculated when every value in it is on record, and stays open when one is missing. |
| Outputs joined through a switch | Outputs on both sides of a button or another part that lets everything through are reported. | It cannot see whether the firmware ever drives them against each other. |
| Shorted nets | No net may join a supply to ground, or two different supply voltages. | It sees stored connections only, not solder bridges or crossed wires. |
| Pin exists | Each connected pin must be in the documented pin list of that exact part. | It trusts the pin list in the catalogue. |
| Pin used twice | A signal pin should carry one kind of signal and one net name. | It cannot see a pin that the firmware uses for something else. |
| Boot, reserved and special pins | Pins the documentation marks as boot-strapping, reserved or limited are flagged. | It knows only the cautions that the documentation records. |
| Pin can do this job | A pin on an I2C, SPI, serial, USB or PWM wire should have that function in its pin list. | It knows only what the pin list says, and which chips can put a function on any pin where the maker says so. |
| All lines of an interface | A part that has one line of I2C or SPI wired needs the others too. | It does not know lines that a part needs besides these, such as reset or interrupt. |
| Supporting parts | Capacitors and resistors that the maker asks for, with the words of the document, must be there. | It knows only parts whose document somebody read for this. It does not compare capacitance, or how close the parts sit. |
| Signal direction | A net needs something that can drive it, and only one push-pull output. | It cannot see how the firmware sets a pin. |
| Logic levels | The driver voltage must not exceed what the receiver tolerates, and should reach 70 % of the receiver logic level. | It compares nominal high levels. It does not check the low level, load or speed. |
| Analog and digital | An analog signal needs a pin with a documented ADC function. | It does not check accuracy, source impedance or reference voltage. |
| I2C addresses | Two parts on one bus cannot share a 7-bit address. | It cannot see jumpers or solder pads that were changed on the module. |
| I2C pull-ups | SDA and SCL need pull-ups. In parallel they must not ask a device to sink over 3 mA. | It does not know the capacitance of the wires. |
| Who runs the I2C bus | Two boards that can both run a bus are pointed out when other devices are on it. | It cannot see what the firmware does, or whether both boards are set up to share the bus. |
| I2C line order | SDA goes to SDA and SCL to SCL. | It does not check software buses on other pins. |
| SPI chip select | Each SPI device on a shared clock needs its own chip-select net. | It does not check clock mode or speed. |
| UART crossover | TX of one side goes to RX of the other. | It does not check baud rate. |
| Rail current | Peak load must fit the source rating. Typical load should stay under 80 % of it. | It does not cover inrush current or voltage drop. |
| Regulator headroom | Input minus output must exceed the dropout voltage of a linear regulator. | It uses the worst documented dropout, not the one at your load. |
| Regulator heat | Loss power times thermal resistance gives the temperature rise at the junction. | It assumes 40 °C air and the test board of the datasheet. |
| GPIO load | Motors, fans and other loads must not hang directly off a GPIO pin. What resistors and lights take from one pin is added up. | It does not add up the current of all pins together. |
| What limits the current of an LED | Three things count: a resistor in the path of the LED, a resistor that the record of the LED names inside it, and an output whose record says that it sets the current. Straight between voltages that are known, an LED is an error. Where nobody knows what stands in front of it, that is a warning. | A driver counts only when the record of its pin names the current. What the driver is set to by other parts is not worked out. |
| Common ground | Parts that exchange signals need a shared ground net. | It cannot see grounds that are joined by a USB cable or a shared supply. |
| Power pins connected | A wired part needs its supply pins connected. | It cannot see power that arrives through a connector without documented pins. |
| One source per supply net | A supply net needs exactly one source, and the rail set for a part should be the one it is wired to. | It cannot see a USB cable that feeds the same net. |
| Regulator output | The rail voltage must be one the regulator can make. | It does not check a voltage that you set with a trimmer. |
| LED current | The current is calculated from all resistors, lights and buttons around the LED, and must stay under the rating of the LED and of the pin that drives it. | It assumes the typical forward voltage. Bright or cold LEDs differ. |
| Polarity | LEDs and electrolytic capacitors must face the right way. | It checks LEDs and electrolytic capacitors, not diodes or connectors. |
| Voltage through resistors | The voltage that pull-ups and dividers put on a pin must not exceed what the pin tolerates. | It ignores the current that flows into the pin. |
| Pressed switches | Closing a button or encoder contact must not short a supply or put too much voltage on a pin. | It looks at one pressed contact at a time. |
| Resistor heat | The heat is calculated from the steady current through the resistor and must stay under its power rating. | It uses steady currents, not pulses. |
| Connector pinout | Mated connectors of the same type should join like-numbered pins. | It only compares connectors of the same type. |
| Made for this computer | A part whose maker lists the computers it works with needs one of them in the project. | It knows only add-ons whose list was read from the maker, and it sees no cable that you have to change. |
| Plug of the supply | The plug of a ready-made supply is compared with the power socket of the part it feeds. | It compares names of plugs. It cannot see an adapter you own. |

## How a path is followed

A fuse, a jumper or a pressed button lets a voltage through as it is. A resistor changes it, and a capacitor blocks steady voltage. ALCHEMAX follows every supply and every output through such parts to every pin that has a limit.

- A network of resistors is calculated as one circuit, when every value in it is on record.
- Buttons are tried in all positions, up to four of them together. With more, it tries all open, all closed, and each one alone, and says that this was not everything.
- A supply that can go higher than its name, such as a battery or an adapter with a range, is compared with its highest voltage.
- A net with more than 250 places behind it is not followed to the end. Its wires count as missing evidence, never as fine.

## How currents are calculated

Two lights can share one resistor, a button can bridge it, and three small lights can be too much for one pin. A rule that looks at one part at a time sees none of that.

So resistors, lights, buttons, jumpers and fuses that hang together are calculated as one circuit. This is done for each position of the buttons and with the outputs high and low. The worst case then counts for each light, each resistor, each pin and each supply, and it is shown on the wires that carry the current.

- A light keeps its forward voltage from the record and conducts in one direction only.
- A supply counts as ideal. A chip counts with its documented current.
- A value that is missing leaves the result open. It is never taken as zero.
- A pin that can be input and output counts as an output wherever a light shares its circuit. If a button there could short it, that is shown as missing evidence, because nobody has said what the program does with the pin. Without a light it counts as an input. A button or a fuse from such a pin to ground is then not reported, although it would be a short circuit if your program drove the pin high.
- A quantity means pieces side by side between the same two nets. Three resistors of 1 kΩ in one line of the parts list have 333 Ω together. Give a resistor a line of its own when it sits somewhere else.
- A regulator or a board hands on the current of everything behind its output. A converter that switches is calculated with the efficiency on record, or with 85 % when there is none.
- A part that is assigned to one supply and wired to another counts for both. That is too much and never too little, and a warning names it.
- A supply with a small range on record is calculated with its highest voltage.
- A part that hangs on its supply through a resistor, or on a signal pin, stays open. Assigning it to a supply does not change that.
- In a very large circuit not every position can be tried. The result then says so.

## Long lists

The list of findings is shortened above 600 entries, and the rest is counted in one line for each rule. Whatever decides about a wire or a proposal still works with all of them.

## What no rule covers

Mains, high voltage, battery packs, radio, sudden peaks, heat in a closed case, real wires and solder joints. See [engineering safety](SAFETY.md).

## Trying a rule

Every rule has tests with invented parts in `test/checks.test.ts` and `test/review-1-3*.test.ts`. [The evaluation](EVALUATION.md) compares them with cases that somebody wrote who had not seen the program.
