# Inside Daughter: transcript

Narration of `inside_daughter.mp4` (3:56). For exact caption times, see `inside_daughter.srt`.

## The map (0:00)

Daughter is a small computer program that writes Chinese poems, one character at a time. This is what Daughter looks like inside. A character comes in on the left. Then the character passes through layer one and layer two. Each layer has two attention heads and a row of switches. After that, the pointer joins in, and Daughter chooses the next character.

## The start (0:24)

Let's follow one choice. The poem says that flowers fell, that moonlight came, and then it says flowers again. If Daughter had to write now, before any layer has worked, Daughter would add a soft ending that often follows flower. Bloom is far behind, and fall is further behind.

## Near head, layer one (0:44)

Layer one begins with the near head. A head looks back at earlier characters, and it brings something back from them. The near head gives about half of its look to the character just before. Here, that character is a full stop, so the chance of another full stop drops. This head matters as much as any part, because when we remove it, Daughter's choice changes twenty-three times in a hundred.

## Far head, layer one (1:09)

The far head works at the same time, but it looks further. It spends most of its look five or more characters back, and it tends to skip punctuation. Once the far head has added what it found, bloom rises, and the soft ending falls. We can measure that change, but we haven't traced the reason.

## Switches, layer one (1:29)

Then come the switches, which engineers call a feed-forward layer. There are one hundred and twenty-eight switches, and each switch turns on when it recognizes something. For this flower, twenty-one switches turn on, and together they lift bloom and fall. About one switch in five follows something simple, like a tag for a kind of word. We can't name most of the others.

## Near head, layer two (1:53)

Layer two has the same parts, but they read what layer one has already worked out. This near head looks at the last few characters. Usually it holds full stops back, while the near head in layer one pushes them forward. And in our poem, this is the moment when bloom takes the lead.

## Far head, layer two (2:13)

The far head in layer two does something new. If a character has appeared before, this head looks at what came right after it, about twice as much as distance would explain. So this head seems to search the poem for what happened last time. But when we blocked that search, Daughter could still copy. So we don't know yet what this search is for.

## Switches, layer two (2:34)

The second row of switches changes our choice only a little. Of all the parts, these switches matter the least, and most of them have no name yet.

## The pointer (2:44)

Now the pointer joins in. Daughter never decides first whether to write or to copy. Instead, every character that Daughter knows gets a score for being written, and every place in the poem gets a score for being copied. Then all of those scores compete in one contest. The place that holds fall scores high, because flower comes just before it, and Daughter has just read flower. So copying adds twenty-five percent to fall, and fall beats bloom.

## What we know (3:14)

So how well do we know Daughter? We know where each head looks, and we know how much each part matters. We know what the pointer does, because we tested it. But for the heads and the switches, we mostly can't say why they do what they do.

## All together (3:31)

Still, all of these parts work together, once for every character. And this is what Daughter wrote.

## The poem (3:39)

Read aloud in Mandarin, with the English on screen. The first two lines and the 花 that opens the third were given to Daughter. Daughter wrote the rest.

| Chinese | English |
|---|---|
| 花落了。 | Flowers fell. |
| 月光來了。 | Moonlight came. |
| 花落了。 | Flowers fell. |
| 我愛你。 | I love you. |
| 你唱了。 | You sang. |
| 誰來愛你。 | Who will come to love you? |
| 我愛你。 | I love you. |
