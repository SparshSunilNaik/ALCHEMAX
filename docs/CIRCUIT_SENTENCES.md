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
| Do I need R1? | "Yes", with the reason, or what cannot be told |

## Changing

A change is never made at once. You get a proposal, look at it, and accept or reject each step.

| You write | What is prepared |
| --- | --- |
| Remove the display | The part goes, and its wires with it |
| Disconnect the button | Its wires go, and the part stays |
| Replace R1 with a 1 kΩ resistor | The exchange, with a comparison of both parts |
| Connect IO5 of U1 to SDA of S1 | One wire. Name the pin and the part at both ends |
| Add another button, but no new wires | Nothing, because the button needs wires. The condition is named with its reason. A condition that no rule can judge is called "not proven" |

## When nothing is prepared

- **You asked, doubted or reported.** "What if I remove the display?" and "My brother says: remove the display" are no orders. You get an answer and sometimes a button.
- **A word was not understood.** "Remove the case of the sensor" could mean something else than the sensor. ALCHEMAX says so and touches nothing.
- **You took it back.** "Remove the display. Wait, I still need it." prepares nothing. "The LED is enough. Unplug it." cannot mean the LED, so it asks.
- **Several parts fit.** It asks which one you mean. This also happens with "it", when the message before named several parts.
- **You said something more about a part in the list.** "Remove the display and the button, the button is still needed" may not mean both. Write one plain list, such as "Disconnect the display and the button". **Read the proposal all the same:** in this very sentence only the display is prepared, and nothing is said about the button.
- **You named a condition that is not compared.** "Can I connect the sensor to the ESP32 without a resistor?" is answered for the two parts, and the answer says that "without a resistor" was not compared and that it is no yes.

## What it does not understand yet

"Move the data line from GPIO21 to GPIO19", "Turn the LED around", "What happens if I press the button?" and "What needs 5 V?" are not read by the rules. The same goes for typing mistakes in the middle of a wire, "GPIO 10" for a pin that is printed as GP10, several wires in one sentence, and a second message that only corrects or completes the first. In a [test with 26 unseen requests](EVALUATION.md), half were right. Use the editor for wires, or write one full sentence for each. A local model can answer open questions, and what it says is marked as its opinion.
