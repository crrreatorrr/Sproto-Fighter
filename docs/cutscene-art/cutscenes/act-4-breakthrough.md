# Act 4 — Breakthrough

A door. Not a meeting. VMU is the last wall in this build. The gate splits like old code. Freed minds gather and look at the white. Nobody steps into it. The Voice, if it is anywhere, is still only a ripple. The line about a maker, if Ken keeps it, is caption under CS-10 and is not illustrated.

Shared presentation matches Act 1. Bottom 140 pixels clear. No player in frame. The white at the end of the road is empty.

---

## CS-09 — Not in This Build

**Act 4. Must. Replaces EX-09.**

**Story beat.** VMU before his bout. “You weren’t supposed to get this far. Not in this build.” He talks like the walls run through him. He does not introduce a maker, a room where someone writes the world, or an order from a person. Dialogue `story-v3-gauntlet-vela+vaudream` bout 1 pre-fight. Encounter 248, second bout, `vaudream`.

**Where it is implemented.** Same hook as EX-09. `onRoundEnd` after Morelight’s win, next opponent `vaudream`, `showCutscene(cutscenes.vmu)` then `launch` with `nextWave` and countdown. Leave abandons the gauntlet. Before: CS-08 and the mecha outro clips. After: VMU versus card. His display name in the roster is a syllabic glyph. Do not draw that glyph. Screen stays the blank gray rectangle from `public/fighters/poses/vaudream/01.png`.

**Image spec.** Three stills. Folder `vmu`. Retire the filename `02-the-creator`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-09-01-wall.png` | `public/story/vmu/11-wall.webp` |
| 2 | `public/cutscenes/cs-09-02-walls.png` | `public/story/vmu/12-walls.webp` |
| 3 | `public/cutscenes/cs-09-03-order.png` | `public/story/vmu/13-order.webp` |

**Motif.** He hovers in front of a gate that is architecture, not a window onto a person. A seam in the gate ring repeats, like a build that was not finished. His screen is empty.

**Shot 1.** Wide, as in `01-the-guard.webp`: violet eclipse, blue gate, gold inlay, VMU right of center, spikes, yellow eyes, yellow grin, blank screen. The left of the deck is empty.

**Shot 2.** Closer. The gate’s ring is made of the same stone courses as the trench, the street, the yacht deck, repeated, a collage of rooms with no labels. VMU’s blank screen reflects that collage as color only.

**Shot 3.** He tilts into a fighting hover toward the empty foreground. The gate behind him is shut. No light with a figure.

### Prompts

**CS-09 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, matching public/story/vmu/01-the-guard.webp. Violet sky #ad92f4, eclipse, huge blue gate #69d5ef, gold-inlaid deck. VMU hovers: legless blue casing, darker blue spikes, one large yellow eye and two small yellow eyes, yellow grin, diagonal yellow plate, blank gray screen, round buttons with no marks. The left of the deck is empty. Motif: the last wall. The screen has no picture and no glyph. Bottom band is deck.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no glyphs on the screen, no runes. No creator behind the gate. VMU is a floating sproto consciousness in a casing, not a robot servant. No face in the eclipse. No player character, no hero, no protagonist figure in frame.

**CS-09 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Close on VMU’s blank gray screen. It reflects only blocks of color: trench mud, cyan street, marina blue, ranch gold, mint egg, with no detail sharp enough to be a sign. The gate ring behind him repeats those same materials as stone courses. His yellow eyes are half-lidded. Motif: he has been the walls. There is no author in the reflection.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no readable reflection. No creator. No robot face. No person in the screen. No player character, no hero, no protagonist figure in frame.

**CS-09 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, violet threshold. VMU tilts forward in a fighting hover, blank screen, yellow grin, spikes. The blue gate behind him is closed. He faces the empty foreground. No one in the gate. A repeated seam in the ring. Motif: get past the wall. Faces and the screen sit above the bottom band.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No creator. No order-giver. No face in the gate. No glyphs. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-10 opens the gate after the win, still with no one in it.

---

## CS-10 — The Gate Splits

**Act 4. Must. Replaces EX-10.**

**Story beat.** VMU is tired. The door opens. He already regrets it. Ken’s taunt “Ok, enough. I’ll send you to your maker.” may be the caption under panel 3. It is not a person in the picture. The shipped after-line in the finale bout is that taunt; the picture refuses to cash it. Pickup in data: Old Build Key, a plain key, no teeth pattern that forms a letter.

**Where it is implemented.** Same hook as EX-10. `beforeBossOutro` when `form==='vmu'`, opponent `vaudream`, `settled===null`. This is before `finishMatch` writes the win, and before the outro clips `vmu-shield` and `vmu-black-hole` (`portalPull` in `src/storyAnimation.ts`). Finish calls `playOutro`. Before: VMU low over the deck, eclipse. After: shield, black hole, pull, then `onRoundEnd` and the congratulations slate (CS-27). Skip still starts the outro. The campaign-clear white step is not this scene.

**Image spec.** Three stills. Folder `vmu-after`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-10-01-low.png` | `public/story/vmu-after/11-low.webp` |
| 2 | `public/cutscenes/cs-10-02-split.png` | `public/story/vmu-after/12-split.webp` |
| 3 | `public/cutscenes/cs-10-03-key.png` | `public/story/vmu-after/13-key.webp` |

