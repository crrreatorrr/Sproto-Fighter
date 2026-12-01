# Act 2 — The lies

Hints only. A party with no dock, a crown that was never real, a sketch that was only copied, two artists who drew the little ones, a host who is not the real host, and an alarm that says “find me” without a body. No creator.

Shared presentation is the same as Act 1: stills in the journey dialog, caption underneath, Next and Skip, bottom 140 pixels clear. No player in frame. A beat that was his action is the enemy looking toward the empty foreground, or an object, or the room.

---

## CS-12 — No Dock

**Act 2. Must. New.**

**Story beat.** Tidebreak Marina arrival. Dialogue `arrival:yacht`: they look happy; look at their eyes; there’s no dock; that’s the first lie. Plan chapter 3.

**Where it is implemented.** New. `scene()` in `src/storyMode.ts` when `between && encounter.stage==='yacht'`. First marina encounter is 73, `story-v1-saburdo`. `journal.mark('arrival:yacht')`. Before: Circuit result. After: Fight on 73, versus card, countdown. Captain Green is later (CS-13, encounter 83).

**Image spec.** Two stills. Folder `yacht-arrival`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-12-01-lights.png` | `public/story/yacht-arrival/01-lights.webp` |
| 2 | `public/cutscenes/cs-12-02-nodock.png` | `public/story/yacht-arrival/02-nodock.webp` |

**Motif.** Happy poses repeated. Eyes magenta. The gangway ends in water. The same wave three times.

**Shot 1.** Wide yacht, lamps, dancers, glitter. The near pier is empty and already ending. saburdo stands at the end of it, eyes magenta, looking toward the empty plank: swept blue hair, half-lidded yellow eyes, wide red smile, one yellow glove, red shoes with white soles (`public/fighters/poses/saburdo/01.png`). He is encounter 73, the first marina fight. Captain Green is a later still.

**Shot 2.** The gangway’s last plank, then water `#66d7e8` / `#397b89`. A guest’s magenta eyes in the cabin window. No land.

### Prompts

**CS-12 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. A bitcoin yacht at night, water #397b89, lamps, glitter, sprotos dancing in two repeated poses, eyes magenta. The short pier in the foreground is empty and already running out of boards. saburdo stands at the end, magenta eyes, swept blue hair, wide red smile, one yellow glove, red-and-white shoes, looking toward the empty boards. Other dancers repeat his pose. Motif: a party that looks like a way out. Bottom band is dark water.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles, no boat name. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-12 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. The end of a gangway. The last plank stops. Beyond it the same wave is repeated three times, marina blue #66d7e8. In a cabin window, one pair of magenta eyes. No shore. The left edge of the plank is empty. No shoe. Motif: the first lie, a dock that is not there.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No map. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-13 is the same boat, after Captain Green falls, and he points up instead of out.

---

## CS-17 — Never the Real One

**Act 2. Must. New.**

**Story beat.** Sun God, `story-v1-sproto2616`. Dialogue: the crown was never the real one; keep your shadow; little light. Relic guardian, not recruited. Live encounter 156, throne, not the last fight of the chapter.

**Where it is implemented.** New. `onRoundEnd` win on `story-v1-sproto2616` before `showResult`. `STORY_BOSSES` includes him for a hub ticket. Before: throne canvas, staff and sun projectile are the fight, not this still. After: result “defeated,” encounter 157.

