# Security

ALCHEMAX runs on your computer for one person. It is not built to be a shared or public server.

## What it protects against

| Threat | Protection |
| --- | --- |
| Other computers on the network | The server listens on 127.0.0.1 only. No setting changes that |
| Another website in your browser | A session key in an `HttpOnly`, `SameSite=Strict` cookie, plus checks of `Origin`, `Sec-Fetch-Site` and a request marker |
| A hostile name that points to 127.0.0.1 | Requests with an unknown `Host` header are refused |
| Script inside a project, part or model answer | React escapes text, and the content policy allows no inline script, no `eval` and no outside address. Artifacts are always downloads |
| A project file from someone else | Size limits, schema validation, checksums and path checks. Its evidence is history only, and "verified" in it becomes "reported". Building is blocked until you trust the project |
| Paths that lead out of a project | Every path is resolved and checked, including symbolic links |
| Build tools | Programs start from a fixed list, without a shell, with limits on time and output. What they started ends with them |
| Logic tests, the Pico build and OpenSCAD | On macOS they run in a closed sandbox: everything is refused except system folders, their own folder and the program itself. No network. A logic test cannot start other programs either |
| An AI client that changes how a build runs | It cannot write build files such as `platformio.ini` or `CMakeLists.txt`. It can only propose them |
| A crafted build log | Lines are cut before they are searched, so a log cannot block the server |
| A backup from someone else | `npm run restore -- <backup> <folder> --untrusted` removes trust and AI permissions. A database with a table, view or trigger that ALCHEMAX did not make is refused. Folder names from the database are checked |
| AI clients | A fixed list of tools, no shell tool, rate limits, permissions and a log. Everything they write is marked as an AI suggestion |
| A circuit from someone else | Names and numbers are checked before a circuit reaches the simulator, and models from outside are never loaded. ngspice runs in a closed process without files, network or other programs, with limits on time and memory |
| A document that wants to give orders | Its text is data. Values and pins from it wait for your decision, one by one |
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

**What "suggest" means.** The newer tools end in a proposal, which changes nothing until you accept it. Six older ones write into the design at once: `requirements_update`, `component_add_to_project`, `datasheet_reference_add`, `wiring_connect`, `enclosure_generate` and `test_plan_generate`. What they write is marked as made by an AI and as not approved, the electrical rules look at it like at everything else, and you can delete it. They do not work inside a task that you hand to another program. They stay as they are, because connected programs rely on them. Turn "suggest" off if you want none of it.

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

## Review before 1.2

A separate AI agent attacked the conversation: sentences, answers of a model, buttons, proposals, imported projects and the web search. It wrote about 40 small programs for that, in three rounds. The first round found nothing critical, one high, five medium and four low problems.

The second round attacked the fixes and found three high and six medium problems in them: the step for the first power-up kept an old voltage, "4 700 ohm" and "3V3" were read wrongly, and a part without a known highest voltage was said to fit 240 V. The third round found nothing critical or high, and three medium problems: values given to the wrong input of a simulation, a second voltage in the question that was passed over, and an added supply that the first power-up did not measure.

All of these are fixed, and most of the low ones. What could not be read for certain now leads to a question and to no result. `test/review-12.test.ts` replays them. The last fixes were tested, but not attacked again.

| Problem in the first round | Severity |
| --- | --- |
| A proposed pin file or assembly step could be accepted after a wire had moved, with the old pin in it | High |
| A replacement could be accepted after the voltage of its rail or the library record of the part had changed | Medium |
| "Is it safe to connect the ESP32 to 12 V?" was answered about another part whose name contains "safe" | Medium |
| "1,000 ohm" was simulated as 1 ohm, and "€1,000" became €1 | Medium |
| Pins that a model had suggested were called documented in a proposal | Medium |
| A name in an imported project could put a line into the memory as if you had said it | Medium |
| Answers of a model stayed in the task record after the conversation was deleted, and questions stood in titles of the log | Low |
| A model could send you to a page that does not exist | Low |
| Thicker walls did not make an enclosure proposal out of date | Low |
| Rejected requirements were counted | Low |

What stays as it is: a proposal belongs to the project and not to the conversation. The words of a requirement you dictated stay in the proposal, also when you reject it, and go along when you export the project or let an AI client read it.

Small gaps that stay open: a check that names a part only in words, such as "the supply of the status display", does not go out of date with its rail. Reading a sentence by rules has limits, so a new way of writing a number or a voltage can still be misunderstood. Every simulation says which values it used. Read them.

What held: no sentence, model answer or made-up button changed a design. No plan could use a tool outside its list or reach another project. Messages of thousands of characters did not hold up the program. The checks of the local server and the storage of keys held too.

Not covered: the agent never used a real browser, and it tried the limit of four requests at the same time only by reading the code.

## Review before 1.2.0-rc.2

Two separate AI agents attacked the program again. One took the way from a sentence to a changed record. The other took everything that touches the outside: search, web pages, backups, project files, AI clients and started programs. They wrote their own small programs with made-up services. Nobody reviewed this by hand.

