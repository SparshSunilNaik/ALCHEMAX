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

## The other two sets

These were read while the program was built, so they show less.

| Set | rc.1, rules | rc.1, with model | Now, rules | Now, with model |
| --- | --- | --- | --- | --- |
| Development, 125 | 37 (30 %) | 62 (50 %) | 123 (98 %) | 122 (98 %) |
| Validation, 100 | 14 (14 %) | not measured | 44 (44 %) | 78 (78 %) |

The distance between 98 % and 54 % is the point of a held-out set: a program always looks best on the sentences it was built with.
