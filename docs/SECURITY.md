# Security

ALCHEMAX runs on your computer for one person. It is not built to be a shared or public server.

## What it protects against

| Threat | Protection |
| --- | --- |
| Other computers on the network | The server listens on 127.0.0.1 only. No setting changes that |
| Another website in your browser | A session key in an `HttpOnly`, `SameSite=Strict` cookie, plus checks of `Origin`, `Sec-Fetch-Site` and a request marker |
| A hostile name that points to 127.0.0.1 | Requests with an unknown `Host` header are refused |
| Script inside a project, part or model answer | React escapes text, and the content policy allows no inline script, no `eval` and no outside address. Artifacts are always downloads |
| A project file from someone else | Size limits, schema validation, checksums and path checks. Its evidence is history only. Building is blocked until you trust the project |
| Paths that lead out of a project | Every path is resolved and checked, including symbolic links |
| Build tools | Programs start from a fixed list, without a shell, with limits on time and output |
| Logic tests, the Pico build and OpenSCAD | On macOS they run in a closed sandbox: everything is refused except system folders, their own folder and the program itself. No network, no other programs |
| An AI client that changes how a build runs | It cannot write build files such as `platformio.ini` or `CMakeLists.txt`. It can only propose them |
| A crafted build log | Lines are cut before they are searched, so a log cannot block the server |
| A backup from someone else | `npm run restore -- <backup> <folder> --untrusted` removes trust and AI permissions. Folder names from the database are checked |
| AI clients | A fixed list of tools, no shell tool, rate limits, permissions and a log. Everything they write is marked as an AI suggestion |
| Runaway requests | Limits on writes, jobs, windows and request size |
| Editing history | The database refuses changes to events, evidence and revisions |

## Reading pages from the web

Since 1.1 ALCHEMAX can open product pages and datasheets. Everything it reads there comes from strangers. All of it goes through one module, `src/server/research/net.ts`.

| Threat | Protection |
| --- | --- |
| A page or redirect that leads to your own computer or network | Only `https` on the normal port. Private, local, link-local and cloud metadata addresses are refused in every spelling, for each redirect again |
| A name that changes its address after the check | The connection goes to the address that was checked |
| Huge, endless or slow answers | Limits on size after unpacking, on time and on the number of requests |
| A harmful PDF or page | It is taken apart in a separate process that can read only the program itself. It cannot write, connect or start anything, and it is stopped after 60 s or above 1.2 GB of memory. Nothing that was downloaded is ever run |
| Text built to keep a pattern busy | Specifications are searched in a separate process with a time limit. Names are cut before they are compared |
| Script in a page | Only text is kept. It is shown as text, and links must start with `https` or `http` |
| Instructions to a model hidden in a page | Fixed rules read the page, not a model. A local model may only point at sentences that exist. An AI client cannot approve, save or replace anything |
| An AI client that is talked into carrying data out | It can open only addresses from the product lists, known maker pages, and links that lead to a known maker or shop and have no query. It can add documents only to its own research, until you begin to review it |
| A stranger who poses as the maker | Forums, blogs and open wikis on a maker's website do not count as the maker. A maker that also sells other brands counts as a shop, unless the product is clearly its own |
| A project file that claims checked values | Values of parts it brings along are shown as reported, never as verified |
| Your private data in a search | Only the words you type are sent, and only when that is switched on. Web and email addresses, paths, network addresses and phone numbers are removed first. A serial number looks like a part number and is not recognised |

**Components, Sources** lists the last 500 requests with site, purpose and result, and has a switch that turns all of them off. Requests carry no name, no project and no key, except the key you entered for a search service, which goes only to that service.

Keys are in `data/provider-keys.json`. Only your user account can read it. They are not in the database or in project files. `npm run backup` leaves them out.

## Hardware

ALCHEMAX has no code that flashes, erases or drives an output. The device list is read-only.

The serial monitor opens a port only when you ask, after a note about resets. The port is opened read-only, so ALCHEMAX cannot send anything. Opening a port can still restart a board, because the operating system raises the DTR line. AI clients have no tool for it.

## AI permissions

Under Intelligence you control what MCP clients may do.