**Image spec.** Three stills. Folder `sun-god`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-17-01-relay.png` | `public/story/sun-god/01-relay.webp` |
| 2 | `public/cutscenes/cs-17-02-crack.png` | `public/story/sun-god/02-crack.webp` |
| 3 | `public/cutscenes/cs-17-03-shadow.png` | `public/story/sun-god/03-shadow.webp` |

**Motif.** Gold rings of a relay around a crown that is already split. His eyes are clear: pride, not a puppet. His own shadow stays on the floor when the crown-light snaps.

**Shot 1.** Sun God center, sprite-accurate (blue face, yellow spiral cheeks, gold points, red mouth, blue suit, gold circles with no numerals, red staff). Crown hovering above the staff, too bright.

**Shot 2.** The crown falls in two pieces. No inscription on the inner band.

**Shot 3.** Sun God’s own shadow, long and intact. He stands in it, smaller, staff lowered. The floor in front of him is empty. The relay rings are dark.

### Prompts

**CS-17 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, throne gold #e5b65f on night #272b47. Sun God stands center: blue face, yellow spiral cheeks, small gold points on the head, red mouth, blue suit with plain gold circles and no numerals, yellow shoes, a red staff with a gold curl. Eyes yellow, not magenta. A huge cracked crown hangs in the air above the staff, blinding. The left of the frame is empty stone. Motif: a crown used as a lamp. Bottom band is stone.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No writing inside the crown. No player character, no hero, no protagonist figure in frame.

**CS-17 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. The crown has fallen into two blank gold halves on the stone. The inner band is smooth, no engraving. Sun God’s staff is lowered. The halves lie on the stone. The space in front of them is empty. He looks down at them. Motif: it was never the real one.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-17 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, throne hall gone dim. Sun God’s own shadow stretches long and solid across the floor. He stands in it, staff down, clear eyes, gold circles on the suit with no numerals. The relay rings on the walls are dark. Motif: he keeps his own shadow. No one else is in the room.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No god arriving to replace the crown. No player character, no hero, no protagonist figure in frame.

**Continuity.** The cracked-crown idea started at CS-16. It does not point at a real crown’s owner.

---

## CS-03 — The Sketchbook

**Act 2. Must. Replaces EX-03.**

**Story beat.** Handoff inside the art gauntlet. Artdude does not do origins. Artchick has the sketches. Dialogue `story-v3-gauntlet-sproto865+sproto943` bout 0 after, bout 1 before. Eggs stay. The shutdown switch does not.

**Where it is implemented.** Same hook as EX-03. `onRoundEnd` in `src/storyMode.ts`: win, `gauntlet==='art'`, next opponent `ARTCHICK` (`sproto943`). `showCutscene(cutscenes.artchickBefore)` then `launch` bout 2 with countdown. Leave abandons the gauntlet (`progress.abandonRun`, back to the map). Encounter 246, Hatchery, `story-v3-gauntlet-sproto865+sproto943`. Before: Artdude’s KO on the hatchery canvas, health refill about to happen. After: Artchick’s versus card.

**Image spec.** Three stills. Folder `artchick`, new filenames.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-03-01-not-mine.png` | `public/story/artchick/11-not-mine.webp` |
| 2 | `public/cutscenes/cs-03-02-lines.png` | `public/story/artchick/12-lines.webp` |
| 3 | `public/cutscenes/cs-03-03-guard.png` | `public/story/artchick/13-guard.webp` |

**Motif.** Stacks of sketches of sprotos. The top page is turned away. We see the blank back. No likeness. The page has no writing. Mint eggs behind, none of them a switch.

**Shot 1.** Artdude (`sproto865` sprite) holds the closed book out toward Artchick. He looks tired, not prophetic. The foreground is empty.

**Shot 2.** Artchick opens the book toward herself. We see the blank back of the page. Her eyes are clear. Eggs glow. The drawing is not shown, so it cannot be a portrait.

**Shot 3.** She raises a guard toward the empty foreground, yellow starburst hair, red jacket, the book tucked. Nursery from `01-witness.webp` without a weaponized switch.

### Prompts

**CS-03 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, mint nursery #c4d75c on #171d31, eggs with no faces. Artdude: blue fur, purple-red crest, yellow eyes, light blue shirt, dark blue legs, white shoes with red soles. He holds a closed sketchbook toward Artchick. Artchick: blue fur, tall yellow starburst hair, red eyes, red jacket, blue legs, red shoes. The space between them and the camera is empty. No switches, no consoles. Motif: a book of lines, not a birth record. Bottom band is cracked hive floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no writing on the book. No robots. No creator. No shutdown lever. No player character, no hero, no protagonist figure in frame.