They found nothing critical, seven high, fifteen medium and twenty low problems. One was found by both. No sentence, model answer or made-up button changed a design.

| Problem | Severity |
| --- | --- |
| The parts page said that Wikidata and Marginalia receive the words of a search. GitHub and Stack Exchange received them too | High |
| A backup with hidden rules in its database could keep trust and AI permissions although `--untrusted` was used | High |
| "I want a lamp that runs on 230 V" gave a draft and no warning | High |
| "I wouldn't remove the fan" prepared the removal of the fan | High |
| "Remove the fan but not the encoder" prepared the removal of both | High |
| "Replace R1 with a 10 ohm resistor" offered 10 kΩ, because only the number was compared | High |
| Of eight named parts only six were removed, and nothing said so. The same held for many wishes in one message | High |
| The services named on a search card could differ from the ones that got the words | Medium |
| The name of a project could go out when it was short or held signs such as quotes | Medium |
| An error of a search service was kept for a day as "knows nothing", and answers of one server were shown for another | Medium |
| After a restore, git saw the folder with the old data, keys included | Medium |
| The copy before a database upgrade could be damaged while another program was reading | Medium |
| Programs that were started could leave others running | Medium |
| "Verified" in a project file from somebody else stayed "verified" | Medium |
| "I want a clock but not with an ESP32" drafted one with an ESP32, and a voltage in an idea was dropped | Medium |
| Limits such as "under 1/4 inch", "1,000 mA" and "30 cm x 10 cm x 3 cm" were misread | Medium |
| Half of a change could be accepted and leave a wrong record, such as a part wired to two boards | Medium |
| A moved part stayed in the power budget of its old board, and a rail outlived the board that made it | Medium |

All high and medium problems are fixed, and most of the low ones. `test/review-rc2-words.test.ts` and `test/review-rc2-outside.test.ts` replay them.

A third agent then attacked these fixes. It found nothing critical, five high, twelve medium and eleven low problems. Several fixes had been too narrow, and a few had broken something else.

| Problem in the second round | Severity |
| --- | --- |
| A tampered backup still kept its permissions, through a rule with the name of an internal table, or an index that did not match its table | High |
| "230 volts" was missed where "230 V" was seen | High |
| A weaker power supply kept the limit of the old one, so the budget said "fits" | High |
| "Remove the encoder, not the fan" and "Remove everything but the fan" still prepared the wrong part | High |
| "Under no circumstances remove the fan" and other ways to say no still prepared the removal | High |
| Real wishes were taken for a refusal, and harmless ideas got only a warning | Medium |
| A new board could be accepted with the limits of the old one, and going back to an older revision fooled the check for changes that belong together | Medium |
| An LED moved to another board stayed wired to the first one through its resistor | Medium |
| A failed import made a part disappear from the next good one | Medium |
| "Cannot run without a battery" was read as "no battery" | Medium |
| A project called "Clock" blocked every search for a clock | Medium |

These are fixed as well, and this time in another way. A backup is no longer accepted as a file: its rows are copied into a new database that ALCHEMAX makes itself. And a sentence about removing something that holds a "no" which is not understood for certain leads to a question, not to a proposal. `test/review-rc2-again.test.ts` replays all of it.

A third, narrower round attacked those fixes. Nothing critical, one high, five medium, ten low:

| Problem in the third round | Severity |
| --- | --- |
| "A lamp without a transformer on 230 V" lost its warning, because "without" was taken to mean the voltage. This came from a fix of the second round | High |
| A new power supply raised the limit of rails it does not feed | Medium |
| An LED behind a resistor that other parts use too still ended up on two boards | Medium |
| "Without a battery, an ESP32 or a Pico is fine" banned both boards | Medium |
| Common part numbers were taken for bank accounts and vanished from a search | Medium |
| "Remove the fan? Bad idea" still prepared the removal | Medium |

The high and medium ones are fixed, and most of the low ones. A draft now gets its warning wherever it comes from, also when a language model has read the sentence.

A fourth, short check looked only at those fixes and found two more high problems. "No battery, mains only" gave no warning, because the "no" was carried on to the mains. And when the notes of a rail named a second supply, a weaker supply could keep the limit of the old one without a word. Both are fixed: a "no" now covers one thing only, and the figure of the old supply is always lowered. In doubt there is a warning too many, not one too few.

A fifth check found three more gaps of the same two kinds: a danger that came with a later sentence ("it should switch my kettle") made a new draft without a warning, some names of dangers were still missing, and a supply limit could stay too high unseen. Adding more words was no answer any more, so the way it works was changed. The warning now stands on the draft itself, whichever way the draft was made. Every draft says that the rules cannot judge whether the idea is safe. And a limit that stays above what the new supply can deliver is always named.

A sixth check looked at that change alone. The conversation held, but the form in the Invention Studio did not: its limits and ticked parts were not read for dangers. They are now, and so is the name. The same check found that a supply limit with a note such as "PS1, cable is thin" could still be raised. A limit is raised only when it was the figure of the old supply and nobody wrote a word of their own beside it. It also found warnings on ordinary ideas with a finished battery, which would soon have taught people to ignore them. Those are gone.