| Permission | Default | Covers |
| --- | --- | --- |
| Read | always on | projects, parts, evidence |
| Suggest | on | proposals, calculations, files in the project folder |
| Run build tools | off | firmware builds, KiCad checks |

Text in projects and files is data. A model can still be misled by it, which is why its output is never treated as checked.

## Known limits

- Any program running under your user account can read `data/`, including `session-token`. ALCHEMAX does not protect you from your own account.
- Browsers send cookies to every port on the same address. Another web server that you run on 127.0.0.1 and open in the same browser could receive the session cookie. To replace the key: stop ALCHEMAX, delete `data/session-token`, start again.
- The link in the terminal contains the session key. Do not share or screenshot it.
- The sandbox exists on macOS only. Elsewhere, every compiler needs a trusted project.
- PlatformIO, Arduino CLI, ESP-IDF and KiCad run with your normal rights and may fetch packages.
- Deleting a project deletes its evidence. Event entries remain, with the project's name.
- `data/` is not encrypted.

## Review before 1.0

A second AI agent, which had not written the code, reviewed it against the threats above. It found nothing critical. It reported ten problems, and all ten are fixed. Each has a test in `test/security.test.ts` or beside the code it concerns.

| Problem | Severity |
| --- | --- |
| The build sandbox allowed everything it did not name | Medium, possibly high |
| An AI client could change build files that later run with your rights | Medium |
| A crafted linker message could block the server for hours | Medium |
| Going back to an old revision of an imported project brought its passed checks along | Medium |
| A restored backup was trusted completely | Low |
| A serial port was chosen by its position in a list | Low |
| A leftover background program could hold a job slot | Low |
| KiCad opened files from untrusted projects | Low |
| The trust prompt did not show build files, and hidden folders depended on spelling | Low |
| Without a sandbox, one compiler accepted untrusted projects | Low |

## Review before 1.1

A second AI agent attacked the web research, the project import and the new tools for AI clients, with made-up servers and hostile files. The first round found nothing critical or high. It reported five medium and six low problems, and two remarks.

The same agent then attacked the fixes twice. In the second round it found one high problem that a fix had brought in: a name lookup that failed late ended the whole program. It also found smaller gaps in other fixes, and an older reading error that turned "1 235 mA" into 235 mA. The third round confirmed that the crash and most of the rest were fixed, and named a few remaining forms of the reading error, the labels and the search words. Those were fixed after that round. Tests cover them, but the agent did not look at them again. Every problem has a test in `test/research-security.test.ts` or `test/research.test.ts`.

What stays open, on purpose: a page can state something false, and a rule cannot tell. The label "The maker" is a guess from the address, so check it for values that matter. The memory limit of the document reader is checked every fifth of a second, so a short burst can pass it, and it does not work on Windows.

| Problem | Severity |
| --- | --- |
| A small page could freeze the program for many seconds, because its text was searched in the main process | Medium |
| Forum posts on maker websites, and parts of other brands sold there, counted as the maker's word | Medium |
| Parts in an imported project arrived as verified | Medium |
| A parts list with one very long cell could freeze the program | Medium |
| An AI client could send out data by choosing among links that a hostile page offered | Medium |
| A local model could quote "5 mA" out of "1235 mA" | Low |
| Two programs adding at the same moment could give two documents one number | Low |
| Hostile product lists or search answers could hold up the program for seconds | Low |
| The process that reads documents had no memory limit | Low |
| An AI client could fill the research list or add to your own reviews | Low |
| Looking up a site name ignored the time limit | Low |

What held: every attempt to reach private addresses, redirects, changing names, packed bombs, the separate process, the checks of the local server, the page display and the storage of keys.

**No person has audited ALCHEMAX.** These reviews, like the program, were made by AI. The sandbox was tested with harmless attempts to read, write, connect and signal. Nobody tried to break out of it with real attack code.

Ollama is a separate program with its own network setting. If it listens on more than 127.0.0.1, others on your network can use your models. ALCHEMAX does not change that.

## Checks

```
npm audit
npm run scan
node scripts/scan-public.ts --history
```

The scan looks for keys, email addresses, home folder paths and device identifiers in every tracked file. With `--history` it reads all commits too.

## Reporting a problem

Use the repository's private security advisory form on GitHub, if it is enabled. Do not put secrets into a public issue.