**CS-03 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, mint egg light. Artchick holds an open sketchbook. She holds the open page toward herself. The camera sees the blank back of the paper. No crown, no jacket, no portrait. Her red eyes are clear. Eggs behind them. Motif: she knows the lines.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no handwriting. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-03 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Artchick in a fighting guard, sketchbook tucked under one arm, yellow starburst hair, red jacket, red shoes. She faces the empty foreground in the mint nursery. Eggs and roots, no machinery. Motif: the sketch is the stake, and it is not on screen as writing. Faces in the upper half. Floor empty at the bottom.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-04 is the same room after she falls, book open.

---

## CS-04 — Only a Copy

**Act 2. Must. Replaces EX-04.**

**Story beat.** Artchick’s after. She only copied the sketch. Nick and Juicy drew the lines, not the cage. Dialogue bout 1 win and after. Pickup in data: Artchick’s Sketch.

**Where it is implemented.** Same hook as EX-04. `onRoundEnd` win when `gauntlet==='art'` and the finished opponent is `sproto943`, `showCutscene(cutscenes.artchickAfter)` then `showResult`. Before: her growth-form outro can have played (`art-fusion`, `mega-woman-growth` in `src/storyAnimation.ts`). After: result slate, then the route leaves the Hatchery toward Verse only on the map’s next step (encounter 247). The still may show her large for one panel, then her own sprite size.

**Image spec.** Three stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-04-01-down.png` | `public/story/artchick/14-down.webp` |
| 2 | `public/cutscenes/cs-04-02-copy.png` | `public/story/artchick/15-copy.webp` |
| 3 | `public/cutscenes/cs-04-03-doodles.png` | `public/story/artchick/16-doodles.webp` |

**Motif.** She holds two pages toward herself. We see only the blank backs. Wordless doodles of tiny sprotos, not a portrait, Doodles of tiny gremlins, no letters, point along the floor toward a crack of verse-violet light.

**Shot 1.** She is still enlarged, armor of light cracking back to her red jacket, kneeling. The floor beside her is empty. No report, no clipboard.

**Shot 2.** Close on the two sketches in her blue hands. Blank paper. Her face soft, owning the copy.

**Shot 3.** Wide. Tiny gremlin doodles scattered on the floor like a path. A violet slit of light at the far root arch. She points at the light, not at a person.

### Prompts

**CS-04 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, mint nursery. Artchick kneels, shrinking out of a larger glowing silhouette back into her own body: yellow starburst hair, red jacket, blue fur, red shoes. The glow is cracking like eggshell light, not metal armor. The floor a pace away is empty. No clipboard, no paper with writing. Motif: the big form was a fight, and it is over. Bottom band is floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. She is not a machine. No player character, no hero, no protagonist figure in frame.

**CS-04 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Close on Artchick’s blue hands holding two sheets with the drawn side toward her. The camera sees blank backs. No crown, no jacket, no portrait. Her face at the edge, red eyes, sorry and steady. Motif: she only copied. No signature.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no handwriting. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-04 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, hatchery. Small wordless doodles of tiny sprotos, big heads, no letters, scattered on the floor in a path. Artchick points toward a narrow slit of verse-violet light #ad92f4 in a far arch. She is the only one looking. Motif: follow the doodles. Nobody stands in the light.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No figure in the violet slit. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-05 opens on that violet light, now a road.

---

## CS-05 — Little Guys

**Act 2. Must. Replaces EX-05.** Panel 1 is the verse arrival the hook currently swallows. Not a second scene.

**Story beat.** `arrival:verse` plus Nick’s pre-fight. They are not projections of a real Nick and Juicy. He goes first. Encounter 247, `story-v3-gauntlet-nick+guest07`.

**Where it is implemented.** Same hook as EX-05. `openingFor` returns `cutscenes.nickJuicyBefore` when `gauntlet==='nick-juicy'`. `scene()` never builds the verse slate, so `arrival:verse` does not mount. This still’s first panel carries that beat inside the same `showCutscene`. Before: Hatchery clear result (Artchick). After: `encounterPreview` and launch of Nick, versus card, countdown. Stage scenery for the causeway is `18-verse-red-sun-asteroid-causeway`. `journal.mark('arrival:verse')` does not run today because of the early return. A later wiring can mark it when panel 1 shows. Do not add that mark in this PR.

**Image spec.** Four stills. Folder `nick-juicy`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-05-01-threshold.png` | `public/story/nick-juicy/11-threshold.webp` |
| 2 | `public/cutscenes/cs-05-02-meet.png` | `public/story/nick-juicy/12-meet.webp` |
| 3 | `public/cutscenes/cs-05-03-glove.png` | `public/story/nick-juicy/13-glove.webp` |
| 4 | `public/cutscenes/cs-05-04-first.png` | `public/story/nick-juicy/14-first.webp` |

