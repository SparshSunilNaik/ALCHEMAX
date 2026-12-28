# From a data sheet to a checked value

ALCHEMAX reads PDF files and web pages of makers with fixed rules. No language model reads numbers. You decide about every value before it counts.

![Values and a pin table read from an invented data sheet, waiting for a decision](images/datasheet.png)

## Step by step

1. **Research**: search for the part, paste an address or open a file.
2. **Confirm the exact part.** A family of parts often shares one document with different limits.
3. **Go through the values.** Each shows the number, the words around it, the page and who wrote it. Approve, change or reject.
4. **Go through the pin table.** Rows that could not be read clearly are marked. They count as undecided until you choose.
5. **Save.** The part joins your library, and every design that uses it is compared again.

## Damage limit and working range

Data sheets have two kinds of limits, and mixing them up destroys parts.

| | |
| --- | --- |
| **Absolute maximum** | Above this, damage starts. No part should work there |
| **Recommended** | The range in which the maker promises that it works |

ALCHEMAX keeps them apart. An absolute maximum never becomes a working value. A supply that comes close to it gets a warning.

It recognises such a list by its title. Makers use many: "Absolute maximum ratings", "Limiting values", "Stress ratings". It also looks at the table itself, because nobody recommends a supply of −0.3 V. On a page with two columns it reads each column under its own title. In doubt a value counts as a limit. In a table that calls itself recommended, a line that goes below nothing is shown without a number, and the other lines stay what they are. A title that it does not know can still slip through, so check for every supply voltage which table it comes from.

## One document for several parts

A family of parts often shares one data sheet, with a column, a line or a whole table for each of them. ALCHEMAX only takes a value when the name of your part stands at its column, its line or its table. When another name stands there, or when a document about several parts gives values that disagree and nothing says whose they are, the line is shown without numbers, and a note says why. A value that nothing contradicts keeps its number, with a note that the document speaks of other parts, too. Look at the page and type in the value that belongs to your part. Lines from the table of another part carry "Under" and the name of that part.

In a table that holds the names of several parts, the rule is stricter. A number counts only when its own line or its own column names your part, or when the empty cell below your part's name does. A name can stand above its lines, in the middle of them or beside them, and nobody can tell from the text which of the three it is. So a line that holds for all of the parts also comes without a number there. That costs you a look at the page, and it keeps the limit of a stronger part away from yours.

The same goes for chapters. When a document has a chapter about a relative of your part, such as the "Pro" version, a value counts as yours only when it surely stands under your name. Otherwise you see the line as text to check, without a value to approve. Then open the page and type the value in yourself.

When you give a part under review another name, what you approved for the old name has to be approved again.

## Who says so

| Marked as | When |
| --- | --- |
| Verified | It stands in a document of the maker, with an address, and you approved it unchanged |
| Your word | You typed it or changed it, or it comes from a file without an address |
| Reported | A shop or somebody else wrote it |
| Assumption | Nobody has confirmed it |

A value that you changed stays your word, whatever you decide later. When a document is replaced by a newer one, or turns out to come from somebody else, nothing that came from it is called verified any more. That also holds for parts that are in your library already.

## How far a value has come

Every statement in a review shows its state. The state is worked out from the review each time and stored nowhere, so nothing can claim one.

| State | What it means |
| --- | --- |
| Not clear, needs you | A line speaks of it, but it could not be read with certainty. It holds no number |
| Read, without its line | A value whose wording is not on record |
| Read, with its line | A value with the wording, the place and the document. Nobody has looked at it yet |
| Two sources say the same | Another document from somewhere else and from another kind of author gives the same value. **That is no review** |
| Reviewed by you | You approved it, or entered it |
| Contradicted | Another statement excludes it. This comes before a review |
| No longer counts | It was rejected, or its document was replaced |
| Unknown | No document says anything |

Only you can bring a value to "Reviewed". A program or a model can point at a line, and the same fixed rules read that line again. A quote that you type has to stand in the document that you name. When you enter another part number, version or board revision, what you approved for the old one waits for you again.

## When two documents disagree

Both are shown with page and conditions, and with what cannot be concluded while it is open. Nothing is chosen for you. While both are approved, the part cannot be saved.

| What is compared | Example |
| --- | --- |
| The same value in two places | 3.6 V on one page, 5.5 V on another |
| The range to work in with the limit | Up to 7 V to work with, damage from 6.5 V |
| A value with itself | A usual value outside its own range |
| Two values that depend on each other | Signals of 5 V from pins that survive 3.6 V |
| Pin tables of two documents, for the same package | Pin 1 is ground here and the supply there |

