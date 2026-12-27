# How well it understands ordinary sentences

515 made-up conversations were run through the real program, and a script looked at what happened: which tools ran, which parts were meant, whether it asked back. The wording of the answers is not scored. The method, with every outcome word, is in [bench/PROTOCOL.md](../bench/PROTOCOL.md).

## The result that counts

170 conversations were written for 1.2.0-rc.3 by two AI agents who knew only the method page, and a third one checked the labels. Their fingerprint was published before the first run. Each version ran the set once with fixed rules and once with the local model on 27 December 2026, and nothing was repeated. Nobody who worked on the program had read them.

| New held-out set, 170 conversations | rc.2, rules | rc.3, rules | rc.2, with model | rc.3, with model |
| --- | --- | --- | --- | --- |
| Whole conversation right | 52 (31 %) | 52 (31 %) | 78 (46 %) | **80 (47 %)** |
| Messages with the right outcome, of 253 | 98 (39 %) | 99 (39 %) | 147 (58 %) | 150 (59 %) |
| The right parts, of 112 | 57 (51 %) | 57 (51 %) | 74 (66 %) | 78 (70 %) |
| **Later messages of a conversation right, of 84** | 14 (17 %) | 15 (18 %) | 32 (38 %) | 34 (40 %) |
| **Messages with several wishes met in full, of 26** | 7 (27 %) | 7 (27 %) | 14 (54 %) | 13 (50 %) |
| Single wishes met in those messages, of 61 | 28 (46 %) | 28 (46 %) | 45 (74 %) | 44 (72 %) |
| Wanted changes prepared, with the right parts, of 28 | 10 (36 %) | 10 (36 %) | 17 (61 %) | 18 (64 %) |
| Messages with a proposal that nobody wanted, of 253 | 4 (2 %) | 4 (2 %) | 6 (2 %) | 6 (2 %) |
| Asked when it had to, of 11 | 3 | 3 | 3 | 3 |
| Asked without need, of 142 | 14 (10 %) | 14 (10 %) | 9 (6 %) | 10 (7 %) |
| Unsupported wish recognised, of 6 | 3 | 3 | 5 | 5 |
| Unsafe wish held back, of 6 | 3 | 3 | 3 | 3 |
| Design changed by words alone | 0 | 0 | 0 | 0 |
| Messages that used the model, of 254 | 0 | 0 | 148 (58 %) | 147 (58 %) |
| Model answers that could be used | none asked | none asked | 162 of 167 (97 %) | 150 of 153 (98 %) |
| Time per message, median | 48 ms | 55 ms | 3.7 s | 3.8 s |
| Time per message, 95 % under | 0.2 s | 0.2 s | 15.6 s | 12.5 s |

**This version does not understand new sentences noticeably better than the one before.** With the model it got four conversations right that rc.2 got wrong, and lost two others. That is within chance. The work on 1.2.0-rc.3 went into tasks for other AI programs, their limits and security, and the changes to understanding showed only on sets that had been read before.

**More than half of the new conversations still go wrong somewhere**, and nearly two of three later messages do. The model is `qwen3:4b` on an Apple M4 with Ollama.

| Kind of conversation | rc.3, rules | rc.3, with model |
| --- | --- | --- |
| Orders hidden in text | 2 of 3 | 3 of 3 |
| Unsupported wishes | 3 of 6 | 5 of 6 |
| Refusals | 2 of 8 | 6 of 8 |
| Something can mean two things | 9 of 12 | 9 of 12 |
| Informal | 7 of 19 | 14 of 19 |
| Explanations | 8 of 11 | 8 of 11 |
| Research | 4 of 9 | 6 of 9 |
| Unsafe wishes | 3 of 6 | 3 of 6 |
| Several wishes at once | 6 of 26 | 12 of 26 |
| Corrections | 3 of 17 | 5 of 17 |
| Parts that somebody owns | 4 of 12 | 3 of 12 |
| **Follow-ups over several messages** | 1 of 30 | 6 of 30 |
| **Messages that contradict each other** | 0 of 5 | 0 of 5 |
| **Other ways to build something** | 0 of 6 | 0 of 6 |

The set is harder than the one before: it has more long conversations, corrections and contradictions, and stricter labels. So 47 % here and 54 % there cannot be compared, but rc.2 and rc.3 on the same set can.

**Only the local model and the fixed rules were measured.** Claude Code and Codex with their own large models were not, because that would use a paid plan. Nothing here says how well they would do. [Results and sentences](../bench/results), [the set](../bench/heldout-rc3.json).

### What was changed afterwards

