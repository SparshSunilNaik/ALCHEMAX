# The Electronics page

One page for the circuit of a project: what is connected, what the documents say about it, how much power it needs, and what a simulator calculates. You can use it by writing sentences, by clicking, or both.

New to this? Start with [your first circuit](FIRST_CIRCUIT.md).

![The Electronics page with a controller, a display and a sensor](images/electronics.png)

## What is where

| Place | What it is for |
| --- | --- |
| The five steps at the top | Where this project stands, from the idea to the simulation |
| The line below | Ask about this circuit, or say what to change |
| **Diagram** | The drawing. Click a part, a pin or a wire |
| **Connection table** | The same wires as a list. Everything can be done here with the keyboard alone |
| **Interfaces** | I2C, SPI, serial and other groups of wires, and which lines are missing. [Pins](PINS.md) |
| **Power** | What each supply has to deliver. [Power](POWER.md) |
| **Simulate** | The wired circuit in ngspice. [Simulation](SIMULATION.md) |
| **Compare revisions** | What changed between two versions |
| **Assembly instructions** | The same wires in the order in which to connect them |
| **Understand this circuit** | Short explanations that use the values of your design |

## Two ways to change it

**With words.** "Add a temperature sensor", "Connect GP4 of U1 to SDA of S1". ALCHEMAX prepares a proposal.

**With the mouse or the keyboard.** [Drawing wires](WIRING.md) collects your changes under **Your drawing**.

Both end in the same place: a proposal that shows what would be better or worse. The design changes only when you accept it. Undo takes it back.

## What a line means

A line says that two pins are meant to be joined. It does not say that they fit. For that there are five verdicts, each with its own sign and words, so that colour is never the only difference:

1. **Confirmed incompatibility.** A documented limit is broken.
2. **Potential incompatibility.** Something speaks against it, or one of the values is only assumed.
3. **Missing evidence.** A fact is not on record, so nobody can compare.
4. **Informational.** Nothing against it, and something worth knowing.
5. **No detected issue within the implemented checks.** All needed facts were there, and no rule objected. This is no statement about safety.

[All 37 rules](ELECTRICAL_RULES.md), with what each of them cannot see.

## One model behind every view

The design holds only what somebody decided: parts, wires, supplies and notes. Everything else is worked out from it and the library, each time, by one piece of code (`src/core/electrical.ts`):

| In the model | For example |
| --- | --- |
| Parts and limits | The highest voltage of a signal pin, marked as damage limit or as working range |
| Pins | Connected, free, reserved, or not on record |
| Nets, supplies and grounds | Which pins are joined, what feeds them, and which parts share a ground |
| Interfaces | The two lines of an I2C bus with everything on it |
| Findings and gaps | Each with the rule, the wires, and the document it rests on |

The diagram, the table, the checks, the conversation and AI programs read this model. So they cannot say different things about the same wire. Every name in it stays the same as long as the thing it names is there, and each revision has a model of its own.

## The drawing is no circuit board

The page shows this as **drawing only**. The place of a part has no meaning, and distances have none either. A layout for a real board, with sizes and tracks, is not part of ALCHEMAX.

## Examples

**Projects, Learn with an example** has six invented projects: a resistor network, a capacitor that charges, an LED indicator, a controller with a display, a temperature monitor and a desk console. Add as many as you like. Each is a project of its own, and deleting it changes nothing else.

## For other programs

The same model is available to AI clients over MCP. Two new tools read the circuit and its interfaces, and others simulate it and prepare wires. None can accept anything. [Tools](TOOLS.md)
