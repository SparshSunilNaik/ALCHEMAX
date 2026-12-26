# Simulation

| Model | Engines |
| --- | --- |
| Resistor divider | formula, ngspice |
| RC timing | formula, ngspice |
| LED current | formula, ngspice |
| Button debounce | simplified model |
| Sensor sampling | simplified model |
| Serial command dialogue | simplified model |

- **Formula** evaluates the textbook equation.
- **ngspice** is a real circuit simulator, version 45.2, included as WebAssembly. It runs in a child process that can read only the program's own files.
- **Simplified model** is a small teaching model. The result says so and lists what it leaves out.

## Your own circuit

Under **Experiments, Circuits** you build a small circuit from resistors, capacitors, DC sources, constant loads and typical diodes. ngspice solves it as a steady state, over time, or while one value is swept. Node 0 is ground.

- ALCHEMAX writes the netlist from checked numbers and names. You cannot paste SPICE text, because SPICE files can contain commands.
- Parts are ideal. Diodes are typical models, not the exact part you own.
- A circuit without ground, with a floating node or with shorted sources is refused with a reason.
- A circuit can be saved with the project. It is not taken from the wiring graph.

## Results

Each run shows a plot, a table, the assumptions and an explanation. With a project selected, the result is stored as evidence with its engine and version. The random seed is an input, so a run can be repeated.

Tests compare ngspice with the formula for the divider and the RC circuit, and own circuits with hand calculations.

Not included: SPICE text as input, transistors and chips, microcontroller emulation, thermal and mechanical simulation. A simulation cannot pass a check that asks for a measurement.