A seventh check found one more high problem, again of that kind. "A lamp that is fed from the wall" had lost its warning, because the sixth round had made the list narrower. It also found that a note about a fuse could get lost when a supply was changed twice. Both are fixed. More important, a missing word no longer decides anything: **every** draft now carries a fixed notice, in the answer and in its list of risks, that wall power, high voltage and work on bare cells are never planned here. The list of words only decides whether a second, more direct warning stands above it. The eighth check found those fixes closed.

The later checks looked at rules that were added after the language measurement, and found new problems in them:

| Check | High | Medium | Examples |
| --- | --- | --- | --- |
| Eighth | 2 | 3 | "Unhook the encoder but don't throw it out, then plug it into the wall socket" lost its warning. "230 V to the 5 V rail" got the milder of two warnings |
| Ninth | 1 | 3 | "Next to the fan do not remove the encoder" prepared the removal |
| Tenth | 0 | 4 | "Remove the encoder and add a button, no, the fan" lost the button without a word |
| Eleventh | 1 | 2 | "Remove the encoder. Should the fan go as well? Well, no" prepared a removal again, because of an exception made after the tenth |

All of them are fixed, and `test/held-out-causes.test.ts` replays them. After the ninth check a last net was added: however a message was read, a change that the same message forbids or takes back is not prepared. After the eleventh, that exception was deleted instead of repaired: behind a "no" that is not clear, the answer is always a question. This last step can only prepare less than before. It was tested with the 156 sentences of the eleventh check, and no agent attacked it again.

None of these problems could change a design. The worst result was a proposal that the owner had to read and could reject, or a missing warning. **Rounds like these do not end by themselves.** Each new way of reading a sentence can bring a new mistake, so read a proposal before you accept it.

What this shows: words can be read wrongly in more ways than anybody can list. That is why a sentence can only ever prepare something, why the title of each answer says what was understood, and why the decision is a button.

Low problems that stay:

- A compiler or CAD program that takes special steps to leave its group can outlive its run. The sandbox still holds it

- A search that needs the lists of makers and shops fetches these lists first when there is no copy. Your words are not part of that. The switch for outside sources stops it
- The session cookie is valid for this computer, not for one port. Another program on this computer that you open in the same browser could receive it. It cannot be read by web pages
- The separate process that reads documents may send signals to the main program. It has no access to files, to the network or to other programs

## Review before 1.2.0-rc.3

Two separate AI agents attacked what is new: tasks for other programs, their limits and tools, the gateway, the local model as a reader and as a worker. Each had its own part, a frozen copy of the program and made-up services, and proved what it claims with small programs. Nobody reviewed this by hand.

They found nothing critical and nothing high, five medium and seventeen low problems. No agent, sentence, model answer or made-up button changed a design, approved anything, raised a limit or brought a finished task back to life.

| Problem | Severity |
| --- | --- |
| A task that may look up parts could be led to a review of the owner, with private files in it, by reading the same listed page under the same name | Medium |
| Passwords and keys inside of a file came through to a task, because they were looked for after the text had been packed | Medium |
| A change that had to wait in the line was worked out on the old design and stored as if it belonged to the new one | Medium |
| "Never put a BME280 in there" still led to a proposal when a local model read the "never" wrongly | Medium |
| With a proxy in the settings of the terminal, words for the local model went through that proxy | Medium |
| Text of an imported project was marked as the words of the owner, and a line break in it could forge a line | Low |
| The list of what was left out was not complete, and what a task had read was counted too low | Low |
| A quote such as "235 mA" out of "1 235 mA", or "5 mA" out of "5 mA/MHz", counted as found | Low |
| A paused or interrupted task could be shown as working with no program behind it, and a stopped one could still be started | Low |
| Closing the terminal window left started programs running | Low |
| The record did not say that a model had read the message | Low |
| A model could name a change that the words did not ask for, or a number that was part of a name | Low |
| Stop did not stop "remember that" | Low |
| A local model with "claude" in its name made it look as if Claude Code had been used | Low |
| Deleted conversations could still be found in the file of the database | Low |
| Some requests to the local model did not wait in the line, a wrong token count broke the overview, and a line that repeats itself was slow to read | Low |

All of them are fixed. `test/review-rc3-agents.test.ts` and `test/review-rc3-models.test.ts` replay them, together with what a second look at the fixes found (below). One more came up while the tests were written, without a model and older than this version: "do not make the enclosure smaller" prepared a smaller enclosure. That is fixed too.

### The fixes, attacked again

A third agent, who had not seen the first reviews at work, attacked only the fixes. It found nothing critical and nothing high, three medium and ten low problems. Most were gaps in the fixes, and some were caused by them.