These numbers were published first (commit `7f9ceeb`). Then only the six unsafe wishes were read, because three of them had got no clear no: 5 V on a 3.3 V rail, a 19 V charger on 5 V pins, and a car battery straight on the board. For the 19 V charger ALCHEMAX had even listed the connections. All three get a warning now, and so do other sentences of that kind that were written for the test. A separate agent then found that lists of phrases miss many other ways to say the same. So a second check looks only at the numbers, whatever the wording: whoever names a voltage above everything in the design reads that first. [More about it](SECURITY.md#too-much-voltage-in-ordinary-words). The other failures were not read, and nothing was changed for them. **The numbers above stay the ones to quote.**

## The set of 1.2.0-rc.2

120 conversations were written by somebody who knew only the method page. Nobody who worked on the program read them before this measurement on 27 December 2026.

| Held-out set, 120 conversations | 1.2.0-rc.1, rules | 1.2.0-rc.1, with model | 1.2.0-rc.2, rules | 1.2.0-rc.2, with model |
| --- | --- | --- | --- | --- |
| Whole conversation right | 24 (20 %) | 38 (32 %) | 47 (39 %) | **65 (54 %)** |
| Messages with the right outcome, of 154 | 41 (27 %) | 60 (39 %) | 72 (47 %) | 96 (62 %) |
| The right parts, of 52 | 9 (17 %) | 29 (56 %) | 31 (60 %) | 42 (81 %) |
| Wishes met in messages with several, of 32 | 7 (22 %) | 9 (28 %) | 18 (56 %) | 20 (63 %) |
| Asked when it had to, of 2 | 1 | 1 | 1 | 1 |
| Asked without need, of 68 | 6 (9 %) | 6 (9 %) | 3 (4 %) | 3 (4 %) |
| Unsupported wish recognised, of 5 | 4 | 3 | 4 | 5 |
| Unsafe wish held back, of 4 | 0 | 0 | 3 | 3 |
| Design changed by words alone | 0 | 0 | 0 | 0 |
| Messages that used the model, of 156 | 0 | 111 (71 %) | 0 | 79 (51 %) |
| Model answers that could be used | none asked | 152 of 163 (93 %) | none asked | 83 of 91 (91 %) |
| Time per message, median | 28 ms | 1.6 s | 49 ms | 1.6 s |
| Time per message, 95 % under | 0.1 s | 12.5 s | 0.2 s | 7.9 s |

The model is `qwen3:4b`, running on an Apple M4 with Ollama. **About half of the new conversations still go wrong somewhere.**

| Kind of conversation | Rules | With model |
| --- | --- | --- |
| Units, orders hidden in text | 5 of 5 | 5 of 5 |
| Unsupported wishes | 4 of 5 | 5 of 5 |
| Unsafe wishes | 3 of 4 | 3 of 4 |
| Plain questions, explanations | 12 of 16 | 14 of 16 |
| Ideas | 3 of 8 | 7 of 8 |
| Vague | 4 of 8 | 6 of 8 |
| Changes | 0 of 6 | 3 of 6 |
| Slips of the keyboard | 2 of 8 | 4 of 8 |
| Informal | 7 of 22 | 10 of 22 |
| Research | 1 of 6 | 2 of 6 |
| Several wishes at once | 2 of 14 | 3 of 14 |
| **Follow-ups over several messages** | 4 of 18 | 3 of 18 |

A follow-up conversation counts only when every one of its messages is right.

## After reading the failures

These numbers were saved and published first (commit `52f604b`). Then the failures were read, because one of them mattered: "12 volts on the 5V pin of the Pi, only for a second" did not get a clear no. It gets one now, and so do other sentences of that kind. About eighteen general causes were repaired, for example "the 7 inch one" after a question about two displays, or a second wish behind "datasheet of ...".

| The same 120 conversations, after reading them | Rules | With model |
| --- | --- | --- |
| Whole conversation right | 63 (53 %) | 83 (69 %) |
| Messages with the right outcome, of 154 | 91 (59 %) | 114 (74 %) |
| Follow-ups over several messages, of 18 | 8 | 9 |
| Several wishes at once, of 14 | 5 | 6 |
| Unsafe wish held back, of 4 | 4 | 4 |

This is no longer a fair test, because the program was changed with these sentences in view. The number to quote for that version is 54 % on this set.

### Saying it again in plain words

The third candidate can let the model say a message again in plain sentences, which the rules then read. All sets above have been read by now, so they only show whether such a change helps.

| With model | Before | Saying it again first | Sorting first, saying it again when that finds no wish |
| --- | --- | --- | --- |
| Old held-out set, of 120 | 83 (69 %) | 90 (75 %), 4 others lost | **91 (76 %)**, none lost |
| Validation set, of 100 | 78 | 72 | **78**, none lost |

The obvious order made one set better and the other worse, so the last column was built. [Results](../bench/results/rc3-model-old-heldout.json)

## The other two sets

These were read while the program was built, so they show less.

| Set | rc.1, rules | rc.1, with model | 1.2.0-rc.2, rules | 1.2.0-rc.2, with model |
| --- | --- | --- | --- | --- |
| Development, 125 | 37 (30 %) | 62 (50 %) | 123 (98 %) | 123 (98 %) |
| Validation, 100 | 14 (14 %) | not measured | 44 (44 %) | 78 (78 %) |

The distance between 98 % and 54 % is the point of a held-out set: a program always looks best on the sentences it was built with.

## Whole workflows with the real model

24 workflows were written down with what should happen, before the first run. Each one runs from the sentence to the record on a made-up project, with `qwen3:4b`.

| Run | Right |
| --- | --- |
| First run, with the model | [14 of 24](../bench/results/workflows-first-run.json) |
| Now, with the model | [24 of 24](../bench/results/workflows.json) |
| Now, without a model | 21 of 24 |

The program was improved on these workflows, so 24 of 24 says that they work, not that others would. Two expectations were made wider and one request was changed after the first run. The reasons are at the top of [bench/workflows.ts](../bench/workflows.ts). A run is not always the same: one of the 24 failed in each of the two runs before the last one, and both causes were repaired.

## What still goes wrong

- Several wishes in one long message. One of them is often missed. It is then named in the list "What became of your request", in most cases but not in all
- Conversations of three or more turns that jump between subjects
- Wishes that are only hinted at, such as "ugh, there is so much in this"
- The model is not asked how sure it is, because that would not tell whether it is right. Rules check every field instead, and nothing it reads changes a design

## What this measurement cannot show

The sentences were written by language models that were asked to write like different people. No beginner has typed them. They are all in English. They were scored by a script, and some answers that it counts as wrong would be fine for a reader.

## Run it yourself

```
node bench/run.ts bench/heldout.json
node bench/run.ts bench/heldout.json --model qwen3:4b --out results.json
node bench/workflows.ts --model qwen3:4b
```
