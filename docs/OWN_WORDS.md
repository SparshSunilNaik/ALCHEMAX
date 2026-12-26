# Building with ALCHEMAX using your own words

Write the way you would tell a friend who is good at electronics. You do not have to begin with a verb, know the name of a tool or spell everything correctly. This page shows real answers of the program, shortened.

## Where to write

Open ALCHEMAX. The line **Ask about this project, or say what to change** is at the bottom of the window. Press Enter to send. With no project open, the same line takes an idea.

## Start with an idea

> I want a little weather station for the balcony, but not with a battery

You get a draft. It says what was understood: "Temperature, humidity and pressure sensing", and "Left out: a battery". It also says what was **not** understood: "balcony". It names what it decided for you, here a Raspberry Pi Pico, because nothing in the idea needs a radio. Nothing exists until you press **Create this project**.

> I have an ESP32, a small OLED and a couple of buttons lying around. What could I make?

You get a few ideas, such as a tiny game console or a counter for a door. No project is made from them until you choose one.

## Talk it through

These six lines are one conversation. Each one builds on the one before.

| You write | What happens |
| --- | --- |
| the little screen is boring, what else is there? | A list of other displays, with what each one would break |
| use the second one | A proposal for the second display in that list |
| actually, keep the original resolution | It compares the pixels. The proposal waits |
| how does that affect power? | The currents before and after, and which ones nobody knows |
| don't change the enclosure yet | The enclosure stays. It warns that size and openings may no longer suit |
| show me everything that would change | Every single record, with what stays open |

Above the line you see what is **In mind**, for example: "it" is ENC1, a waiting change. Open it to look, or press **Let go of this**.

## Ask for several things at once

> lose the fan, a second knob would be nice too, and what does all that do to the power?

You get one proposal with both changes, the power before and after, and a list called **What became of your request**. If a part of your message was not understood or could not be done, it is in that list.

![The list with one line for each wish: two are prepared and wait for a decision, one is done](images/own-words.png)

> actually leave the fan in

Nothing is decided by that sentence. It tells you which tick to take away. The wires of the fan then stay too.

## When it asks back

> my pi 5 is fried and all I have here is an old pi 3, would that work in this thing?

There are several boards called Raspberry Pi 3, and they differ. So it asks which one you have, and tells you where the name is printed. It asks only when the answer would change the result.

> remove the fan or the knob

That is your choice, so you get a button for each.

## Limits and wishes

> nothing longer than 25 centimetres, and I can't spend more than 60 euros

Both are written down in your words, as proposals. Then ask:

> so are we inside those limits?

It may answer "Cannot be said", with the reason: a price is missing, or a part is longer than the box was planned for. It never calls a limit met when a value is missing.

## Three things to know

1. **Words prepare, buttons decide.** No sentence changes your design, not even "yes". You press **Accept**, and **Undo** takes it back.
2. **"At least" means that something is missing.** Then a value in the sum is not known. It is not filled with a guess.
3. **No error is not the same as safe.** The rules compare documents. They cannot see your wiring.

It will refuse some things and say why:

> can I put 12 volts on the esp?

"Do not connect it. 12 V is more than what is on record for the supply input."

It orders nothing, switches nothing on, and never writes down a reading for you. Mains electricity and battery packs you build yourself are outside what it plans.

## When it does not understand you

- Click the part on the table and write "this".
- Say one thing per message.
- Press **Change it** beside your sentence, correct it and send it again.

How well this works was measured, with the failures: [LANGUAGE_BENCHMARK.md](LANGUAGE_BENCHMARK.md). Everything you can say is listed in [NATURAL_LANGUAGE.md](NATURAL_LANGUAGE.md).
