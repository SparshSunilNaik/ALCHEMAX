# Where research comes from

ALCHEMAX looks for parts in several places. This page says what each one can do, what leaves your computer, and what was tried for real.

There is no built-in search of the whole web. Every general search service needs a key or a server of your own. The sources below are official, documented interfaces. ALCHEMAX does not read the result pages of search engines.

## Sources

| Source | Finds | Needs | What is sent |
|---|---|---|---|
| Your library | Parts that come with ALCHEMAX and parts you saved | Nothing | Nothing |
| Maker and shop lists | Product pages, searched in a copy on this computer | Nothing | Nothing about your search |
| A web address | One product page or datasheet you paste | Nothing | One request to that site |
| Your own files | Datasheets and saved pages | Nothing | Nothing |
| Electronics Stack Exchange | Questions and answers about parts and circuits | Nothing | The words |
| GitHub | Public drivers, libraries and board designs | Nothing | The words |
| Wikidata | Exact names, makers and official pages | Nothing | The words |
| Marginalia Search | A small independent web index | Nothing, or a free key | The words |
| Brave Search | The general web | Your key. Brave may charge for it | The words and your key |
| SearXNG | The general web | A server you trust that allows JSON | The words |

A discussion or a public project is never treated as the maker's word. Ratings still come from a document that you read and approve.

## What was tried for real

On 26 December 2026, with eight public part names such as "INA219 current sensor" and "TPS63020 buck-boost":

| Source | Answered | Found something |
|---|---|---|
| Electronics Stack Exchange | 8 of 8 | 8 of 8 |
| GitHub | 8 of 8 | 8 of 8 |
| Wikidata | 8 of 8 | 0 of 8. It helps with names of products, not with descriptions |
| Marginalia Search, shared access | 0 of 8 | 0 of 8. Its shared limit was used up |

Brave Search and SearXNG are tested with made-up answers only, because no key or server was available. They are not proven with real results.

## Limits

- Electronics Stack Exchange allows 300 searches a day for one network address. GitHub allows a few searches a minute.
- When a service says that its limit is used up, or asks for a pause, ALCHEMAX leaves it alone until the pause is over.
- An answer is kept for a week. A search from the same day uses it again and sends nothing. An older answer is shown with its date when the service does not answer.
- When one service fails, the others still answer, and the result names the one that failed.

## Your control

- Searching outside is off for each search until you ask for it. In a conversation, ALCHEMAX shows the exact words first and sends them after you press the button.
- Email addresses, web addresses, paths, network addresses, phone numbers and long codes are taken out of the words. A name or a serial number cannot be recognised for certain, so read the words before you send them.
- Projects are never sent.
- "Allow outside sources" under Components, Sources switches everything off. The library, the copied lists and your files still work.
- Every request is listed on the same page, without the words.

## Add a key or a server

1. Open Components, then Sources.
2. Choose "Add a key" for Marginalia or Brave, or "Add a server" for SearXNG.
3. Press "Try the search services". It sends one word, BME280, to every service that is set up.

Keys are kept in one file that only your account can read. Backups, exports and Git leave it out.
