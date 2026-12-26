# CYBERDECK, Prototype Zero

The starter project is there on first start. It is a normal project: change or delete anything. To add a fresh copy, use Projects.

## What it is

A self-contained computer made from documented modules. It stays on the bench and runs from a wall supply. **It has no battery on purpose.**

| Subsystem | Part |
| --- | --- |
| Computer | Raspberry Pi 5, 8 GB, with Active Cooler |
| Power | Raspberry Pi 27 W USB-C supply |
| Screen | Raspberry Pi Touch Display 2, 7 inch |
| Input | Raspberry Pi keyboard with USB hub |
| Storage | M.2 HAT+. You choose the drive |
| Front panel | ESP32-DevKitC V4, small OLED, rotary encoder, two keys, one LED with a 330 Ω resistor |

The ESP32 connects to the Pi by USB only. That keeps 5 V away from the Pi's GPIO pins.

## A walk through it

1. **Workbench.** Pull the deck apart with the separation slider and pick a part. Then switch to Architecture: the same part stays selected. Diagnostics marks the parts with open questions.
2. **Projects, Cyberdeck.** Read the concepts, requirements and risks. All of them are still yours to accept.
3. **Electronics.** Look at the wiring and run the checks. The starter gives 0 errors, 0 warnings and 6 unknowns.
4. **Firmware.** Set up a project and run the logic tests on this computer.
5. **Fabrication.** Build the enclosure model and turn it around.
6. **Experiments.** Run "Button debounce" and see why the front panel needs it.
7. **Projects, test plan.** Nothing is passed yet. The measurements need real hardware.

## The plan

| Stage | Ends when |
| --- | --- |
| A. Requirements | You have accepted or rejected each requirement and chosen a concept |
| B. Bench prototype | The Pi runs on the open bench and its supply is measured |
| C. Auxiliary controller | The front panel works alone, then beside the Pi |
| D. Mechanical prototype | Measured parts sit on an open tray |
| E. Integrated prototype | Every check passed or was skipped for a written reason |
| F. Extended validation | It ran for a day, and someone else looked at the electrical design |
| G. Future portability | You decide whether it should ever leave the bench |

No stage is closed. Only you can close one, by confirming its conditions. Stage G is a decision. It does not describe a battery.

| You are looking for | Where it is |
| --- | --- |
| Requirements, concepts, block diagram | Requirements, Architecture |
| Parts, power budget | Parts and power |
| Quotes and quantities | Sourcing. All prices are empty |
| Wiring | Electronics |
| Size, enclosure, airflow | Size, and Fabrication |
| Firmware | Firmware |
| Bench steps with readings | Assembly |
| Test list, risks, notes | Checks, Risks, Notebook |

### If your project is from 0.9

Your Cyberdeck is not changed by the update. To get the plan, open **Proposals** and choose **Plan the stages** and **Plan the assembly**, then accept what you want. Or add a fresh copy from Projects.

## The six unknowns

- The ESP32 board's 3.3 V output has no published limit here.
- The dropout voltage of its regulator is unknown.
- Totals for the main 5.1 V rail and for the Pi's USB rail are incomplete, because the current of the keyboard and the cooler is not published.
- The keyboard's supply range is unknown.
- Only a typical current is published for the small status display, so its peak is unknown.

You can settle them by measuring, or accept them on purpose.

## Using another computer in it

Select U1 on the table and choose **Replace**. You can compare the Raspberry Pi 5 with any board from the library, or with one whose documents you read first. For a Raspberry Pi 3 Model B, the official pages say that the cooler and the M.2 board cannot come along, and that the supply has the wrong plug. [The whole result](COMPONENT_INTELLIGENCE.md#what-came-out-for-the-raspberry-pi-5-and-a-raspberry-pi-3-model-b).

The Cyberdeck keeps its Raspberry Pi 5 until you accept a proposal, and undo brings it back.

## Still open

Which NVMe drive to use, peak current under your workload, temperature in a closed case, reading angle of the screen, your budget and local prices.

## Before you buy or build

Read the warnings in [HANDOVER.md](HANDOVER.md#before-you-build-anything).
