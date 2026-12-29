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

## The bench, since 1.5

**Experiments** has four more tabs. None of them opens a port by itself, sends anything, resets a board or flashes one.

| Tab | What it does |
| --- | --- |
| Test plans | Plans for experiments: objective, equipment, what has to be true before, steps with an expected range, when to stop, findings. You link your own readings to steps. Nothing is carried out or ticked for you |
| Telemetry | Numbers over time, as a plot with lowest, highest and mean, thresholds, notes, replay, and export as CSV or JSON |
| Devices | What your computer lists: USB devices and serial ports, read only, with what is usually true of that kind. No serial number is kept |
| Serial port | As before: it listens to a port that you choose |

### Where a number comes from

| Origin | Where it lives | Can it settle a check that asks for a measurement? |
| --- | --- | --- |
| Measured | The notebook under Measurements, with its evidence | Yes, after you confirmed it |
| Calculated, simulated, from a data sheet, estimated | "Values that nobody measured" under Test plans | No |
| Synthetic demonstration | The same list, and synthetic telemetry sessions | No, and it cannot become a reading at all |

A value of the design cannot be stored as "measured": the only way to a measured value is a reading in the notebook.

### Telemetry sessions

A session says where its lines came from, and the program decides that, not the caller:

- **Synthetic demonstration:** the virtual device. It makes up lines from a seed, and the same seed gives the same session. Its lines go through the same decoding and cleaning as lines from a real port. A session from a virtual test port counts as synthetic too.
- **Recorded:** what the serial monitor heard on a port that you opened.
- **Supplied by you:** lines that you pasted, or a saved serial log.

A line has to name its numbers, for example `temp=23.4C, hum=41%`, `v: 3.29 V` or `{"t":21.5}`. A bare number is not guessed into a channel. Every row of an exported table repeats the origin.

From a recorded or supplied session you can note the mean of a channel as a reading. It waits under Measurements until you confirm it. From a synthetic session you cannot.

Sessions are files in the folder of the project, under `lab/sessions`. At most 200 sessions with 20,000 samples each.

### In words

- "Plan a test of the 3.3 V rail" prepares a plan as a proposal. Its range of ±5 % is a starting assumption and says so.
- "What should I measure first?" answers with an order that protects the most.
- "Record 3.28 V on the 3V3 rail with my multimeter" prepares a reading for you to confirm.

### Not there

- Recording a session while the port is still open takes what was heard up to that moment, and does not go on by itself.
- The notebook knows a fixed list of units. A reading in another unit is typed by hand, with the unit in its name.
- A reading has a part, and no net of its own. The name says where it was taken.
- No instrument is read directly, and no oscilloscope file.
