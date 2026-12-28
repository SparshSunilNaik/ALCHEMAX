# Simulation

| Model | Engines |
| --- | --- |
| Resistor divider, RC timing, LED current | formula, ngspice |
| **The wired circuit of a project** | ngspice |
| Your own small circuit | ngspice |
| Button debounce, sensor sampling, serial dialogue | simplified model |

- **ngspice** is a real circuit simulator, version 45.2, included as WebAssembly. It runs in a closed process without network and without access to your files.
- **Formula** evaluates the textbook equation.
- **Simplified model** is a small teaching model. The result says so and lists what it leaves out.

## The circuit of your project

**Electronics, Simulate** takes the circuit from the wiring.

![The simulation of a circuit that was taken from the wiring](images/simulate.png)

Before anything runs, the page shows how it understood the design:

- **In the circuit**: each part with the model that stands for it and where the value comes from
- **Not in the circuit**: each part that is left out, and why
- **Missing**: values without which nothing is calculated, for example a resistor without a resistance

Nothing is replaced in silence. A supply counts as ideal, and the page says so. A chip has no model. You can let one of its pins hold a voltage or switch on and off, or count the chip as a steady load with its documented current. Both are your choice, and both are written into the result.

Buttons are open until you set them to pressed.

A circuit that crosses two separated grounds is refused, because the wiring does not say which side a load belongs to.

## Your own circuit

**Experiments, Circuits** builds a circuit by hand from up to 30 elements: resistors, capacitors, inductors, voltage sources with a step or a square wave, steady loads, diodes and LEDs, transistors, MOSFETs as plain switches, and linear regulators.

## What can be calculated

| | |
| --- | --- |
| Steady state | Voltages and currents after everything has settled |
| Over time | For example how a capacitor charges |
| Sweep | One value changes step by step |
| Frequency | How strongly a filter weakens each frequency |

## Compared with calculations by hand

| Circuit | By hand | ngspice |
| --- | --- | --- |
| 5 V over 10 kΩ and 5 kΩ | 1.6667 V | 1.6667 V |
| 100 µF over 10 kΩ, after 1 s at 5 V | 3.161 V | 3.1606 V |

More cases with independent reference values: [Evaluation](EVALUATION.md).

## Limits

- Models of diodes and transistors are typical ones, not your exact part. The MOSFETs stand for no real part.
- SPICE text cannot be pasted, because SPICE files can contain commands. ALCHEMAX writes the netlist from checked numbers and names.
- A run ends after a fixed time and with a fixed amount of data. If the simulator stops, no result is shown.
- Chips, firmware, heat, radio, noise and the layout of a board are not simulated.
- A simulation cannot pass a check that asks for a measurement, and it does not show that a circuit is safe.