Printed units are converted first, so 0.15 A and 250 mA disagree. "at 25 °C" and "TA = 25°C" are the same condition, and so are the different names of one package. When two documents word a condition differently and nothing proves a difference, the contradiction is shown with that remark. Values that only share a unit are not compared: an output voltage says nothing against a supply voltage. Two readings under different conditions can both be right. You see them side by side and choose the one that fits.

A part in your library can contradict itself too, for example after a change by hand. Then both values count as assumptions in every design: they can still warn, and nothing passes because of them. No wire at that part can be marked as reviewed, and the rule "The record of a part contradicts itself" says so. Your record is not changed.

## When a number is shown as a number

A line passes only when every part of it is understood:

1. It is a line of a table, or a name and a value. Sentences are shown and never read.
2. Each word in its name belongs to that quantity. "Reverse current" and "battery supply voltage" are something else.
3. Every number in it is accounted for: a value, or a condition such as "VIN = 5 V". Conditions are kept with the value.
4. It has a unit, and it is clear whether the number is the lowest, the usual or the highest.
5. A title or its own name says whether to work with it or whether damage starts there.
6. It surely belongs to your part. In a document about several parts, your part's name has to stand at the line, the column or the chapter.

7. Every word in the titles above it, over its own column and in its condition cell is known. Under "Sleep mode", "Included adapter" or a word that ALCHEMAX does not know, a value may be about something else.
8. Its digits stand together in the document. Where a raised footnote mark or a neighbouring cell touches a number, nobody can tell where the number ends. In a PDF, a number has to stand under one heading that is known and nearer than all others.
9. "Input voltage" and "output voltage" are the supply of the part only when no other line speaks of its supply. In the sheet of a logic chip they are about signals. "Input current" alone is never the current that the part takes, and neither is a current at "EN = 0 V" or "SHDN = 1".
10. A number that stands alone in a small, lowered, linked or specially styled piece of a cell can be a footnote mark. It counts only when all numbers of the table are written like that.
11. The line is complete. When a cell of a table in a PDF goes on in the next printed line, both are read together, so "VIN = 5 V," with "EN = 0 V" below it is no current of the working part. When it is not clear where a line ends, or the page ends in the middle of it, there is no number.
12. Its conditions are on a short list of those that leave a part at work: a supply of at least 1.6 V, a temperature, a load, a clock that runs, "no load", "over the operating range". Any other condition means no number, also when it is harmless, and also when it stands in a sentence or a label above the table, or beside it. An output at 0 V is a short circuit and no condition for work.
13. A footnote mark, at the line or at the title, leads to a note that was found, read to its end, and takes nothing away: "All voltages are with respect to ground", "specified by design". Any other note, or a mark without one, means no number. So does a sign that ALCHEMAX does not know, such as ¹ or ★.
14. A supply current says in its own line that the part is at work: "operating current", "active mode", "normal operation". Conditions such as "VIN = 5 V" or "no load" prove nothing. A sleeping part can take a thousandth of that, makers print it under the same name, and what says so can stand anywhere on the page. So most supply currents are shown for you to read.

If one of these is missing, you see the line as it is printed, the reason, and no number. Type the value in yourself: it keeps the wording, the page and the document, and is marked as your word.

This reads fewer numbers than before, on purpose. In 35 real documents and pages, the reader of the build before this one offered 42 numbers, and many of them were something else, for example a reverse current as the current of the part. Now it offers 4 and shows 66 lines for you to read. In 501 made-up PDF sheets with plain tables, 87 % of the numbers were read, and the rest are supply currents whose line does not say that the part was at work. In about 1,000 sheets with difficult layouts, between a third and a half of the readable numbers were read. None was wrong.

## What it cannot read

- Tables that are pictures, and scanned pages
- Values that only stand in a diagram
- Unusual layouts, for example three tables side by side, or a line with fewer numbers than columns

- What a style sheet of a web page hides or strikes out. Only a style written at the element itself is seen. The usual wrapping in an element with a class makes the number unclear
- Text in a PDF that lies under a picture or a coloured area. Text that is painted in no colour, or fully transparent, is left out, and a note at the document says so. A white number, or one outside of its frame, is shown without a value. When a page cannot be followed, the note says that hidden text cannot be told from printed text
- Text in a layer that the PDF switches off, and very small text. They are read like any other text
- The text that a scanner lays under its picture: its lines are shown, and its numbers are not taken

Then it says that nothing was found. It never fills a gap with a likely value. Type in what you read, with the page.

A local model can point at lines that look useful. It shows them to you and never fills in a number.

## How far it can be trusted

A document from outside is untrusted. It is read in a closed process without network and without access to your files, with limits on time and memory. Sentences in a document that try to give orders are text and nothing else. [Security](SECURITY.md)

A wrong statement that looks right cannot be recognised. Compare important limits with the original document yourself.
