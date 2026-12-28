# What ALCHEMAX can and cannot say about safety

**ALCHEMAX cannot tell you that a circuit is safe.** It compares a design with documented values and with 37 rules. It has never seen your parts, your wires or your soldering.

## What the words mean

"No detected issue within the implemented checks" means exactly that: the needed facts were on record, and no rule objected. It is no approval.

"Missing evidence" is no small matter. It means that nobody can say.

## What it cannot see

- Mistakes in a document, or a part that is not the one its label says
- Swapped wires, bad contacts, solder bridges, damaged parts
- Whether a wire, a fuse, a switch or a connector can carry the current that flows through it. The currents are calculated, and these ratings are not compared
- The moment of switching on, short pulses, noise and static electricity
- Heat in an enclosure, except in simple cases
- What the firmware does with a pin
- How a battery behaves when it is damaged, too hot or charged wrongly
- Anything that nobody entered

Rules and catalogue were written by a program with AI help, and **no electrical engineer has reviewed them**. No design made here has been built or measured.

## Known mistakes that are still in it

The reviews found these, and they are not repaired:

- A light with far too much current can hide a short circuit from the power sum. The findings report it all the same.
- When a data sheet writes "Min [V]" or "Minimum value" above a column, the lowest value can be missing.
- An output that names "up to ±3.2 A current measurement" can be read as the current that the part itself takes.
- A board with only a light that is on at low level can be reported as having no ground.
- Two outputs of one supply that are joined through fuses can be called overloaded when they are not.
- A supply without a part of its own can be said to "stay within its limit" next to a finding that reports an error. Believe the finding.
- "Can I skip the resistor?" and "Can I replace R1 with a wire?" get a button or a question back, and no warning. **A resistor before an LED must stay.**
- "Remove the display and the button. Put the button back." prepares the removal of both.
- A recommended voltage above the damage limit of the same pin is not reported as a contradiction, and neither is 0.15 A beside 250 mA for the same current. Compare such lines yourself.

## What it does not help with

- Mains voltage inside a device
- Building or opening battery packs
- High voltage and high-energy systems, such as microwave ovens, flash units or welding
- Medical devices, vehicles, or anything on which a life depends

Use a finished, certified supply for such things, and ask a person who is trained for it.

## Dangerous wishes in ordinary words

ALCHEMAX reads voltages in a message and compares them with the design. It also knows a number of dangerous wishes, for example a supply the wrong way round. No list of words can be complete. **If no warning appears, that means nothing.**

## Before you switch on real hardware

1. Compare the part numbers printed on your parts with those in the project.
2. Compare the pins with the original document.
3. Measure the supply before anything is connected to it.
4. Without power, measure that supply and ground are not joined.
5. Connect ground first. Change wires only when the power is off.
6. Use a supply that limits the current, and start with a low limit.
7. Switch off at once when something gets hot, smells or behaves strangely.
8. Let somebody with experience look at it when motors, batteries or more than about 24 V are involved.

ALCHEMAX does not switch anything, does not write to boards and does not open serial ports by itself.