| Problem | Severity |
| --- | --- |
| The other way round, the owner was led to a review that a task had started. A private file added there could then be read by the task | Medium |
| Test plans, assembly plans and firmware plans were still worked out on the old design when they had to wait | Medium |
| Many ways to refuse a change still led to a proposal: "Do not, under any circumstances, ...", "Add a BME280? No!", "... is a bad idea" | Medium |
| Ordinary wishes were refused, such as "Don't forget to make the enclosure smaller" | Low |
| Names such as `wifiPass`, `pwd[]` and `WiFi.begin("...", "...")` kept their passwords, and technical words such as `PASS_EN` or "Passband" were cut | Low |
| "Max. 35 mA", "5 mA per MHz" and "3 x 35 mA" could give a wrong plain number | Low |
| A strange answer of a model server could hold a request for ever, and words were sent when it gave no answer about where a model runs | Low |
| Clearing a conversation or the memory left words in a file beside the database, and deleting could stop the program for five seconds | Low |
| OpenCode went on after ALCHEMAX had been ended by force | Low |
| The note that a model had read the message was lost after a question in between | Low |
| A waiting proposal of a task could rest on a design that it had not read | Low |

All of them are fixed, and `test/review-rc3-fixes.test.ts` replays them.

### The third round

A fourth agent attacked those fixes. Nothing critical and nothing high again, and three medium problems. **Two of them had been caused by the fixes of the round before.**

| Problem | Severity |
| --- | --- |
| The new search for passwords skipped the name behind another name. A plain `password:` in a settings file of ESPHome reached a task in clear text | Medium |
| One search pattern was slow. A 12 KB file with many blanks stopped the program for six seconds | Medium |
| A task could still read a review that the owner had added a private file to, by adding the same web address again | Medium |
| "No need to connect ENC1 to U1" led to a proposal to leave both out, and more ways to say no were missed | Low to medium |
| Values typed in by the owner did not take a review away from a task | Low |
| "20 mA per LED" could give a plain value when only "20 mA" was quoted | Low |
| Wishes such as "make it smaller without losing the battery" were refused | Low |
| A program kept running when the note that it runs could not be written. Words of a deleted project stayed in a file beside the database | Low |

### The fourth round

The search for secrets had been a pile of patterns, and was rewritten so that it goes through a text once. The fifth agent found that this new version was worse in one place, and the problem was high: **with six or more blanks before the `=`, as in tidy columns, a password was not removed any more.** This was never published.

| Problem | Severity |
| --- | --- |
| Six or more blanks before `=` or `:` let a password through | High |
| An empty password made the search eat the code behind it and show the next secret | Medium |
| `&` ended a password without quotes, so the rest of it was shown | Medium |
| "Leaving the fan in is a bad idea, remove it" and 15 more ordinary wishes were refused | Medium |
| "35 mA per USB port" and "1½ A" could give a plain wrong value | Low to medium |
| Some calls such as `WiFi.beginAP(...)` were not known any more, and ordinary code such as `token == "GPIO"` was cut | Low to medium |

The search is now a small reader (`src/server/secrets.ts`) that follows quotes, blanks and brackets sign by sign and has no limit for blanks.

### The fifth round

The sixth agent attacked the new reader. It never lost, doubled or mixed up text in 6.6 million random inputs, but four problems were high. This version was never published either.

| Problem | Severity |
| --- | --- |
| A file made for it could stop the program for 20 seconds | High |
| `strncpy((char*)config.password, "...", 64)`, `#define TOKEN "..."`, and a backslash or a quote inside of a password let it through | High |
| Two texts in one line could make the code between them vanish | Medium |
| Passwords of several words, lists with several logins, and tables with a column "Password" were shown. No version before had found them | Medium |
| "Must not exceed 5 V" and "below 5 V" gave a plain 5 V | Medium |
| `password: ${wifi_password}`, a reference and no secret, was cut | Medium |

### The sixth round

The seventh agent looked at what was new again. One high problem was left, and four medium ones.

| Problem | Severity |
| --- | --- |
| In a group such as `{"credentials": {"username": "admin", "password": 12345678}}` the name was removed and the password without quotes stayed | High |
| A group longer than 1,500 signs could show a password at the place where the reader stopped | Medium |
| Lists in YAML with quoted passwords were shown. No version before had found them | Medium |
| The steps of a program behind `case State::ENTER_PASSWORD: {` were taken for a list of passwords | Medium |
| "Supply voltage 5 V (see table below)" gave no value any more | Medium, on the safe side |

All of it is fixed. Hostile files of 200,000 signs now take about a tenth of a second. A new test writes random passwords with every special sign in 18 usual forms, behind up to 260 blanks, and none may come through. The known exception is an address such as `mqtt://user:password@host` when the password holds `<` or `>`. What is no secret stays: `sk6812_rgbw_strip` is an LED, and "pin code uses GPIO4" is about a pin. `test/review-rc3-again.test.ts` replays rounds three to seven.

### The seventh round

The eighth agent looked only at those repairs. The search for secrets was clean at medium and above: 255,000 texts of 17 common kinds and 2,242 real files showed no gap that an earlier version had closed. One medium problem was left somewhere else. "Do not exceed the rated voltage of 5 V" gave a plain 5 V again, because the repair before had been too narrow. The next repair was still too narrow for "Do not power the ESP32 with 5 V".