**Motif.** The road becomes a red-sun causeway. A hairline seam in the tiles repeats. No “real” copies of the fighters standing behind them.

**Shot 1.** An empty violet lip. The step is bare stone. Light beyond is only sky, no figure. Nick and Juicy are the next panels. Golden Sproto is not here. His still is CS-25.

**Shot 2.** Red sun, asteroids, cracked causeway as in `01-projections.webp`. Nick short, red crest, red gloves, blue shorts. Juicy taller, blue, orange muzzle. Both clear-eyed. They look toward the empty causeway in the foreground.

**Shot 3.** Nick’s red glove large in the foreground. Over his shoulder, Juicy waits. No memory-ghost.

**Shot 4.** Nick steps toward the empty foreground. Juicy hangs back. The guard he is walking at is not drawn.

### Prompts

**CS-05 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. The lip of Verse Gate, violet #ad92f4, a stone road ending in open sky. The stone lip is empty. No one stands on it. The sky has no person in it. No black suit, no yellow fur. A thin seam repeats in the tiles. Motif: a door, or not a door. Bottom band is stone.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No face in the sky. No figure waiting in the light. No player character, no hero, no protagonist figure in frame.

**CS-05 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, matching the red-sun asteroid causeway of public/story/nick-juicy/01-projections.webp. Nick: short blue sproto, red spiky crest, huge yellow eyes with red rims, red gloves, blue shorts. Juicy: taller blue body, swept blue hair, yellow eyes, orange muzzle. Both have clear eyes, not magenta. The left of the causeway is empty. They look that way. No ghost doubles, no projections, no extra copies of their faces. Motif: two fighters, not echoes of makers.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No hologram copies. No player character, no hero, no protagonist figure in frame.

**CS-05 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, red sun. Nick’s red glove fills the foreground, over his shoulder. Juicy stands further down the cracked causeway, blue, orange muzzle, watching. The glove’s highlight is empty color, not a face. Motif: a choice in a fist, not a memory someone installed. No glyphs.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-05 panel 4**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, red-sun causeway. Nick steps toward the empty foreground, fists up, red gloves, red crest. Juicy stays behind Nick, arms loose. No one is drawn in front of Nick. Asteroids, cracked tile, a repeated seam. Motif: Nick goes first. Faces above the bottom band.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-06 is the same pair after both bouts, dragon and empty shell.

---

## CS-06 — Not You

**Act 2. Must. Replaces EX-06.**

**Story beat.** They drew the gremlins, the little ones, not him. Juicy names Morelight as loud, not as a maker. Pickup: Gremlin Doodle. `afterNickJuicy`.

