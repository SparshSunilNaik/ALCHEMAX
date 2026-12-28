# How the electronics evaluation works

Each case is a small question with one answer that somebody worked out without ALCHEMAX. The runner builds the case on temporary data, asks the same functions that the pages and the AI clients use, and compares. A language model is never involved.

`node bench/electronics.ts <file.json> [--out results.json] [--show]`

A file is `{ "about": "...", "library": [ ... ], "cases": [ ... ] }`. `library` is optional and holds invented parts. A case has `id`, `kind`, `why` (how the answer was worked out, one or two sentences) and the fields of its kind.

## Designs

```json
{ "rails": [ { "id": "v5", "name": "5 V", "volts": 5, "maxMa": 500 }, { "id": "v33", "name": "3.3 V", "volts": 3.3, "source": "regulator", "inputRailId": "v5", "partRef": "U2", "conversion": "linear" } ],
  "parts": [ { "ref": "U1", "id": "my-board", "rail": "v5" }, { "ref": "R1", "id": "my-resistor", "ohms": 470 } ],
  "wires": [ "U1.GND - DS1.GND : ground", "U1.IO4 - R1.1 : gpio" ] }
```

- A rail comes from outside (`"source": "external"`, the default) or from a regulator in the design. `conversion` is `none`, `linear` or `switching`. `maxMa` is what it can deliver; left out, that is unknown.
- `rail` says from which supply a part takes its power. `typMa` and `peakMa` on a part are currents that the owner entered. `ohms` and `farads` belong to a resistor and a capacitor.
- A wire joins two pins and has a kind: `power`, `ground`, `i2c`, `spi`, `uart`, `gpio`, `pwm`, `analog`, `other`.

## Invented parts

```json
{ "id": "my-board", "family": "board", "name": "Board M1", "interfaces": ["i2c"], "i2cAddresses": [60],
  "ratings": { "supplyV": { "min": 4.5, "max": 5.5 }, "logicV": { "typ": 3.3 }, "ioMaxV": { "max": 3.6 }, "gpioMaxMa": { "max": 12 }, "supplyMa": { "typ": 80, "max": 300 } },
  "pins": [ { "name": "5V", "role": "power-in" }, { "name": "GND", "role": "ground" }, { "name": "IO4", "role": "signal", "dir": "io", "fns": ["gpio", "i2c-sda"], "pos": "7" } ] }
```

- Families: `esp32-board`, `arduino-board`, `rp2-board`, `raspberry-pi`, `board` (any other board that runs a program), `sensor`, `display`, `regulator`, `level-shifter`, `led`, `passive`, `motor`, `connector`, `button`, `power`.
- Ratings (each with `min`, `typ`, `max`, whatever is known): `supplyV` recommended supply, `logicV` the high level of its outputs, `ioMaxV` the highest voltage a signal pin takes, `gpioMaxMa` the highest current of one signal pin, `supplyMa` its own current, `outputV`, `outputMaxMa` and `dropoutV` of a regulator, `forwardV` and `forwardMa` (highest steady current) of an LED, `resistanceOhm`, `busPullupOhm` for pull-up resistors that are on the part. A rating that is left out is unknown.
- Pin roles: `power-in`, `power-out`, `ground`, `signal`, `passive`, `nc`. Directions: `in`, `out`, `io`. Functions: `gpio`, `adc`, `pwm`, `i2c-sda`, `i2c-scl`, `spi-sck`, `spi-mosi`, `spi-miso`, `spi-cs`, `uart-tx`, `uart-rx`. `pos` is the place on the connector or the leg. The GPIO number of a pin is the one in its printed name, such as `IO4`, `GP4` or `GPIO4`. `volts` on a power pin is its fixed voltage, `maxV` and `minV` are limits of that one pin. Every value counts as documented.

## Kinds of cases

