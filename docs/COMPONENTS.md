# Components

For parts that are not here, see [Component Intelligence](COMPONENT_INTELLIGENCE.md).

The catalogue holds 67 exact parts in 17 families. It includes no prices and no stock levels, because none were checked.

| Confidence | Parts | Meaning |
| --- | --- | --- |
| Official docs | 51 | The main ratings were read from manufacturer documents |
| Partial | 15 | Some values are documented, others are assumptions or unknown |
| Unverified | 1 | Identity only, no ratings (the Noctua fan) |

Each rating has its own origin, so a part marked "official docs" can still contain an unknown.

## What kind of number it is

| Shown as | Meaning |
| --- | --- |
| Recommended range | The manufacturer wants the part to run here |
| Typical, not a limit | One value for normal use. The peak can be higher |
| Damage limit | The absolute maximum. Damage may start here, so it is never a value to design for |
| Unknown | No figure was found. No rule passes because of it |

Of 335 ratings, 35 are stored as unknown. The comparison of parts shows the same labels.

Before 1.0, the ratings of the first 49 parts were read again in their documents by a separate AI research run. Of 221 entries, 204 were right and 13 were not: 12 were the wrong kind of number, such as a typical value used as a limit, and 1 had a better value. All 13 were corrected, some with limits for single pins. The other 4 could not be checked, because their documents could not be opened: the Noctua fan, both JST connectors and one Arduino UNO R3 value. The chip data for the BH1750 board could not be opened either. No person has checked the catalogue.

## Sourcing

The catalogue has no prices. Under **Sourcing** in a project you enter what a supplier quoted: price, currency, date and link. ALCHEMAX looks nothing up and converts no currency. You choose which quote counts, and you can save the list as CSV.

## Known gaps

Read these before you rely on a part.

- **No published figure was found** for: supply current of the Arduino UNO R3; output current of the 3.3 V pin on the UNO R4, the ESP32 boards and the Raspberry Pi; current per GPIO pin on the Raspberry Pi 5; current of the Raspberry Pi keyboard and the Active Cooler.
- **Arduino UNO R4**: supply current is an assumption.
- **ESP32 boards**: the supply current is the transmit peak of the Wi-Fi module, not a measured board total. The ESP32-C3-DevKitM-1 is listed as end of life. The S3 N8R8 variant is not in the current v1.1 ordering table.
- **AMS1117**: 15 V is the absolute maximum, not an operating point.
- **HUSB238 board**: 3 A is the limit you set by jumper. The product page also mentions 5 A.
- **PJ-102AH**: the centre pin is 2.0 mm. Many plugs are 2.1 or 2.5 mm.
- **Raspberry Pi Pico**: 12 mA is the strongest drive setting, not a recommended load.
- **M.2 HAT+**: signal directions were inferred from the schematic.
- **DS18B20 and MPU-6050**: figures come from Internet Archive copies of the official PDFs.
- **FS90 servo**: wire names are assumed. The stall current is 800 mA according to FEETECH and 600 mA according to Pololu. The higher one is used.
- **Touch Display 2**: current is calculated from a stated 2.4 W.
- **TXB0104**: the ratings cover the B side only.
- **Servos and gear motors**: maximum current is stall current.
- **Resistors and KEMET capacitors**: part numbers were decoded from the ordering codes.

## Adding your own part

The better way is to [let ALCHEMAX read the documents](COMPONENT_INTELLIGENCE.md), because every value then keeps its source. To type everything yourself, open Components and choose "Enter a part by hand". Your part is stored in your data folder, not in the repository. A rating marked as verified needs a link to its source.

## Checking the catalogue

```
node scripts/check-catalog.ts
```

This checks the structure of every entry, that each verified value has a source, and that pins and ratings are consistent. It does not open the links.