**Where it is implemented.** Same hook as EX-06. `onRoundEnd` win on `gauntlet==='nick-juicy'` then `showCutscene` then `showResult`. Before: Juicy’s robot-form defeat (`juicy-robot`). The still shows him **out** of that shell. After: result, then Morelight’s opening (CS-07) when the player continues, because the next encounter is the final gauntlet and `openingFor` catches it. Health has already refilled between Nick and Juicy; this still is after Juicy.

**Image spec.** Three stills.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-06-01-out.png` | `public/story/nick-juicy/15-out.webp` |
| 2 | `public/cutscenes/cs-06-02-doodle.png` | `public/story/nick-juicy/16-doodle.webp` |
| 3 | `public/cutscenes/cs-06-03-loud.png` | `public/story/nick-juicy/17-loud.webp` |

**Motif.** An empty metal shell, clearly unoccupied. Juicy’s real body is the blue sprite. A tiny gremlin doodle winks, no letters. They point along the road toward a distant ice-blue glow, and Morelight is not drawn yet.

**Shot 1.** Observatory rings, gold. Nick sits on a tired dragon (the mount from the nick sheets, creature, not a robot). Juicy stands beside a kneeling empty shell. They face an empty deck.

**Shot 2.** Juicy’s hand holds a scrap. The doodle is a tiny sproto who winks. Blank paper.

**Shot 3.** Wide. Nick, the dragon, and Juicy look down the road. Ice-blue light at the vanishing point. No host yet. The near road is empty.

### Prompts

**CS-06 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. Event Horizon Observatory, gold rings, violet sky. Nick sits on a tired dragon, the dragon a creature with scales, not a machine. Nick is the short blue sproto with a red crest and red gloves. Juicy stands as himself: taller blue body, orange muzzle, yellow eyes. Beside him an empty metal shell kneels, hatch open, nobody inside, no faceplate. They face the empty foreground. Motif: the spectacle is over. The minds are the sprotos. Bottom band is deck.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. Do not draw Juicy as a robot. The shell is empty. No creator. No writing on the shell. No player character, no hero, no protagonist figure in frame.

**CS-06 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Close on Juicy’s blue hand holding a small scrap of paper. On it, a tiny ink doodle of a winking gremlin sproto, big head, one eye shut. The paper has no writing. Observatory gold light. Motif: a doodle that is alive in the ink and still not a person who built anyone.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no handwriting, no signature. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-06 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Wide causeway. Nick on the dragon and Juicy on foot look toward a far ice-blue glow #69d5ef. No one stands in that glow. Motif: the next room is loud, and it is not in frame yet. Empty deck along the bottom.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots as people. No creator. Do not draw Morelight yet. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-07 puts Morelight on that ice-blue deck.

---

## CS-07 — Loud Enough

**Act 2. Must. Replaces EX-07.**

**Story beat.** Morelight before the fight. Ranch-show loud, not a sermon about why sprotos were created. Dialogue `story-v3-gauntlet-vela+vaudream` bout 0. Encounter 248, `vela`.

**Where it is implemented.** Same hook as EX-07. `openingFor` when `gauntlet==='final'` and opponent is `vela`. `openingCutscene` then launch. Stage feel: Iceblue Event Horizon, `public/story/morelight/01-the-horizon.webp`. Before: Nick/Juicy result. After: Morelight versus card.

**Image spec.** Three stills. Folder `morelight`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-07-01-stage.png` | `public/story/morelight/11-stage.webp` |
| 2 | `public/cutscenes/cs-07-02-ask.png` | `public/story/morelight/12-ask.webp` |
| 3 | `public/cutscenes/cs-07-03-fists.png` | `public/story/morelight/13-fists.webp` |

**Motif.** He is small and the sky is a show: black hole, portals, too much light. A plain mic stand with no logo. He is the sprite, not a giant yet. The giant and the mecha belong to the fight animations, not this entrance.

