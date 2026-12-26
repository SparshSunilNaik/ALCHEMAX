# Handover

## Start and stop

```
npm install
npm start
```

Open `http://127.0.0.1:4747`. Stop with `Ctrl+C`. If the browser says that ALCHEMAX is locked, open the link printed in the terminal.

## Your first hour

1. Open **Settings** and choose how detailed the explanations should be.
2. Follow [the walk through the Cyberdeck](CYBERDECK.md).
3. Accept, change or reject its requirements. They are all still proposals.
4. In **Invention Studio**, describe something small, such as a button that lights an LED.

## Where things are

| Thing | Place |
| --- | --- |
| Your projects, evidence and settings | `data/` |
| Session key | `data/session-token` |
| Component catalogue | `catalog/` |
| Electrical rules | `src/core/checks.ts` |
| Tools for AI clients | `src/mcp/tools.ts` |
| Cyberdeck starter | `starters/cyberdeck.ts` |

**Back up:** stop ALCHEMAX and copy `data/`. **Start over:** stop it and move `data/` somewhere else.

## Common problems

| Problem | What to do |
| --- | --- |
| "Port 4747 is in use" | ALCHEMAX may already be running. Open the address, or set `ALCHEMAX_PORT` |
| "ALCHEMAX is locked" | Open the link from the terminal once in this browser |
| A tool is missing after you installed it | Settings, then "Look again". Restart ALCHEMAX if it was added to `PATH` |
| "This data was written by a newer ALCHEMAX" | Update the program. Your data is unchanged |
| An AI client finds no tools | Start it inside the ALCHEMAX folder, or use the full path to `src/mcp/server.ts` |

## Before you build anything

- **No design made here has been built or measured.** That includes the Cyberdeck.
- Do not add a battery to Prototype Zero. A lithium battery needs a protected pack, a suitable charger, a fuse and an experienced reviewer.
- Do not open mains equipment. Use an approved supply.
- Never connect 5 V to a GPIO pin of a Raspberry Pi or an ESP32.
- Unplug everything before you touch a display or PCIe ribbon cable.
- Before first power: with the supply unplugged, check that 5 V and ground are not shorted. Then use a current-limited supply if you can.
- Compare each part in your hand with its datasheet. Boards with the same name can have different pins.
- Do not run a motor, servo or fan from a GPIO pin.
- Five values in the Cyberdeck are unknown. See [CYBERDECK.md](CYBERDECK.md#the-five-unknowns).

## Decisions made for you

- Dark theme only
- Data in the program folder, ignored by git
- AI clients may make suggestions, but may not run build tools
- No prices in the catalogue, because none were checked
- The Cyberdeck starts without a battery, and its front panel uses USB only
- The front panel uses an ESP32-DevKitC V4
- Schematics are written in KiCad format, but board layout stays in KiCad
- The public showcase was postponed

## Before 1.0

See [ROADMAP.md](ROADMAP.md) and [RELEASE_READINESS.md](RELEASE_READINESS.md).
