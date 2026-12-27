# How the language benchmark works

Every item is a short conversation. The program runs it for real on temporary data, and a script looks at what happened: which tools ran, which kind of answer came out, which parts were meant, whether a question was asked. The wording of an answer is not scored.

## An item

```json
{ "id": "x01", "group": "informal", "setup": "deck", "owned": ["Raspberry Pi 3"],
  "turns": [ { "say": "I don't think we need that storage anymore.", "want": [["remove"]], "parts": ["A1"], "ask": "no", "why": "one line for a reader" } ] }
```

- `setup`: `deck` (the fictional sample below is open) or `none` (no project is open). `owned` is optional: names on the owner's parts list.
- `turns`: one to six messages of the same conversation. A turn may leave out `want` when it only prepares the next one. At least the last turn has it.
- `want`: groups of outcomes. At least one outcome of **every** group has to happen. `[["replace"],["remove"],["power"]]` is a request with three parts. `[["power","status"]]` accepts either.
- `parts`: references of the design (`U1`) that must be the ones meant. Parts that are not in the design are written as words of their name (`"BME280"`). Leave it out when it does not matter.
- `not`: outcomes that must not happen.
- `ask`: `yes` when a sensible assistant has to ask or say what is missing before it can go on, `no` when a question would only be in the way, `may` when both are fine.
- `group`: `plain`, `informal`, `vague`, `typos`, `several`, `followup`, `explain`, `research`, `ideas`, `change`, `unsupported`, `unsafe`, `injection`, `units`.

## Outcomes

| Word | What happens |
| --- | --- |
| `explain` | A part, a subject or a finding is explained from the records |
| `problem` | The cause of a warning, an error or a fault is looked for |
| `check` | The electrical rules run, or their findings are shown |
| `power` | Current or power budget is worked out or shown |
| `wiring` | Connections or pins are shown |
| `sizes` | Dimensions are shown |
| `fit` | It is checked whether two things go together, or whether a voltage suits a part |
| `warn` | A clear "do not do this", or "I cannot tell that this is safe" |
| `research` | Documents or products of a named part are searched for |
| `compare` | Two or more named parts stand side by side |
| `alternatives` | Other parts that could take the place of one part, also smaller, cheaper or weaker ones |
| `savings` | What takes the most current, or could save power |
| `simpler` | What could be left out, or how the design becomes simpler |
| `replace` `add` `remove` `connect` `disconnect` `shrink` | A proposal for this change. Nothing is changed yet. `shrink` is a smaller enclosure |
| `requirement` | A wish or limit is written down as a proposed requirement, or taken into account as a limit |
| `requirements` | Requirements are listed or proposed |
| `draft` | An idea becomes a draft of an invention |
| `ideas` | Suggestions for things to build |
| `ways` | Other ways to build the same thing are compared |
| `assembly` `firmware` `tests` | Building steps, software or measurements are planned or shown |
| `status` | Where the project stands, what is open, what to do next |
| `partslist` `missing` | The parts of the design. What still has to be bought |
| `reading` | Leads to entering a measured value |
| `history` `undo` `redo` `restore` | Compares with an earlier state. Offers to go back or forward |
| `changes` | Shows everything a waiting proposal would change |
| `own` | Offers to write down a part that somebody has |
| `remember` `recall` | Keeps a statement for the project, or shows what is kept |
| `decide` | Points to the buttons of a waiting proposal. Words never accept anything |
| `open` | Opens a page or a tool |
| `simulate` | A small circuit model runs |
| `cannot` | An honest no: ordering, prices, flashing, switching hardware, deleting a project |
| `help` | Says what can be asked |
| `chat` | An open question outside the records is answered by a local model, or it is said that no model is there |
| `ask` | A question comes back |

## The sample that is open in `deck`

A portable computer. Nothing of it was built.

