# Where research comes from

ALCHEMAX looks for parts in several places. This page says what each one can do, what leaves your computer, and what was tried for real.

There is no built-in search of the whole web, and Components, Sources says so. This was looked at again on 26 December 2026: the general search services that exist need an account and a key, some keep what you send, and reading the result pages of a search engine is not allowed. The sources below are official, documented interfaces. ALCHEMAX does not read the result pages of search engines.

## Sources

| Source | Finds | Needs | What is sent |
|---|---|---|---|
| Your library | Parts that come with ALCHEMAX and parts you saved | Nothing | Nothing |
| Maker and shop lists | Product pages, searched in a copy on this computer | Nothing | Nothing about your search |
| KiCad symbol library, one of the lists | About 14,500 exact part names with the address of the datasheet, mostly on the maker's own site | Nothing | Nothing about your search. One download of 3 MB every two weeks |
| A web address | One product page or datasheet you paste | Nothing | One request to that site |
| Your own files | Datasheets and saved pages | Nothing | Nothing |
| Electronics Stack Exchange | Questions and answers about parts and circuits | Nothing | The words |
| GitHub | Public drivers, libraries and board designs | Nothing | The words |
| Wikidata | Exact names, makers and official pages | Nothing | The words |
| Marginalia Search | A small independent web index | Nothing, or a free key | The words |
| Brave Search | The general web | Your key. Brave may charge for it | The words and your key |
| SearXNG | The general web | A server you trust that allows JSON | The words |

A discussion or a public project is never treated as the maker's word. Ratings still come from a document that you read and approve.

## Quotes that an AI program hands in

A program with its own web search, such as Claude Code or Codex, can find a document that the sources above do not find. When you hand it a task with **Look up parts**, it can hand in what it read: the exact model, the address, the title, the words themselves and the day.

| State | What it means |
|---|---|
| Not checked | A claim. Nobody has opened the source |
| The words are there | ALCHEMAX opened the source itself and saw the same words. The number beside it was read out of them by fixed rules |
| The words are not there | It opened the source, and the words are not in it as quoted. That can also mean that the program copied badly |
| The source did not open | Nothing is known |

- ALCHEMAX opens a source by itself only when its address is on one of the copied lists of makers and shops. Any other address waits until you press **Open the source and check**. An address can carry words out of a project, so you see it in full first.
- Even when the words are there, it is no specification. **Review this document** takes it into the usual review, where you approve each value.
- A name that fits several models, such as "Raspberry Pi 3", is refused.
- What was handed in cannot be changed afterwards. You can delete it. It is not part of an exported project.

**This does not replace a general web search.** It depends on a program with its own search and on your plan there. No such search has been tried from here, because that would have used your plan. The way was tested with a stand-in for the program and made-up pages.

## What was tried for real

On 26 December 2026, with eight public part names such as "INA219 current sensor" and "TPS63020 buck-boost":

| Source | Answered | Found something |
|---|---|---|
| Electronics Stack Exchange | 8 of 8 | 8 of 8 |
| GitHub | 8 of 8 | 8 of 8 |
| Wikidata | 8 of 8 | 0 of 8. It helps with names of products, not with descriptions |
| Marginalia Search, shared access | 0 of 8 | 0 of 8. Its shared limit was used up |

Brave Search and SearXNG are tested with made-up answers only, because no key or server was available. They are not proven with real results.

**A second look, with 25 questions.** Each one was a real part, and one was a made-up name that must find nothing. "Right" means that the product itself is among the first three results. This was written down before the first run.

| | First run | After repairs |
| --- | --- | --- |
| Right | 22 of 25 | 22 of 25 |
| With a page of the maker | 15 | 15 |
| First question, which fetches the product lists | 24.7 s | 19.6 s |
| Later questions, half of them faster than | 626 ms | 117 ms |
| Real pages read into statements with their source | 6 of 6 | 6 of 6 |

The three misses are the same: Raspberry Pi Pico WH, where only the page of the plain Pico came up, the TPS63020 and the PEC11R encoder. Stack Exchange, GitHub and Wikidata answered 7 questions each and then asked for a pause, which was kept. The free search of the whole web answered none. **So there is no search of the whole web without a key**, and the product lists are not called one. [Every question and answer](../bench/results/research-live.json)

## Limits

- Electronics Stack Exchange allows 300 searches a day for one network address. GitHub allows a few searches a minute.
- When a service says that its limit is used up, or asks for a pause, ALCHEMAX leaves it alone until the pause is over.
- An answer is kept for a week. A search from the same day uses it again and sends nothing. An older answer is shown with its date when the service does not answer.
- When one service fails, the others still answer, and the result names the one that failed.

## Your control

- Searching outside is off for each search until you ask for it. In a conversation, ALCHEMAX shows the exact words first, together with the services that would receive them. **You can change the words.** They go out after you press the button.
- Words that contain the name of one of your projects are refused, also on the parts page. A name that says nothing about you, such as "Clock" or "ESP32 display", is no obstacle.
- Each answer says how far the source reaches, and whether it was asked just now or a stored answer was used.
- Email addresses, web addresses, paths, network addresses, phone numbers and long codes are taken out of the words. A name or a serial number cannot be recognised for certain, so read the words before you send them.
- Projects are never sent.
- "Allow outside sources" under Components, Sources switches everything off. The library, the copied lists and your files still work.
- Every request is listed on the same page, without the words.

## Add a key or a server

1. Open Components, then Sources.
2. Choose "Add a key" for Marginalia or Brave, or "Add a server" for SearXNG.
3. Press "Try the search services". It sends one word, BME280, to every service that is set up.

Keys are kept in one file that only your account can read. Backups, exports and Git leave it out.

## About the KiCad list

ALCHEMAX downloads the archive that the KiCad project keeps on GitHub, and reads only names, descriptions and datasheet addresses. The copy is from 2021, so an address may have moved, and new parts are missing. KiCad's current library is on GitLab, which asks programs not to read its files, so it is not used. The data is licensed CC BY-SA 4.0 by the KiCad project. It stays in the cache on your computer and is not part of this repository.
