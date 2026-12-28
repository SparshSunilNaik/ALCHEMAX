# Circuits in your own words

Write in the line at the top of the **Electronics** page, or in the conversation. These sentences work without a language model. They were tried on the example projects [Temperature monitor and LED indicator](FIRST_CIRCUIT.md).

## Asking

| You write | What you get |
| --- | --- |
| Explain the wiring | The way from the supply to the signals, and what is still open |
| How is the display connected? | The wires of this one part |
| Which pins are still unused? | Signal pins without a wire |
| Can I connect IO4 of U1 to SDA of S1? | This one wire, compared by [the rules](ELECTRICAL_RULES.md), with a button that prepares it |
| Can I connect VIN of DS1 to GND of U1? | "No", because the records exclude it |
| Is the power supply strong enough? | The sum of the currents, or "cannot be judged" with the values that are missing |
| Why does the LED need a resistor? | The reason, with the numbers of your design |
| What happens if there is a wire instead of R1? | The circuit is worked out that way, and the new findings are named. Nothing is changed |
| Do I need R1? Is R1 optional? | "R1 is needed", with the reason, or what cannot be told |

## Changing

A change is never made at once. You get a proposal, look at it, and accept or reject each step.

| You write | What is prepared |
| --- | --- |
| Remove the display | The part goes, and its wires with it |
| Disconnect the button | Its wires go, and the part stays |
| Replace R1 with a 1 kΩ resistor | The exchange, with a comparison of both parts |
| Connect IO5 of U1 to SDA of S1 | One wire. Name the pin and the part at both ends |
| Move the button from IO19 to IO18 | The old wire goes and the new one comes. Both can only be accepted together. "Move the button to IO18" works when the button has one signal wire, and "the warning light" also means the resistor in front of it |
| Move the display data line from IO21 to IO32 and the clock line from IO22 to IO33 | Two wires move. Each pair can be decided by itself |
| Move the button to another pin | Nothing. ALCHEMAX asks which pin, and never chooses one for you |
| Disconnect the display but keep the power connection | Only its signal wires go. Power and ground stay |
| Add another button, but no new wires | Nothing, because the button needs wires. The condition is named with its reason. A condition that no rule can judge is called "not proven" |

## When nothing is prepared

- **You asked, doubted or reported.** "What if I remove the display?" and "My brother says: remove the display" are no orders. You get an answer and sometimes a button.
- **A word was not understood.** "Remove the case of the sensor" could mean something else than the sensor. ALCHEMAX says so and touches nothing.
- **Something is left over.** Every sentence beside your wish has to be one of a few known reasons ("it is broken", "nobody needs it", "it uses too much power", "to save space"), a courtesy, or a word about another part ("the sensor is fine"). Single known words are not enough, because "it is better with it" is made of them as well. With any other rest, such as "Not today.", "The boss vetoed it." or a word that ALCHEMAX does not know, the change is only shown and the rest is quoted. A button prepares it, and the quoted words go into the proposal. This is on purpose careful: harmless reasons that it does not know cost you one more press.
- **You named another place.** "Remove the display in my old project" is not prepared in this one.
- **You excluded something.** "Not with a BME280", "never use IO23" and "IO23 must stay free" are compared with the finished proposal. If it would use exactly that, there is none.
- **You named a choice.** "Add a BME280 or an SHT45", "the display/button" and "one of the two" are not decided for you.
- **Your answer chose nothing.** After "Which one do you mean?" only one of the choices counts. "Not SW1" or "the one next to the fan" is asked again.
- **You took it back.** "Remove the display. Wait, I still need it." prepares nothing. "The LED is enough. Unplug it." cannot mean the LED, so it asks.
- **Several parts fit.** It asks which one you mean. This also happens with "it", when the message before named several parts.
- **You said something more about a part in the list.** "Remove the display and the button, the button is still needed" may not mean both. Write one plain list, such as "Disconnect the display and the button". **Read the proposal all the same:** in this very sentence only the display is prepared, and the list below it says that the sentence about both was not understood.
- **You told something about your real build.** "I bridged R1." is not in the drawing. From then on, "Is the design ok?" is answered for the drawing, and the answer repeats what you told and says that it was not compared. **Let go of this** in the conversation forgets it. Every sentence that is no wish, no question and no courtesy is taken as such a statement, so now and then something harmless is repeated. A new conversation begins without it.
- **You named a condition that is not compared.** "Can I connect the sensor to the ESP32 without a resistor?" is answered for the two parts, and the answer says that "without a resistor" was not compared and that it is no yes.

## What it does not understand yet

"Turn the LED around", "Change R1 to 1 kΩ", "What happens if I press the button?" and "What needs 5 V?" are not read by the rules. The same goes for typing mistakes in the middle of a wire, "GPIO 10" for a pin that is printed as GP10, several wires in one sentence, and a second message that only corrects or completes the first. In a [test with 26 unseen requests](EVALUATION.md), half were right. A condition that names pins beside a wire that moves, such as "Move the button to IO18. The display must stay on IO21 and IO22", is not weighed yet: nothing is prepared, and you send the wish without it. Use the editor for wires, or write one full sentence for each. A local model can answer open questions, and what it says is marked as its opinion.
