# Power

**Electronics, Power** shows every supply with what hangs on it.

![The supplies of an example, with unknown currents named](images/power.png)

## What is added up

- **Documented currents.** Typical and highest value of each part, times its number.
- **Currents that you entered** for a part.
- **Resistors and lights that hang straight on a supply.** Their current is calculated from the wiring as one circuit, with parallel ways, forward voltages and pressed buttons.
- **What the pins of a part give away.** A light, a motor driver or another part on an output pin takes its current from the supply of that part. It has a line of its own.
- **What hangs behind a regulator or a board.** All of it comes through the supply in front, also when nobody added the second supply to the list. A linear one passes its current on. A switching one is calculated with its efficiency, which is marked as an assumption when no value is on record.

## What the result says

| | |
| --- | --- |
| **Not enough** | The known loads alone need more than the supply can give |
| **Cannot be judged** | A current or the limit of the supply is not on record |
| **Fits on paper** | Everything is known, and the sum stays below the limit |

ALCHEMAX never calls a supply sufficient while a load is unknown. It then says "at least" and names the parts.

## Voltages

- A supply has a usual voltage and a highest one. A full lithium battery has 4.2 V and not 3.7 V. The highest value decides.
- Voltages are followed through fuses, switches and resistors, not only along one wire.
- Two supplies on the same wire are a confirmed problem, also when a fuse or a button is between them.
- Current that flows from one supply into another is calculated and reported.
- Grounds of a separated ("isolated") supply are not taken for joined.

## What is not looked at

- What wires, fuses, switches and connectors can carry. A button that is made for 50 mA gets no warning when a motor hangs behind it
- The current in the first moment after switching on
- Voltage lost in long or thin wires
- Heat, except for linear regulators and resistors with known ratings. For a regulator it is calculated with and without a list of supplies
- Whether a battery is healthy, or how long it lasts
- Mains voltage. ALCHEMAX gives no instructions for it

A power plan is no approval to switch something on. [What to measure first](SAFETY.md)