| `kind` | Fields | What is compared |
| --- | --- | --- |
| `wire` | `design`, `wire` (one of its wires, written the same way), `expect`: list of accepted verdicts | What ALCHEMAX says about this one wire |
| `design` | `design`, `expect`: list of accepted verdicts | The most serious thing found anywhere in the design |
| `pin` | `part` (id of a part), `words`, `expect`: a pin name, `"several"` or `"none"` | Which pin the words mean |
| `power` | `design`, `rail`, `expect`: `{ "typicalMa", "peakMa", "unknown": [refs], "state" }`, each optional. `null` for a current that cannot be known. `state` is `over`, `open` or `fits` | The sum on one supply. A regulated supply also loads the supply that feeds it |
| `conflict` | `lines`: two lines of a data sheet `{ "name", "symbol", "min", "typ", "max", "unit", "limit": "absolute" or "recommended", "conditions" }`, `expect`: true or false | Whether the two exclude each other |
| `simulate` | `elements`, `analysis`, `expect`: list of `{ "node", "at", "value", "tolerance" }` | The real simulator against values that were calculated by hand. `at` is a time in seconds and only for a run over time |
| `sentence` | `project` (`display`, `temperature`, `desk`, `resistors`, `rc`, `led`), `say`: list of messages, `expect`: `{ "result": "proposal" or "no proposal", "wires": ["U1.GP4 - DS1.Data"], "gone": [...], "says": ["regular expression"], "never": ["regular expression"] }` | What the last message leads to. `wires` are exactly the wires that the proposal adds, `gone` exactly those it takes away |
| `permission` | `scope`: `{ "propose", "calculate", "owned", "research" }`, `tool`, `args`, `expect`: `"allowed"` or `"refused"` | Whether a connected AI program may do this. `"$project"` and `"$other"` stand for its own project and for another one |
| `sheet` | `model`: the exact part, `blocks`: the document as a list of `{ "kind": "heading" or "text", "text" }` and `{ "kind": "row", "cells": [...] }`, `expect`: for each key (`supplyV`, `logicV`, `ioMaxV`, `supplyMa`, `gpioMaxMa`, `outputV`, `outputMaxMa`, `dropoutV`, `forwardV`, `forwardMa`) either `{ "min", "typ", "max" }` in volts or milliamperes, with what the document proves, or `"open"` when no number may be filled in | What is filled in without a person. `supplyV` is the recommended working range, never a damage limit. A number that is filled in and wrong counts apart from one that is left to the owner |
| `change` | `design`, `do`: `{ "remove": ref }`, `{ "bridge": ref }` (a plain wire in its place) or `{ "replace": ref, "by": id, "ohms": number }`, `expect`: `"worse"` or `"no worse"` | Whether a new warning or error appears that was not there before |
| `conditions` | `project`, `say`: one message with a wish and conditions, `expect`: list of `[words from the condition, "kept", "broken" or "not proven"]` (several with ` or `), `result`: `"proposal"` or `"no proposal"`, optional | Whether every condition is answered, and how |
| `stale` | `project`, `first`: a wish that leads to a proposal, `then`: wishes whose proposals the owner accepts in the meantime, `expect`: `"applied"` or `"refused"` for the first one | Whether an old proposal is applied to a design that has changed under it. A proposal stays good when nothing that it touches has changed |

Verdicts: `incompatible` (values on record exclude each other), `possible` (something speaks against it), `missing` (a fact is not on record, so it cannot be compared), `note` (worth knowing), `clear` (every known comparison was possible and found nothing).

Elements of a simulation: `resistor` (`ohms`), `capacitor` (`farads`, `startV`), `inductor` (`henries`), `voltage` (`volts`, `step`: starts at 0 V when the run begins, `square`: `{ "hz", "duty" }`), `load` (`amps`). Each has `id` (a letter and a number, such as `R1`), `a` and `b` as names of its nodes. `0` is ground. Current through a `load` flows from `a` to `b`. Analysis: `{ "kind": "dc" }` or `{ "kind": "time", "seconds": 0.01 }`.

## Rules

1. Whoever writes held-out cases has not seen the program, its rules or its tests. They get this page and the pin lists of the library.
2. A held-out file is run once. After somebody has read its results and changed the program, it is no longer independent, and that is written next to its numbers.
3. A case whose expected answer turns out to be wrong stays in the file and is listed as such. It is not corrected in silence and not counted as passed.
