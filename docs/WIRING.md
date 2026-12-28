# Drawing wires

## Draw one

1. Open **Electronics**, pick a part and then one of its pins.
2. Press **Start** with the name of the pin.
3. Choose the other part under **Goes to**. Its pins of the other part are sorted: first those that fit, then those with an open question, then those that speak against it. Each says why.
4. Press **Connect to** with the name of the pin.

The wire now stands under **Your drawing** and is marked **Only drawn**. It is not part of the design.

![Choosing the other end of a wire](images/wiring.png)

## Make it real

**Review these changes** turns your drawing into a proposal. It shows

- which nets are new, joined or split,
- what becomes possible, and what breaks,
- which facts are still missing.

You can accept all of it or single items. If a part of it would leave the circuit half finished, for example a display with data but without ground, ALCHEMAX says what belongs together.

A change that brings a confirmed incompatibility can only be accepted after you have said that you have seen it.

## Change or remove

- Click a wire and choose **Remove**. It goes into the same drawing.
- **Undo** and **Redo** take back and repeat accepted changes, step by step.

## Only with the keyboard

Every step works in the **Connection table** with Tab, the arrow keys and Enter.

## With a sentence

> Connect GP4 of U1 to SDA of S1 and GP5 of U1 to SCL of S1

Name the pin and the part at both ends. If a pin has several names or numbers, you are asked which one you mean.

> Can I connect VIN of DS1 to 5V of U1?

A question gets an answer and prepares nothing.

ALCHEMAX does not guess pins from memory. If no document of the part is on record, it says so.

## "Reviewed"

You can mark a wire as reviewed. The mark disappears by itself when the wire, its net or one of its parts changes. A wire that the records speak against cannot be marked.