**Shot 1.** Wide. Morelight tiny on the deck, arms out, bow tie, yellow belly. The sky performs. The near edge of the deck is empty.

**Shot 2.** Morelight grins toward the empty foreground, one hand open, not kind, not holy.

**Shot 3.** Floor-level fists, matching the energy of `04-stand-your-ground.webp`, without a sermon. Mic stand empty beside him.

### Prompts

**CS-07 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, matching public/story/morelight/01-the-horizon.webp. Ice-blue deck, black hole, portals, floating isles, violet sky. Morelight is small: round blue body, blue swept hair, yellow eyes, red mouth, yellow belly, red bow tie, arms thrown wide like a host. A plain mic stand with no logo. The near edge of the deck is empty. Motif: a show big enough to be a lie. Morelight is not a giant in this picture. Bottom band is the stone lip of the deck.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No face in the black hole. No player character, no hero, no protagonist figure in frame.

**CS-07 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, ice-blue event horizon. Morelight extends an open hand toward the empty foreground and grins, small blue body, yellow belly, red bow tie, yellow eyes. The portal light is behind him and empty of people. Motif: he might answer, and he might not. No choir, no scripture, no tablets.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No holy figure. No player character, no hero, no protagonist figure in frame.

**CS-07 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Floor-level. Morelight’s small blue fists raised, yellow belly, red bow tie, under a tilted portal and the black hole. An empty mic stand beside him, no logo. Motif: the first move is a fight, on a stage. The bottom corner is empty stone. No shoes. Keep faces and fists above the bottom band.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No face in the sky. No player character, no hero, no protagonist figure in frame.

**Continuity.** The fight grows him and puts him in a suit. CS-08 is after that suit dies.

---

## CS-08 — Here to Have Fun

**Act 2. Must. Replaces EX-08.**

**Story beat.** After the mecha. “I’m not the real Morelight. I’m here to have fun.” He walks off. The question has no answer and no listener in the picture. Pickup in data: Ranch Mic.

**Where it is implemented.** Same hook as EX-08. `beforeBossOutro` (`src/storyMode.ts`), called from `src/main.ts` when the player has won, `storyBoss.form==='mecha'`, opponent `vela`, `settled===0`. The win is already stored. Finish runs `playOutro`: `morelight-ejection`, `morelight-wizard`, `morelight-exit`. Before: mecha on the iceblue deck, cockpit fill `#111d34` in the animation. After: those outro clips, then the VMU cutscene (CS-09) on the next bout’s pre-launch. The still shows the shell dead and Morelight himself walking away in the small sprite.

