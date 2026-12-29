# Assembly guide

Open it from the project under **Assembly**, or below the table on the Workbench. Selecting a step can highlight its parts on the table.

## What a step holds

Purpose, parts, tools, connections with their pins, a warning, the readings to take, what you should see, and conditions to confirm. Most fields are optional.

A step can wait for others. ALCHEMAX refuses a plan in which steps wait for each other.

## Where steps come from

- You write them.
- **Propose steps** works them out from the parts and the wiring: power off, compare the parts, ground, supplies, signals, look for shorts, first power. They arrive as a proposal, and you accept them one by one.
- An AI client can propose steps. They are marked as AI suggestions.

## Who finishes a step

Only you. A step is done when you confirm each of its conditions. An AI client, a rule or a passed test cannot do it, and ALCHEMAX never assumes that you did something on the bench.

## The bench log

Started, done, opened again, went wrong, observation, paused, resumed. Each entry has a time and the version of the design. Entries cannot be changed or deleted, so a mistake stays visible, and so does its correction.

Undo changes the plan, not the log. A step you finished stays finished.

## What it does not do

It does not cover mains voltage, home-made battery packs or high-energy systems. It cannot see your bench. A plan made by rules knows only the wiring in the project, so a wrong drawing gives a wrong plan.

## The order of assembly

From 1.7 the **Fabrication** page has a tab **Assembly order**. It builds the steps for mounting, wiring, openings, first power and closing the lid from the design, with a reason for every dependency, and it refuses to move a step to a place where the order would contradict itself. The step for first power lists what nobody has verified and never calls the design safe. [How it works](FABRICATION.md#order-of-assembly)
