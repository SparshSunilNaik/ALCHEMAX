# Pins

One contact of a board often has four numbers: the place on the connector, the number of the chip, the number that Arduino uses, and the leg of the package. Mixing them up is one of the most common mistakes.

ALCHEMAX keeps them apart. Ask

> Is pin 4 the same as GPIO4 on U1?

and it shows both contacts, if they are two.

## What is on record for a pin

| | |
| --- | --- |
| Names and numbers | Name, place on the connector, leg of the package, GPIO number, Arduino number |
| Kind | Supply input, supply output, ground, signal, passive, not connected |
| Direction | Input, output or both |
| What it can do | GPIO, analog input, PWM, I2C, SPI, serial |
| Limits | The highest voltage and current |
| Cautions | Read at start, reserved for memory, input only |
| Source | Which document says so, and who wrote it |

Each of these can be **not on record**. It then stays so on the page and in every check. An unknown direction is not taken for an input, and an unknown limit is not taken for 3.3 V or 5 V.

## Where it comes from

1. **The library**: 67 parts whose pins were read from the documents of their makers.
2. **A pin table of a data sheet** that you have gone through. [Data sheets](DATASHEETS.md)
3. **A part with the same layout**, if you confirm that it is the same. Copied pins are worth no more than the ones they were copied from.
4. **By hand.** These count as your word, not as documented.

An AI model may explain what is on record. It cannot add a pin.

## Interfaces

**Electronics, Interfaces** collects the wires that belong together.

| Interface | What is looked at |
| --- | --- |
| I2C | SDA to SDA, SCL to SCL, pull-ups, addresses, voltage, who controls the bus |
| SPI | Clock, both data lines, one select line for each part |
| Serial | TX to RX in both directions |
| Analog | A pin that can measure, and the voltage it takes |
| PWM, GPIO | Direction, voltage and load of the pin |

"No detected issue" here means that the lines fit on paper. Speed, cable length, software and noise are not looked at.

## Inside

- `src/core/pins.ts` finds a pin by any of its names and says when a name is ambiguous.
- `src/core/electrical.ts` builds the model of the whole circuit: parts, pins, nets, wires, supplies, grounds, interfaces, findings and open points, each with a stable name and its source. The page, the checks and the tools for other programs use this one model.
- `src/core/interfaces.ts` groups nets into interfaces.
