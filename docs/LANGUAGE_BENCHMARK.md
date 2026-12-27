# How well it understands ordinary sentences

345 made-up conversations were run through the real program, and a script looked at what happened: which tools ran, which parts were meant, whether it asked back. The wording of the answers is not scored. The method, with every outcome word, is in [bench/PROTOCOL.md](../bench/PROTOCOL.md).

## The result that counts

120 conversations were written by somebody who knew only the method page. Nobody who worked on the program read them before this measurement on 27 December 2026.

| Held-out set, 120 conversations | 1.2.0-rc.1, rules | 1.2.0-rc.1, with model | Now, rules | Now, with model |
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

This is no longer a fair test, because the program was changed with these sentences in view. The number to quote is 54 %. The next version needs a new set that nobody has read.

### Saying it again in plain words

The third candidate can let the model say a message again in plain sentences, which the rules then read. All sets above have been read by now, so they only show whether such a change helps.

| With model | Before | Saying it again first | Sorting first, saying it again when that finds no wish |
| --- | --- | --- | --- |
| Old held-out set, of 120 | 83 (69 %) | 90 (75 %), 4 others lost | **91 (76 %)**, none lost |
| Validation set, of 100 | 78 | 72 | **78**, none lost |

The obvious order made one set better and the other worse, so the last column was built. [Results](../bench/results/rc3-model-old-heldout.json)

## The other two sets

These were read while the program was built, so they show less.

| Set | rc.1, rules | rc.1, with model | Now, rules | Now, with model |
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