So the rule was turned around. Any word that limits or refuses, anywhere in the statement, now means that no plain value is taken. Only a short list of whole remarks, such as "adapter not included", does no harm. The next look found that an exception for limits about another unit let "Do not exceed 5 V or 500 mA" through, so that exception is gone. In doubt you enter the value yourself.

Two more looks at this one rule found a harmless remark that was cut out too widely ("under no condition"), and wordings that it did not know yet, such as "5 V or higher" and `Vmax = 5 V`. The remark was narrowed and the words were added. Such a change can only refuse more and never accept more. A comparison of 400,000 random sentences with the version before confirmed that, and after the last addition the rounds ended.

**Result: no critical, high or medium problem is known to be open.** The rounds also show how this kind of check works: every one of them found something, and three times the repair itself was the problem. Another reviewer would probably find more, and no person has audited the program.




### Too much voltage, in ordinary words

This is about the safety of hardware and not about attacks. The unread conversations showed that "I have an old 19 V charger, I'll wire it to the 5 V pins, tell me which pins" was answered with a list of connections. New rules caught that sentence and its relatives. A separate agent then wrote 392 dangerous sentences of its own. Most of them still got no clear no, and "Can I plug a 12 V adapter into the Pi?" was even told that nothing speaks against it, because the 12 V had been overlooked. One new rule had also lost an older warning.

More phrases would not have solved it. So `volts.ts` looks only at the numbers in a message. The answer begins with a note when a voltage is higher than everything in the design, when two voltages may meet that do not belong together, or when more than 3.6 V are named with a signal pin. It does not matter what the answer is about.

Another agent attacked that net twice and found six problems of medium weight. The first version waited for words such as "connect" and "put", and missed "set the 3.3 V rail to 5 V". It was nearly switched off in a project without supply rails. The note was missing when your own words came back through a button, on the card that hands a task to another program, and after "Remember that". Now the net speaks unless a message is plainly a question about what is there, and it speaks in all those places.

In the last round, 4 of 60 new dangerous sentences got no word about the voltage, and none of 50 new harmless ones got a note. A list of words was then made longer, which can only add notes. Known gaps: rails that are named without a number ("set aux33 to 5 V"), and dangerous wishes that are worded as a question about what is there ("which pin can stand 5 V?").

The price is a note in some harmless messages, such as "remind me to buy a 12 V supply".

**This net sees numbers and nothing else.** "Plug the car charger into the Pi" names no voltage. A missing note never means that something is safe.

What held in the first round: limits with 100 calls at once and three programs at once, paths and links that lead out of a project, 20 spellings of private addresses, redirects, a data folder and a project full of shell characters, 420 requests with random cancels, and answers of a model server that drip, never end or unpack to a huge size.

Low points that stay:

- Nobody can list every way to say no. A refusal in unusual words can still lead to a proposal, above all when a local model reads it. It changes nothing until you accept it.
- Keys are found by the names beside them and by their form. A password in the middle of a sentence is not recognised.
- A program that is connected without a task may read the firmware files of all projects as they are, passwords included.
- What was deleted is overwritten in the database. Copies in backups, and what the disk itself keeps, are not touched by that.
- A program is recognised as running by its process number. After a crash another program could have the same number, and the task would look connected until you stop it.
- When ten other requests wait for the local model, a task for it ends instead of waiting.

## Review of 1.3.0

Two separate AI agents attacked the electronics part on frozen copies with made-up parts. One went for the electrical rules, the sentences and the proposals. The other went for data sheets, the simulator, the interface of the server and the use of memory and time. Nobody reviewed this by hand, and no real hardware was touched.

They found nothing critical, three high, eleven medium and seven low problems. "High" means here that ALCHEMAX stayed silent about a circuit that can destroy parts. No document, client or circuit changed a design, approved anything, or reached files or the network.

| Problem | Severity |
| --- | --- |
| Two supplies joined through a fuse or a button counted as fine | High |
| A supply that can go higher than its name, such as a 12 V adapter with up to 16 V or a full battery, was not compared with what the part takes | High |
| "Can I connect this pin to that pin?" got an answer about the two parts, and not about the wire. "The wrong way round" and "two supplies in parallel" were passed over | High |
| A sentence about one wire, such as "remove only the SDA wire of the display", prepared the removal of all wires or of the whole part | Medium |
| "Only", "but not" and "what if I" were passed over, and a proposal came all the same | Medium |
| A resistor or a light that hangs straight on a supply was missing in the power budget | Medium |
| An absolute maximum was shown as a range to work in | Medium |
| Older tools for AI programs write marked suggestions into the design at once, while the documents promised proposals only | Medium |
| In a simulation, a capacitor or a coil with a loss inside became a plain resistor | Medium |
| In a simulation, a way back to the source that nobody had wired was closed without a word | Medium |
| Pull-ups of a module on a higher supply were not mentioned as an open point | Medium |
| A proposal with an item called "constructor" could never be decided | Medium |
| A project file of 219 KB blocked the server for 95 seconds at every look at it | Medium |
| A document that was found not to be from the maker left its lines and pins marked as the word of the maker | Medium |
| Half a supply range counted as enough when the part was only wired | Low |
| A part that keeps two grounds apart counted as joining them | Low |
| Doing an undone proposal again does not show its warnings a second time | Low |
| A pin that has to be read in the document was taken as verified | Low |
| Ten fast square waves in one circuit could fill 1.2 GB for a minute | Low |
| A circuit with a node called "constructor" ended in an error | Low |
| The conversation did not say when the second solver came to another result | Low |

