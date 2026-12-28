# Your first circuit with ALCHEMAX.

This takes about 15 minutes. You need no hardware and no knowledge of electronics. Everything happens in a practice project, and nothing you do here touches your other projects.

You will look at a small light with a button, find out why it has a resistor, change the circuit, make a mistake on purpose, and let a real circuit simulator calculate it.

## 1. Add the practice project

1. Start ALCHEMAX with `npm start` and open **Projects**.
2. Find **Learn with an example** and press **Add it** at **LED indicator**.

The Electronics page opens. The line at the top shows five steps: Idea, Parts, Connections, Checks, Simulation.

![The circuit page with the LED example](images/first-circuit.png)

## 2. Read the drawing

Each box is a part. Each line is a wire. The small names at the edge of a box are its **pins**, the places where a wire can go.

| Part | What it does |
| --- | --- |
| J1 | Supplies 5 V. It stands in for a bench supply |
| SW1 | The button. It closes the circuit while it is pressed |
| R1 | A resistor of 330 Ω. It limits the current |
| D1 | The light, an LED |

The drawing shows what is connected to what. It does not show where the parts sit on a real board.

Follow the current with your finger: out of J1, through the button, the resistor and the light, and back to J1 over **ground**. If this ring is open at any place, nothing flows.

## 3. Ask why

Write into the line under the steps:

> Explain why an LED needs a resistor

The answer uses the values of this circuit. An LED holds its own voltage nearly constant, here about 1.9 V. The rest of the 5 V has to go somewhere, and without a resistor nothing would limit the current. With 330 Ω it is

(5 V − 1.9 V) ÷ 330 Ω = 0.0094 A, about 9 mA.

The document of this LED allows 30 mA.

## 4. Check the design

Press **Check the design**. ALCHEMAX compares the circuit with 38 rules. Each result is one of five kinds:

| Words | Meaning |
| --- | --- |
| Confirmed incompatibility | The records say this does not fit |
| Potential incompatibility | Something speaks against it. Read it |
| Missing evidence | Nobody can say, because a fact is not on record |
| Informational | Good to know |
| No detected issue within the implemented checks | No rule objects. **This does not mean that it is safe** |

## 5. Make a mistake on purpose

Ask about a wire that would leave the resistor out:

> Can I connect PLUS of J1 to A of D1?

The answer says what the records have against this wire, and nothing is prepared.

You can also draw it: click the pin **PLUS** of J1 in the diagram and press **Start**, choose D1 as the part it goes to, and connect it to **A**. The wire then waits under **Your drawing**. Press **Review these changes** to see what it would do, and then throw it away.

A drawn wire is a suggestion. The design changes only when you press **Accept**.

## 6. Simulate it

1. Open **Simulate**.
2. Under **In the circuit** you see which parts take part, and which model stands for each. Under **Not in the circuit** you see what is left out, and why.
3. Set the button to pressed, and press **Simulate it**.

ngspice, a real circuit simulator, calculates the voltages and the current. Compare the current with the 9 mA from step 3. It is close and not identical, because the simulator uses a curve for the LED and not one fixed voltage.

Now open the button and simulate again. The current is practically zero.

A simulation shows how the model behaves. It is no proof about a real circuit.

## 7. Change something

> Replace R1 with a 1 kΩ resistor

If your library has no such resistor, ALCHEMAX says so, and you can set the resistance at the part instead. Then look at the current again: three times the resistance gives about a third of the current, and the light is weaker.

**Undo** takes a change back.

## What you have learned

- Current needs a closed ring.
- An LED needs something that limits its current.
- Voltage divided by resistance gives current.
- "No issue found" is not the same as "safe".

## Next

- **Charging a capacitor** shows how a voltage grows over time.
- **Controller with a display** shows four wires between two chips that talk to each other.
- [The Electronics page](ELECTRONICS.md) explains everything on it.
- Before you build anything with real parts, read [what ALCHEMAX cannot see](SAFETY.md).