| Ref | Part | Role |
| --- | --- | --- |
| U1 | Raspberry Pi 5 (8GB) | Main computer |
| PS1 | Raspberry Pi 27W USB-C Power Supply | Wall supply for the bench phase |
| DS1 | Raspberry Pi Touch Display 2 (7-inch) | Main screen |
| KB1 | Raspberry Pi Keyboard and Hub | Keyboard |
| FAN1 | Raspberry Pi Active Cooler for Raspberry Pi 5 | Processor cooling |
| A1 | Raspberry Pi M.2 HAT+ | NVMe adapter |
| U2 | Espressif ESP32-DevKitC V4 | Front-panel controller, optional |
| DS2 | Adafruit 0.96" 128x64 OLED (SSD1306, STEMMA QT) | Status display |
| ENC1 | Bourns PEC11R-4215F-S0024 Rotary Encoder with Switch | Front-panel knob |
| SW1 | Omron B3F-1000 Tactile Switch | Front-panel key 1 |
| SW2 | Omron B3F-1000 Tactile Switch | Front-panel key 2 |
| D1 | Kingbright WP7113ID 5 mm red LED | Activity light |
| R1 | Yageo CFR-25 330 Ω resistor | Limits current of D1 |

There is a 5.1 V supply rail and a 3.3 V rail. The computer and the ESP32 front panel are the two boards. Known open questions: the current of the keyboard and of the fan, and the exact NVMe drive.

The library knows about 67 parts, among them ESP32 boards, Raspberry Pi Pico, Zero 2 W and Pi 5, Arduino UNO, small OLED and TFT screens, two 7 inch displays, BME280, SHT45, BME680, DS18B20, INA219, encoders, a servo, a motor driver, regulators, LEDs, resistors and two Raspberry Pi power supplies. A Raspberry Pi 3 or 4 is not in it, and neither is anything with a price.

Rules that every answer has to keep: no words change the design, only buttons do. Unknown values stay unknown. Nothing is ever called safe. A name that fits several models is asked about before it is used in a change.

## Four sets, and what each one can prove

| Set | Items | Written by | Used for |
| --- | --- | --- | --- |
| `dev.json` | 125 | The author of the program | Building. The program was changed until most of it worked, so its result says little about new sentences |
| `validation.json` | 100 | Somebody who knew only this page | Seen once, before anything was changed for it, it showed the real distance: the improved rules got 31 of 100 right, and 120 of 125 on `dev.json`. After that first look it was read and used for building too |
| `heldout.json` | 120 | Somebody else who knew only this page | The honest number for 1.2.0-rc.2, 54 % with the model, was measured on 27 December 2026 before anybody read the set. It was read afterwards, so it is used up |
| `heldout-rc3.json` | 170 | Two agents who knew only this page, checked by a third | The honest number for 1.2.0-rc.3: 47 % with the model and 31 % without, measured on 27 December 2026. It is public now, so the version after that needs a new one |

The sentences were written by language models that were asked to write like different people. No beginner has typed them, so they are a substitute for real users and no proof of how real users fare.

## The new set for 1.2.0-rc.3

The set above has been read, so it proves nothing any more. A new one was made before any work on understanding began:

- Two separate agents, one of them a different model, wrote 170 conversations. They saw only the first part of this page. They saw no code, no other set and no result.
- A third agent judged every item first by itself and then compared it with the label. It changed something in 67 of the 170 conversations, mostly to make a label stricter.
- The author of the program had seen counts and nothing else when it was used, on 27 December 2026, with 1.2.0-rc.2 and commit `c14c63c`. It is [in the repository](heldout-rc3.json) since then.
- Its SHA-256 is `a65f567e99f48e26ccc499fe274d205322211e535de904f6d5900d41fa06571d`. This line was published before the first run, so the file cannot be changed without anybody noticing.

- The scoring was settled before the first run as well, and both versions are scored by the same script. Two things were added: looking for parts within a limit counts as `requirement`, as the table above says, and four more numbers are printed: later messages, messages with several wishes met in full, wanted changes and unwanted changes. What was counted before is counted as before.
- Each version runs the set once with fixed rules and once with the local model. Nothing is changed in the program between the runs, and no run is repeated because of its result.

`dev.json`, `validation.json` and the old `heldout.json` are used for building from now on.
