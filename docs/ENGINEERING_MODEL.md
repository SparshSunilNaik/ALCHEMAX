# Engineering model

## Where a claim comes from

Every requirement, rating, rail and risk carries its origin.

| Label | Meaning |
| --- | --- |
| Verified spec | Read from a manufacturer or engineering document that is linked. Nobody measured it. For a part that you took over from documents, this reads "Maker says, approved by you" |
| Your requirement | You stated it. On a part this reads "On your word", because no document was read for it |
| Calculated | Computed from other values in the project |
| Assumption | A default or rule of thumb |
| AI suggestion | Written by a language model and checked by nobody |
| Unknown | Not established yet |

An AI client cannot store anything as verified. Whatever it writes becomes an AI suggestion that waits for you.

## What a piece of evidence proves

| Label | What happened |
| --- | --- |
| Calculated | A formula was evaluated |
| Rule check | Stored design data was compared with rules |
| Simplified model | A small model written for ALCHEMAX ran |
| Circuit simulator | ngspice ran on an idealised circuit |
| Geometry export | A solid model was computed |
| Engineering tool | An outside tool ran, and this is its report |
| Host test | Code ran on this computer, not on the board |
| Measured | A person measured real hardware |

A check in the test plan can be passed only by evidence of a fitting kind. A measurement needs a measurement. A simulation never settles it.

A reading is compared with what you expected, including its uncertainty. See [MEASUREMENTS.md](MEASUREMENTS.md).

## Who may change what

| | You | Rules | AI client or model |
| --- | --- | --- | --- |
| Change the design | Yes | Propose | Add suggestions, or propose |
| Accept a proposal or requirement | Yes | No | No |
| Finish an assembly step or a stage | Yes | No | No |
| Take a reading | Yes | No | Only a note, until you confirm it |
| Delete evidence or readings | No | No | No |

## Limits

A rating is marked as a recommended range, a typical value or a damage limit. Single pins can have limits of their own. A damage limit is never treated as a value to design for.

## Stages

Idea, requirements, architecture, design, validation, assembly, testing, revision. You can move forwards and back. Sealing a revision stores a snapshot you can restore.

A project can also have stages of its own, such as "Bench prototype", each with conditions that you confirm.

## Power budget

For each rail, ALCHEMAX adds typical and peak current of every part on it.

- Load that arrives through a regulator is passed on to the rail that feeds it. A linear regulator draws the same current. A switching regulator is calculated from its efficiency, or 85 % when none is known. That is an assumption: it can show an overload, and never that the supply is strong enough.
- Typical load should stay under 80 % of the source rating.
- If one part has no known current, the total is labelled incomplete. A missing number is never counted as zero.

## Electrical rules

Twenty-nine rules run over the parts and connections. Each finding shows its inputs, their origin, the calculation, the assumptions, why it matters, what to do and what the rule cannot see. Parts you rejected count as not fitted.

| Area | Rules |
| --- | --- |
| Parts and pins | exact part chosen, pin exists, pin used twice, boot and reserved pins, signal direction, connector pinout |
| Power | supply range, shorted nets, one source per supply net, rail current, power pins connected, common ground |
| Regulators | output voltage, headroom, heat |
| Signals | logic levels, voltage through resistors, analog and digital, I2C addresses, I2C pull-ups, I2C line order, SPI chip select, UART crossover |
| Loads and small parts | GPIO load, LED series resistor, LED current, polarity, pressed switches, resistor heat |

A finding is an error, a warning, an unknown or a note.

### What became of each rule

A list without errors proves little by itself. The report therefore also says what happened to every rule.

| Result | Meaning |
| --- | --- |
| Error, Warning | The rule found something |
| Unknown | A figure is missing, so the rule could not decide |
| Not checked | The rule applies, but could not look at one or more parts |
| Passed | Everything it applies to was compared, and nothing was wrong |
| Nothing to check | The design has nothing for this rule |

"Passed" never means that a circuit is safe. An empty project passes no rule. When a pass rests on an assumed rating, the report names the part.

### What the rules cannot see

- Wire gauge, connector ratings, contact resistance and voltage drop along a cable
- Inrush current, ripple, stability, electromagnetic noise and signal integrity
- Batteries, chargers, mains voltage and anything above the listed ratings
- Mistakes in the physical build
- Parts without documented pins or ratings

A clean report means that no rule was broken. It does not mean that the circuit is safe.