**Motif.** The ring splits with a flicker like a bad frame of pixels, not a holy ray. White is only a slit. A plain key rests on the gold inlay. No hand from the other side.

**Shot 1.** Wide. VMU hovering low, half-lidded, scuffed casing, gate still whole. The deck in front of him is empty.

**Shot 2.** The ring cracks. Inside the crack, flickering pixels of white and old cyan, no room, no desk, no figure.

**Shot 3.** A plain key on the floor. No hand. VMU banks aside, bored, screen still blank. The crack does not widen onto anyone.

### Prompts

**CS-10 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, violet eclipse threshold like public/story/vmu-after/01-the-silence.webp. VMU hovers low, scuffed blue casing, half-lidded yellow eyes, blank screen, tired. The gold-inlaid deck in front of him is empty. The blue gate is still whole. Motif: a last wall that is done talking. Bottom band is deck.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no glyphs. No creator. No face in the eclipse. VMU is not a robot servant. No player character, no hero, no protagonist figure in frame.

**CS-10 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. The blue gate ring splits. The opening is a slit of flickering pixels, white and old cyan, like a broken frame of a picture, not a hallway and not a room. No desk, no chair, no silhouette, no hand. VMU off to the side, blank screen. The deck facing the slit is empty. Motif: old code, not a visitor. Keep the slit in the upper half.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No creator, no person in the white, no face, no reaching hand from the other side. No player character, no hero, no protagonist figure in frame.

**CS-10 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, violet deck. A small plain metal key lies on the gold inlay, no letters, teeth that do not form a glyph. No hand reaches. The key lies between the empty deck and the slit. VMU banks away, bored, blank screen, yellow grin. The slit stays narrow and empty. Motif: a key to something that should have been deleted, and a door with nobody waiting.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No creator. No one inside the light. No robot. No glyphs on the key or the screen. No player character, no hero, no protagonist figure in frame.

**Continuity.** The pull animation plays next and is not redrawn here. CS-27 is the still on the congratulations slate, after the pull.

---

## CS-27 — White Step

**Act 4. Must. New.**

**Story beat.** Campaign clear. `endingDialogue` in `src/storyDialogue.ts`: a door, more than he has had since the trenches; the others stay free; the Voice says “find me,” with no attribution (`voiceQuiet` strips a speaker when the aside says so). On-screen card `Congratulations! You beat Sproto Arena!` stays in the UI (`CAMPAIGN_WIN_TITLE`). Pickups in data: Portal Compass, Freed Sproto Badge. The compass is a plain disk with a single nick, no rose, no letters. The badge is a blank disk. Freed sprotos gather and look. White eats the right side of the frame and contains no one. The step is not drawn.