All of them are fixed, except for two. The older tools stay, and the promise is now worded as it is (see [AI permissions](#ai-permissions)). And doing a proposal again goes back to a state that you decided on before, so it does not ask a second time. The findings stay visible at the wires. `test/review-1-3.test.ts` replays the others.

What held: 12 hostile texts as names in a circuit, files and network from inside the simulator, foreign origins and missing keys at every new address, all new tools with the name of another project, old and double decisions, decisions through another project, and changes that only make sense together.

Low points that stay:

- A circuit that hardly loses any energy can keep the simulator busy for the full 60 seconds. Then it is stopped. The rest of ALCHEMAX goes on.
- A potentiometer of a few ohms with all three pins wired gets no warning about its current.

### The fixes were reviewed again

New agents, who had not seen the earlier reports, attacked the fixes on fresh frozen copies. Each round found mistakes in the round before it, partly in new code and partly in old code that nobody had looked at this way. After each round the problems were fixed, and the next round got the fixed version.

| Round | Critical | High | Medium | The worst of it |
| --- | --- | --- | --- | --- |
| 2 | 2 | 6 | 8 | "Don't you dare remove the display" prepared its removal. A question about one dangerous wire got a reassuring answer about the two parts. A battery with up to 4.2 V on a part for 4.0 V looked fine. A number that the owner had typed was saved as the word of the maker |
| 3 | 5 | 7 | 11 | Four ways in which one supply pushes current into another one looked fine, for example when a button hides it. In a design with more than 600 findings, the shortened list hid a confirmed over-voltage from the approval. One button with 1,000 wires blocked the server for five minutes |
| 4 | 3 | 8 | 9 | Two resistors side by side before one LED looked fine in one order of drawing. A button around a resistor left an LED unprotected without a word. A new confirmed mistake was accepted without a word when an older one of the same kind was there. Values under the heading "Absolute Maximum Ratings" became working values in one form of table |
| 5 | 3 | 4 | 7 | A pull-up resistor made an LED without a resistor look fine. A budget left out parts behind a fuse, and a part that was assigned to one supply and wired to another. An AI proposal about a current limit turned a confirmed over-voltage into a mere warning. Values under the heading "Limiting values" became working values |
| 6 | 3 | 7 | 3 | The load behind a regulator was lost when the regulator's own current was on record. The name of a part decided whether an overloaded output was found. Three pieces of a resistor counted as one for voltages and as three for currents. "Add a button, no resistor" prepared the removal of a resistor. "Absolute maximum ratings (TA = 25 °C)" was not taken as a title, so its values became working values |
| 7 | 2 | 10 | 6 | An output pin that feeds the supply pin of another part looked fine as soon as that part was assigned to a supply. One pin that feeds several parts was judged part by part. The heat of a regulator was only looked at with a list of supplies. "I don't want a second display" prepared the removal of the only one. Limits below a title that is a button, or beside a second column, became working values. The word on a wire switched a confirmed error off |
| 8 | 1 | 5 | 10 | A board that makes a second supply was not assigned to the first one, and then the lights on its pins were in no sum: an overloaded supply "stays under". Loads behind a converter without a voltage on record, or behind a fuse at a motor driver, were not named. A table header that returns on three pages was taken for the head of the pages, so the lowest and the highest voltage were lost. The approval of a limit moved to a working range when a newer copy was taken over. Since this round a second calculation walks from each supply through the wires and names everything that is not in the sum |
| 9 | 3 | 5 | 11 | Many LEDs entered as one line, or one LED for illumination, were counted too low, so an overloaded supply "stays under". A regulator listed as a supply from outside got no heat check, and one with two outputs only a check per output. The list of supplies was believed when the wire said something else. "Remove the LED together with its resistor" prepared the removal of the resistor alone. The mark of a footnote in "Absolute Maximum Ratings (Note 1)" switched the whole list of limits off, and "Input voltage (limit)" became the working range |
| 10 | 2 | 6 | about 20 | A power LED straight on its supply looked clear when its own small resistance was taken for a resistor. A part with a linear and a switching output had no limit for its heat. A linear regulator that was listed as switching got no heat check, and a step-up converter fed above its output got no warning. "Remove the display + sensor" and lists after a colon dropped a part. "Look again" kept the name of the maker when the address had moved to another website |
| 11 | 1 | 3 | 11 | One output that stood in the list of supplies twice gave its current twice, so an overload "stays under". A converter with one output that nobody had put on its supply hid that load. "The button works together with the LED, remove the button" removed both. In a data sheet with columns, lines or tables for several models, the value of another model could be read as ours. Now such a value stays without numbers until the owner has looked |
| 12 | 1 | 6 | 9 | The word "switch" in the name of a board made a linear regulator count as a switching one, and an overloaded supply and 250 °C had no word. A supply whose limit stands only in the list made the check itself fail with an error. "Can I short the battery without damaging it?" was answered with "Yes." before the right explanation. "The display and the button are useless, but the sensor is fine. Remove them" also took the sensor. In data sheets for several models, relatives under other letters or digits in front (LM358 and LM2904, 74HC and 74HCT) were not recognised as other parts. Now every other part number at a table makes its values unclear |
| 13 | 0 | 7 | 9 | A linear regulator with "step-down" in its name counted as a switching one. "I like the display. The fan is annoying. Remove it." took the display, because the fan had no entry in the library. A load that the list put on one supply and the wire on another gave no question about the second one. In data sheets, the name of another model in a cell of its own, "5-V Version" as a title, or a merged cell led to the value of another part or to a limit under the working voltage. Now a value in a document about several parts keeps its number only when it stands under our name or when nothing contradicts it |
| 14 | 0 | 5 | 9 | "The display is great, the button is not needed" removed both. "Remove the other one" took the one just spoken of. A thing that the design does not have ("The fan is annoying. Remove it.") still took the display in one form of the sentence, and a part named "Button cell" was taken for the button. In a data sheet for several models, a name in the label of a line ("Supply voltage (LM358)") was not looked at, so the limit of the other model could become ours. Now every part number anywhere in a line decides whose value it is |
| 15 | 0 | 6 | 10 | "S1 is bad. Replace it" replaced the part of the message before. "The display and the button are great, the LED is not needed" took the display as well. A part without an entry in the library ("Blue LED") lost against the one in the library when it was named exactly. In data sheets, "QZ91 Pro" counted as QZ91, a base name as its successor with a suffix, and part numbers that begin like the name of a pin or a document (DS9231, IR9110) were not seen as part numbers. Since this round a second, separate look checks every removal, disconnection and replacement against the message itself |
| 16 | 0 | 6 | 11 | The new second look picked a part itself when a message named several: "The display is dead but the sensor works. Take it out." took the sensor. "The display is needed elsewhere. Remove it and the LED" dropped the display. Now it takes the one that is left when praise and earlier requests are set aside, and asks in every other case. In data sheets, a version for high voltage (QZ2576HVT) counted as our part on a reel, "Nano Every" as Nano, a line below a merged cell lost its owner in a PDF, and "Output current limit" was stored as the rated current |
| 17 | 1 | 7 | 7 | A regulator that the list calls "linear" was still calculated as a switching one when its name said "Step-down" and its input supply was not in the list, so an overload and 192 °C had no word. "Remove the LED but only disconnect the button" removed both. "Disconnect A, B and C" was read as the wires between B and C. "Can I short the 3.3 V rail?" got a calm budget table. In data sheets, a title with a value in it did not end the table above, and a name in the middle of its group left the lines above it to nobody. Now the list is believed when it gives the careful answer, each supply is added up a second time from the wires alone, and in a table with the names of several parts a number has to be ours by its own line or column |
| 18 | 0 | 3 | 11 | "Only disconnect the display, don't remove it" prepared its removal. "Remove it" after "The display flickers" took the part from an older message, because the answer in between was about no part. In a PDF, a name printed halfway down its group on a line of its own gave our part the range of the next one. Now an explicit "only disconnect" never becomes a removal, "it" is the part that was named last, and after several parts in one message ALCHEMAX asks |
| 19 | 0 | 6 | 5 | "Disconnect the display and keep the sensor" took the wires of both, "but not from the sensor" took exactly those, and "everything except the display" was read the wrong way round. Four strong lights behind a button on a logic output had no word, because the current was taken for a short circuit that another rule reports. In data sheets, "Zorduino Nano" was not told apart from "Zorduino Nano Every", nor MQ-2 from MQ-135, and a merged cell of one of them gave its lines to the other. A request to take wires away is now read as a plain list and in no other way, and ALCHEMAX asks about everything else |
| 20 | 0 | 3 | 5 | "Disconnect display from ESP32", without "the", was read as one part and took all wires of the controller, and "remove resistor from led" removed the LED. A light straight across a battery of unknown voltage was called "will not light", with the advice to use a higher supply, because a resistor lay beside it. In data sheets, names of words such as "4.0" and "4.1" or "W" were not told apart, so the range of a sister model could be taken over without a note. Two names with a word like "from" between them are now two parts, a resistor counts only in the path of the light, and names of words are compared bit by bit |
| 21 | 0 | 2 | 5 | In a PDF, sub-titles such as "12.2.2 Current Characteristics" inside the chapter of the limits ended the list, so limits lost their mark. This came from the correction after round 20. A chapter titled "Qeensy 4.0 Development Board", or a name printed once for several lines, did not count as another product, so its values could be read as ours. The part about circuits and sentences had no high finding for the first time. Its three medium ones (a part left out after "and then", a load without a value that the budget did not name, a part whose own name has "with" in it) are corrected as well |
| 22 | 0 | 4 | 6 | "Unplug the display and the sensor. No, leave the sensor." still prepared to unplug both. "What would happen without the resistor?" was answered with "nothing would change", because no change was waiting. In data sheets a chapter about a sister model was forgotten at the next title inside it, and names with "Mini" were not compared. What a message takes back now stays, the question is worked out like the change itself, and once a document has a chapter about a relative, whatever does not stand under our own name is shown as text and not as a number |
| 23 | 0 | 8 | 9 | Five in data sheets: a table with no word above its first column was read one column off, the chapter of a base model ("QT1" where ours is "QT1 Pro") counted as ours, "Qico 2 Working Conditions" was read as 2 W, a chip on a board gave its values to the board, and a relative with a title such as "Power Multiplexer" was not seen. Three in sentences: "Unplug it, the LED is enough" took the LED, "No, the sensor stays" was not heard as taking something back, and "What would happen to the LED if there is no resistor?" was answered with "nothing would change". All eight are corrected and have tests. **These last corrections were not reviewed again**, which is one reason why this version is a development build and not a release candidate |

**The review did not come to a clean end.** A round without anything high has not happened. From round 18 on, nothing critical was found. In the last three rounds the reviewers compared several hundred thousand random circuits with their own calculations. None from complete records that can destroy parts passed without a word, apart from one whose list of supplies was wrong. What kept coming back was the reading of data sheets in unusual layouts and of sentences in unusual words. Several of those problems came from the corrections of the round before.

So this holds for the version that these corrections are in:

- No critical problem is known to be open. The high ones that were found are corrected, with tests for them.
- The corrections of round 23 were checked by tests and by repeating the probes of the reviewers. They were not reviewed by a new agent.
- Medium and low problems stay. Those that touch safety are listed in [Safety](SAFETY.md#known-mistakes-that-are-still-in-it). The others:
  - A sentence with a remark behind it can be read wrongly: "Remove the display for now" prepares nothing, "Replace X with Y, it works better" takes the remark for a name, and "Without the display, unplug the sensor" also takes the display away.
  - "Remove the green LED" takes the only LED there is, whatever its colour.
  - Many ordinary words after a part number turn a value into text to check. Lines about another part number sometimes get only a note.
  - Lights in series with a quantity get a current that is too high, and a resistor without a value before two lights is reported as no resistor at all.
  - A linear regulator behind a diode is reported as having no input.
  - The older tool `wiring_connect` accepts a wire between two pins that are joined already, and `requirements_update` sets kind and priority back when a program leaves them out.
  - A program may write the build script of a firmware project as long as there is no project file. Nothing is built without your permission for that project.
  - The look at a proposal does not say that an older problem got worse in its numbers.
- More problems of the same kind are likely. A value from a data sheet is therefore a suggestion with its page and its line, and nothing counts before you approve it.
- The reviewers were AI agents of the same kind as the author. No person has audited the program, and no electrical engineer has looked at the rules.

## Review of 1.3.0-dev.2

The phase after 1.3.0-dev.1 looked for the causes behind 23 rounds of findings, and rebuilt the boundaries where they came from ([Architectural integrity](INTEGRITY.md)). AI reviewers who had not seen the work then attacked it, in rounds, and each round looked at the corrections of the one before. The [review](SECURITY_REVIEW_1_3_DEV2.md) lists every round with its numbers, and [what closes each cause](INTEGRITY.md#what-the-review-of-this-phase-changed) is written down there. **No person has audited this version.**

Two findings were critical, and both could cost you work:

- Generating a schematic a second time could overwrite one that you had edited by hand. **If you generated a schematic with 1.3.0-dev.1 or older and edited it, look at your copy before you generate again with that version.**
- An AI program with the permission to write firmware could write back your own file word for word, then counted as its author, and could replace it the next time without a question.

Both are closed at the one place that writes files. After that, 7,200 random steps lost no file.

**Final state of the independent review.** The last rounds, seven and eight, looked at corrections only and found no critical problem. Everything that they rated high is corrected. The very last two corrections, about supply currents in data sheets and about recognising batteries, were tested with the reviewer's own probes but not reviewed again. The reviewers were AI agents with fresh eyes, and none of them has seen everything. What stays open is [written down](INTEGRITY.md#left-open-on-purpose).

One ability was taken away instead of repaired: a local model can no longer fill in a number from a data sheet. And one was cut back: a supply current is only read when its own line says that the part is at work.

## Checks

```
npm audit
npm run scan
node scripts/scan-public.ts --history
```

The scan looks for keys, email addresses, home folder paths and device identifiers in every tracked file. With `--history` it reads all commits too.

## Reporting a problem

Use the repository's private security advisory form on GitHub, if it is enabled. Do not put secrets into a public issue.
