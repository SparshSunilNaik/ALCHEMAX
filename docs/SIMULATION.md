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

Each run shows a plot, a table, the assumptions and an explanation. With a project selected, the result is stored as evidence with its engine and version. The random seed is an input, so a run can be repeated.

Tests compare ngspice with the formula for the divider and the RC circuit.

Not included: your own circuits as SPICE input, microcontroller emulation, thermal and mechanical simulation. A simulation cannot pass a check that asks for a measurement.
