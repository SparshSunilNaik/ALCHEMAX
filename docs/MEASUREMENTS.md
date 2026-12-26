# Measurement notebook

A reading is the only thing in ALCHEMAX that says something about the real world. Open the notebook under **Experiments, Measurements**, or below the table as **Readings**.

## What a reading holds

| Field | Why |
| --- | --- |
| What, value, unit | The reading itself |
| Uncertainty | How far off the instrument may be |
| Expected value and tolerance, and where they come from | To compare against a specification, a calculation, a simulation or an earlier reading |
| Instrument, method, conditions | So that someone can repeat it |
| Part, step, check | What it belongs to |
| Design version | Added by ALCHEMAX |

## The verdict

| Verdict | Meaning |
| --- | --- |
| Within tolerance | The whole uncertainty lies inside the tolerance |
| Outside tolerance | The whole uncertainty lies outside |
| Too close to tell | The tolerance limit lies within the uncertainty. Measure more exactly |
| Recorded, nothing to compare | No expected value or tolerance was given |

## Rules

- Readings are never edited or deleted. A wrong one is struck out with a reason and stays visible. A check that it had passed opens again.
- A reading from an AI client is only a note. It becomes evidence when you confirm it.
- A simulation cannot pass a check that asks for a measurement.

## Importing

Import a table with a header line. `name`, `value` and `unit` are needed. If a single line is wrong, nothing is imported, and the message names the line.

```
name,value,unit
5 V rail,5.02,V
```

## Serial output

The serial monitor listens to a port you choose. It opens the port read-only, never sends, and never starts by itself. **Opening a port can restart a board**, so disconnect motors and heaters first. You can save the log as a file. It was tested with a virtual port, not with a real board.