**Image spec.** Three stills. Folder `morelight-mecha`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-08-01-hatch.png` | `public/story/morelight-mecha/11-hatch.webp` |
| 2 | `public/cutscenes/cs-08-02-not-him.png` | `public/story/morelight-mecha/12-not-him.webp` |
| 3 | `public/cutscenes/cs-08-03-walkoff.png` | `public/story/morelight-mecha/13-walkoff.webp` |

**Motif.** A dead blue-gold shell. A plain mic still hot, no mark, lying on the deck. He leaves toward the side, not toward a throne.

**Shot 1.** Shell slumped, hatch open, empty. Morelight sits on the lip, small, bow tie, breathing.

**Shot 2.** He stands in front of the dead suit, palms open, a shrug, toward an empty deck. Nobody else.

**Shot 3.** He walks off the deck edge into side light. The mic lies behind him. The deck he leaves is empty. The road to VMU’s violet gate is a thin line, empty.

### Prompts

**CS-08 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, ice-blue event horizon. A large blue-and-gold mecha slumps, hatch open, cockpit dark #111d34 and empty. Morelight sits on the hatch lip at his normal small size: blue body, yellow belly, red bow tie, yellow eyes. He is not the machine. The deck in front of the shell is empty. Motif: the armor is done. Bottom band is deck.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no warning labels. No creator. Morelight is a sproto, not a robot. The suit is empty. No player character, no hero, no protagonist figure in frame.

**CS-08 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Morelight stands small in front of the dead suit, palms open, a shrug, red bow tie, yellow belly. He faces the empty deck. No third person. The black hole behind them contains no face. Motif: he is not the real host, and he is not introducing one.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No creator, no maker stepping out, no silhouette in the suit. No robots as people. No player character, no hero, no protagonist figure in frame.

**CS-08 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, ice-blue deck. Morelight walks off the side of the platform, small, bow tie, not looking back. A plain microphone lies on the stone, no logo, no letters, still warm in the light. The deck he leaves is empty. A thin path leads toward a distant violet gate with nobody on it. Motif: he came to have fun, and he left. Bottom band is empty stone.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No creator waiting at the gate. No robots. No face in the sky. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-09 is that violet gate, with VMU, and still no one behind him.

---

## CS-23 — Find Me

**Act 2. Must. New.**

**Story beat.** Schizos, `story-v1-sproto1625`. Two bodies, one life. The alarm says “find me.” Nobody names who. Pickup: Cracked Mirror. Dialogue after-lines. Live encounter 229, Hatchery. The draft’s “Find me” lands here, and the live route agrees.

**Where it is implemented.** New. `onRoundEnd` win on `story-v1-sproto1625` before `showResult`. Paired fighter: `sproto1625` and `sproto1625-companion`. Recruitable (one unlock). Before: duet fight in the hive. After: result, encounter 230. The Voice is a ripple between them. Do not draw a speaker. The mirror shows the pair cracked into each other, not a third face.

**Image spec.** Three stills. Folder `schizos`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-23-01-pair.png` | `public/story/schizos/01-pair.webp` |
| 2 | `public/cutscenes/cs-23-02-ripple.png` | `public/story/schizos/02-ripple.webp` |
| 3 | `public/cutscenes/cs-23-03-mirror.png` | `public/story/schizos/03-mirror.webp` |

**Motif.** Two bodies flinch at the same instant. A magenta ripple crosses the gap and dies. The mirror is cracked and wordless.

**Shot 1.** Yellow-spiked boxer and blue-haired companion, both clear-eyed now, both red-gloved, standing as a pair, looking toward the empty foreground. Hive eggs far.

**Shot 2.** They both look up at empty air. The ripple has no source.

**Shot 3.** A hand-mirror on the ground, cracked. The glass shows a smear of the pair, yellow spikes and blue hair broken across each other. No third face. Nobody’s hand reaches for it.

### Prompts

**CS-23 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, hatchery #171d31 and mint #c4d75c. Two sprotos stand as one pair. First: yellow spiked hair, red gloves, blue legs, red mouth, red shoes. Second: blue hair with a yellow streak, red gloves, yellow legs, red-and-blue top, red shoes. Both have clear eyes, not magenta. They face the empty foreground. Motif: two bodies, one mind just back. Eggs far behind. Bottom band is floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. Do not merge them into one body. No player character, no hero, no protagonist figure in frame.

**CS-23 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. The pair look up. The space above them is empty. A thin magenta ripple crosses that empty space and is already breaking. It has no face, no mouth, no mask, no body. Motif: three words from nowhere, and nowhere is all you show.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No speaker. No subtitle. No player character, no hero, no protagonist figure in frame.

**CS-23 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. A small cracked hand-mirror lies on hive floor. In the glass, a broken smear of the pair only: yellow spikes and blue hair. No crown, no red jacket, no third face. No hand reaches for the mirror. The pair stand soft in the background, clear-eyed. Motif: a face that is almost yours, unlabeled.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no writing on the mirror. No robots. No creator. No extra face besides the smear. No player character, no hero, no protagonist figure in frame.

**Continuity.** VMU will taunt the same three words later. He still does not explain them. The mirror joins the shelf in CS-28.
