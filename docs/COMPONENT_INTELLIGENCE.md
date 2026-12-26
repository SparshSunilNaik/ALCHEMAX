# Component Intelligence

The library holds 67 parts. Your project may need another one. This page explains how a part gets from a name in your head into a design, and how to replace one part with another.

The short version: **search, read, check, save, compare, decide.** ALCHEMAX does the reading and the calculating. You do the checking and the deciding.

## Search

Type a name under **Components**, or press `Cmd K` / `Ctrl K` and say what you want. "I own a Raspberry Pi 3. Can I use it instead of the Pi 5?" starts the whole path and shows on top which step comes next.

When a name fits several models, ALCHEMAX asks which one you have and tells you how to see it on the board. If you do not know, it stays open. It is never guessed.

| Source | Works without a key | What leaves your computer |
| --- | --- | --- |
| Your library | Yes, also offline | Nothing |
| Product lists of 14 makers, shops and registries | Yes, offline once copied | Nothing about your search. The lists are downloaded every two weeks at most |
| A web address you paste | Yes | One request to that site |
| A PDF or saved page from your disk | Yes, also offline | Nothing |
| Wikidata | Yes | The words you type |
| Marginalia Search | Hardly. Its shared access is mostly used up, and on 26 December 2026 it answered none of 8 test searches | The words you type |
| Brave Search | No, it needs your own key and may cost money | The words you type, with your key |
| SearXNG | No, it needs the address of a server you trust | The words you type |

**What this means in practice.** Boards and modules from Raspberry Pi, Espressif, Arduino, SparkFun, Seeed Studio, Waveshare, M5Stack, LILYGO, BeagleBoard, Radxa and the listed shops are found without any key. For a bare chip or a small maker, general web search is not dependable without a key of your own. Find the page in your browser and paste its address. So the goal of finding any part by keyword is not fully reached yet. Brave and SearXNG were only tested with made-up answers, because no key was available.

Project names, notes and designs are never part of a search. Addresses, email addresses, paths and long codes are removed from the words before they are sent. **Components, Sources** switches everything outside off, and lists every request that was made.

### Setting up a key

Open **Components, Sources**, choose the service and paste the key. It is stored in `data/provider-keys.json`, readable by your user account only. It is not in the database, not in project files and not in git.

The first search copies the product lists and can take up to a minute. Later ones answer at once.

## Read

**Read this page** opens one page or datasheet. Fixed rules look for specifications in tables, lists and sentences. No model is involved. Links to datasheets on the page are offered, and you choose which to open.

A search result is only an address. Reading it gives you statements, and a statement is not yet a specification.

## Check

Each statement shows its value, the exact words, the page or table, the document, who published it and how it was found.

| You see | It means |
| --- | --- |
| The maker, a shop, somebody else | Who wrote the page. A maker's website counts as the maker only for its own products. If the guess is wrong, change it under Documents |
| Contradiction | Two documents say different things. You choose one, and the other is kept as a note |
| Damage limit | An absolute maximum. It is never turned into an operating value |
| Recommended supply | What the power supply should deliver. It is never used as the current the part draws |
| Missing | No document says it. It stays unknown, and rules that need it stay open |
| Pointed at by a local model | The quote stands in the document. Whether it means what the model thinks is for you to see. In a real run, `qwen3:4b` read a supply voltage as a logic voltage as well |

Approve, change or reject each one. **Approve the clear statements** takes only statements without a contradiction. Then confirm that this is exactly your part and save it.

| Origin after saving | When |
| --- | --- |
| Maker says, approved by you | You approved it, and it stands on the maker's own page. Nobody measured it |
| Reported | You approved it, and somebody else says it |
| On your word | You changed or typed it, or it came from a file on your disk |

Pins need care: they are taken over from a similar part in the library or typed in, never read from a picture.

**Later.** "Check for newer copies" reads the documents again and shows what changed. Your approved values stay until you decide. Earlier versions of a part are kept.

## Compare and replace

Select a part, then **Replace**. You see every consequence before anything happens:

- wires that find the same pin, wires that must be planned again, and functions that are lost
- supply voltage, current, load on each rail, add-ons, connectors and size
- firmware, steps, measurements and passed checks that belonged to the old part
- everything that is unknown

Each line says that something cannot come along, has to be changed, is unknown, has to be checked on the real part, differs or stays. There is no "compatible" and no score. The comparison becomes a **proposal**, and only what you accept changes the design. Undo works. After that, load, limits, heat, cost, size and checks are calculated again. Entered and measured values stay, and old results are marked as old.

### What came out for the Raspberry Pi 5 and a Raspberry Pi 3 Model B

This was a real run on 26 December 2026 on a throwaway copy of the Cyberdeck, with the official pages of Raspberry Pi. The owner's project was not touched, and whether their board is a Model B is not known.

| Subject | Result |
| --- | --- |
| Statements read | 28, from two official pages |
| Contradiction | The product page recommends a 2.1 A supply, the documentation 2.5 A. It had to be decided |
| Cannot come along | 2: the Active Cooler and the M.2 board for the NVMe drive |
| Needs work | 3, among them the micro USB supply |
| Unknown | 5. To check on the real part: 6. Other differences: 18. Stays: 7 |
| Typical load on the 5 V supply | At least 1.68 A becomes at least 0.98 A. The peak cannot be judged |
| Limit for all USB devices together | 1.6 A becomes 1.2 A |

These are calculations from documents. No board was connected.

## What you own

**Components, What you own** keeps exact model or "not settled yet", quantity, condition, place, price, documents and readings. Parts can be set aside for a project, so the same board is not planned twice. A project then shows what is missing and what could stand in. "Perhaps" is not a yes.

Lists can be imported and exported as CSV. Places and prices stay on your computer, and AI clients never see them.

## Start a project

**New project** asks what you want to build, what you have, what must not change and which limits apply. Each question can be skipped. The draft names what it did not understand, and says why it suggests a board.

The project page then says what is settled and what comes next. There is no percentage, because nothing honest could be calculated.

## Limits

- Tables in scanned PDFs, drawings and pinout pictures are not read.
- The rules understand English best.
- Some sites refuse programs. Save the page and open the file.
- Mounting holes and connector positions are mostly unknown, so check them on the part.
- Who published a page is worked out from its address, its title and its brand. A maker's site that hosts another maker's datasheet without saying so can be taken for the maker.
- Copies of read documents are kept for you only, up to 80 documents or 250 MB. The oldest are removed, while the values and quotes stay.

Protection against hostile pages is described in [Security](SECURITY.md).