**Where it is implemented.** New. `showResult` in `src/storyMode.ts` when `finaleWon` (`finishedWave` opponent is `vaudream` and the player won). Today that function only builds `storyLineList` and the title. The still would mount in `#journey-content` above that list, same 16:9 frame, caption and the congratulations title remaining outside the picture. Before: VMU outro and portal pull (`portalPull`), fight canvas. After: story route button and free-play button. God Mode unlock copy stays in `#journey-copy`. Plays on every finale win, including a replay, unless a later flag `seen: ending-still` is added. Not added now. Skip returns to the result buttons. `journal.grant` for the two pickup names can list under the picture later. The picture has no words, so the grants are not painted on.

**Image spec.** Three stills. Folder `ending`. One of them is the still that sits on the slate; the other two can play as panels first.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-27-01-gather.png` | `public/story/ending/01-gather.webp` |
| 2 | `public/cutscenes/cs-27-02-ripple.png` | `public/story/ending/02-ripple.webp` |
| 3 | `public/cutscenes/cs-27-03-step.png` | `public/story/ending/03-step.webp` |

**Motif.** A loose half-circle of freed sprotos, all the same small size, none closer to the camera than the rest. Yannix is in the back row, purple-blue and gold collar, no larger than Halloween’s red suit, Sprotel’s hat, Golden’s black suit, the Schizos pair, Artchick’s starburst hair, Osho’s red goggles, or 999’s yellow headband. They look at the white. A magenta ripple dies before the white. No one steps in.

**Shot 1.** The violet deck after the gate is open. The group in a loose half-circle at the lip. The lip itself is empty. No portrait is a celebrity photo; they are the sprites, simplified at distance.

**Shot 2.** The ripple, sourceless, breaks on the threshold and does not enter the white.

**Shot 3.** The group stays on the violet deck and looks at the white. Nobody stands in it. A plain compass disk lies on the deck, one nick in the metal pointing at the white, no markings. No heel beside it. The right third of the frame is blank white pixels, not a glow with a shape inside.

### Prompts

**CS-27 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, violet deck #ad92f4, open gate of flickering white pixels. A loose half-circle of sprotos with clear eyes, all the same small size, none in front of the others. In the back row, one purple-blue sproto with a gold collar. Among the rest, equally small: a red suit with a blue face, a Santa hat seen from the side, a black suit with yellow hair, two boxing sprotos, a yellow starburst of hair with a red jacket, red goggles, a yellow headband. The lip of the white is empty. They look at it. Do not enlarge the gold collar. Motif: minds that woke, gathered at a door. The white contains no silhouette. Bottom band is deck.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator, no figure in the white, no face in the light, no one welcoming them. No player character, no hero, no protagonist figure in frame.

**CS-27 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. The threshold where violet stone meets a hard edge of white. A magenta ripple runs across the stone and breaks apart before it touches the white. It has no face and no source. No shoe at the edge. Freed sprotos are soft shapes on the violet stone, clear-eyed, not magenta. Motif: the alarm can still speak, and it cannot cross. No subtitle for what it said.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No creator. No body for the ripple. No one in the white. No player character, no hero, no protagonist figure in frame.

**CS-27 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. The right third of the frame is flat white pixels, empty, no gradient hiding a person, no doorway inside the white, no one seen from behind. Freed sprotos stay on the violet deck and look at the white. A plain metal disk with a single nick, like a compass with no rose, no letters, no numbers, lies on the deck pointing at the white. Motif: he has a door. Bottom band on the deck side is stone. Do not put the disk in the bottom 140 pixels.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no compass rose, no numerals. No creator. No silhouette in the white. No robot. No city yet. No sign. No player character, no hero, no protagonist figure in frame.

**Continuity.** Where the white goes is Sproto Arcade, and this picture does not show it. The next game starts on the other side of the step. Sprotel’s real bar is still not this room and not this white.
