# Getting started, for people who write software

You know how to build things that run. Hardware is similar, with three differences: mistakes can destroy parts, there is no undo on the bench, and a design that "compiles" has proven very little. ALCHEMAX is built around these differences.

## Words you will meet

| Word | If you write software, think of |
| --- | --- |
| Voltage | The version of an interface. Both sides must agree, or something breaks |
| Current | Load. The supply has a maximum, and the part takes what it needs |
| Ground | The shared reference. Without it, two parts cannot understand each other |
| Rail | A service that many parts depend on, such as 5 V or 3.3 V |
| Pin | A function argument. The position matters, and some are reserved |
| Datasheet | The documentation that is really binding |
| Absolute maximum | Not a limit to aim for. It is where damage starts |
| Pull-up resistor | A default value for a line that nobody drives |

The **Guide** button explains these and more. ALCHEMAX starts in the **Guided** level, which shows the most useful instruments and sections first. **Advanced** shows everything. Both work on the same data, and warnings are never hidden.

**Not sure where something is?** Press `Cmd K` or `Ctrl K` and type what you want to do, in your own words.

## Begin with a sentence

You do not have to learn the tools first. At the bottom of the workbench there is one line. Try these, one after the other:

1. **What should I do next?**
2. **Explain the current power budget.** Then press **Explain more**.
3. Click the small display on the table and write **Explain this component**.
4. **Why does the LED need a resistor?**
5. **Add a rotary encoder.** It asks which one. Choose, and you see the design before and after. Press **Reject all**. Nothing has changed.
6. **What should I test before assembling this?**

A sentence never changes a design by itself. [NATURAL_LANGUAGE.md](NATURAL_LANGUAGE.md) lists what works and what does not.

## An hour without any hardware

1. `npm install`, then `npm start`.
2. **Workbench.** Pull the Cyberdeck apart with the Separation slider. Click a part. The inspector shows its numbers and where each comes from.
3. **Rules**, below the table. Open one of the six open questions. It says what is missing, why it matters and what to do.
4. **New project.** Describe something small, such as "a button that lights an LED on a Raspberry Pi Pico". You get a draft with parts, wiring and open questions.
5. **Break it on purpose.** In Electronics, connect a 5 V pin to a 3.3 V input and run the checks. Read the finding, then press Undo on the Workbench.
6. **Experiments, Circuits.** Open the RC filter and change the capacitor. Watch the curve.
7. **Firmware.** Set up a project and run the logic tests. They run on your computer, not on a board.

## Your first real circuit

Choose one board, one LED, one resistor and one button. Power it from USB. Leave batteries, motors and mains voltage for later.

1. **Requirements.** Write down what it should do, in one or two sentences.
2. **Parts.** Write down what you already have under **Components, What you own**. Choose exact variants. "ESP32" is a family, not a part. Two boards with that name can have different pins. If a part is not in the library, [read its documents](COMPONENT_INTELLIGENCE.md).
3. **Check.** Errors must be zero. Read each unknown and decide whether it matters.
4. **Compare what you hold with the project.** Read the printing on the parts.
5. **Assembly.** Let ALCHEMAX propose steps, and accept the ones you want. Ground comes first, power next, signals last.
6. **Look for shorts with the power off.** Measure the resistance between the supply and ground. Close to 0 Ω means stop.
7. **First power.** Watch for heat and smell. Unplug at once if anything feels wrong.
8. **Measure** the supply voltage and write it into the notebook. This is your first piece of real evidence.

## Tools worth buying first

A multimeter, a breadboard, jumper wires and a magnifier are enough to start. A supply with an adjustable current limit is the next good step, because it turns many mistakes into a reading instead of a dead part.

## How to read ALCHEMAX

| You see | It means |
| --- | --- |
| Verified spec | Someone read it in a linked document. Nobody measured it |
| Maker says, approved by you | You took it over from a page of the maker |
| On your word | You entered it, and no document was read for it |
| At least 980 mA | Some currents are unknown, so the real sum is higher |
| Assumption, Unknown | Nobody knows yet. Find out before you rely on it |
| Simulated | A model with ideal parts says so |
| Passed | A rule found nothing wrong. The circuit can still be wrong |
| Measured | You measured it. Only this is about the real world |

## When to ask a person

Ask someone with experience before you work with mains voltage, lithium batteries, motors, heaters, or anything that will run unattended. ALCHEMAX does not cover these.
