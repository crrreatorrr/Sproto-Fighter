# Act 1 — Waking

Stills for the climb itself: a mind notices it is not the route, and other minds come loose. Prompts are self-contained. Paste one prompt, get one 1280×720 picture.

Shared presentation, unless a scene says otherwise: full-bleed still in `#journey-dialog` via `showCutscene` / `mountStoryCutscene` (`src/storyMode.ts`, `src/storyCutscene.ts`). 16:9 art, caption under the picture, not on it. Next advances. Skip ends the scene. Untimed. Plays again whenever the hook runs. The ten registered scenes can also be opened from the Cutscene viewer. New scenes cannot, until a later PR adds them to the `cutscenes` record. Progress save is `sproto-arena-story-v3`. Dialogue seen-flags are `sproto-arena-story-v4` and do not gate these pictures. Bottom 140 pixels of the art stay clear of faces and the key prop.

Who may be drawn. CS-01 is the only cutscene before the first fight. High Sproto may appear in those four panels, and only there. From CS-02 on, the picture is enemies, objects, and rooms. The foreground can be the empty floor where he would stand. No hero, no hand, no shadow, no silhouette, no reflection of him. Fat Head Dave is never drawn.

---

## CS-01 — Mud Wake

**Act 1. Must. Replaces EX-01.**

**In frame.** Pre-first-fight. High Sproto may be drawn. No other player.

**Story beat.** High Sproto comes to in the Mudline Trenches. Rain, mud, a crowd on the ridge that never gets closer, all facing one way. He does not remember yesterday. He feels borrowed: a mind that does not belong to the program. Plan: game story “Start”; dialogue beat `opening` in `src/storyDialogueData.ts`; on-screen card already in that beat, which stays in the UI and out of the picture.

**Where it is implemented.** Same hook as EX-01. `openingFor` in `src/storyMode.ts` returns `cutscenes.trenches` when the encounter is `trenchesOpening`: `STORY_ENCOUNTERS.find(stage==='trenches' && opponent==='mox')`. Live encounter 1, id `story-v1-mox`, chapter 1. `scene()` calls `openingCutscene`, which calls `showCutscene`. Before: story map, or Continue. After: `encounterPreview`, then `launch` of the Yannix bout with the versus card (`createVersusScreen`) and the countdown. Skip and the last Next both call that finish. Not once-only. Caption will sit in `.story-cutscene-caption` under the art. The kicker and title stay in `#journey-kicker` / `#journey-title`, above the picture.

**Image spec.** Four stills. New names, so the old WebPs stay until a later edit of `src/trenchesCutscene.ts` `panels[].art`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-01-01-mud-wake.png` | `public/story/trenches/11-mud-wake.webp` |
| 2 | `public/cutscenes/cs-01-02-ripple.png` | `public/story/trenches/12-ripple.webp` |
| 3 | `public/cutscenes/cs-01-03-ridge.png` | `public/story/trenches/13-ridge.webp` |
| 4 | `public/cutscenes/cs-01-04-reach.png` | `public/story/trenches/14-reach.webp` |

**Motif.** A repeated ripple, and magenta only in the eyes on the ridge. No headset, no relay, no receiver.

**Shot 1.** Night trench, rain, practical lamps `#ecb765` on concrete `#142b42`. High Sproto ankle-deep, small in the left third, looking at his own hands. Far skyline in cyan. A floodgate in the middle distance. His eyes are his own (yellow, red pupils), not magenta. Expression: lost, not angry. Bottom 140 pixels are water and mud only.

**Shot 2.** Closer on the puddle. His reflection holds a ripple that repeats in three identical rings, as if the splash never started. His face is in the water. No second person.

**Shot 3.** From the waterline, High Sproto hides at a pipe in the left foreground. On the ridge, four gripped sprotos walk in lockstep, eyes magenta, tear on Yannix (purple-blue, gold collar). The others are generic blue-furred fighters in the same style, not new species. They all face one direction. No devices.

**Shot 4.** High Sproto stands, one hand out toward Yannix, who is now close, still magenta-eyed, about to step down. High’s mouth is closed. The alarm is only the other man’s eyes.

### Prompts

**CS-01 panel 1**

Pixel-art story still for Sproto Arena, matching the shipped cutscene stills in public/story/ and the 1280×720 stage panoramas. Aspect 16:9, 1280×720. Crisp chunky pixels, visible square pixels, nearest-neighbor edges, dithered light, no anti-aliasing, no soft painting, no 3D, no photo. Thick black contour around every character. Side-view fighting-game stage, horizon in the upper half, floor band in the lower third. Sprotos are consciousnesses: big-headed, small-bodied, blue-furred fighters with flat colors. They are not machines. High Sproto, when in frame: blue fur, yellow jagged crown-hair, half-lidded yellow eyes with red pupils, wide red mouth held closed, red jacket, white cuffs, dark shoes. When a mind is still gripped, only the eyes glow magenta. The Voice has no body and no face. Colors to hold: night ink #070911, #0b0d18, #081326; trench concrete #142b42 and mud #685143; lamp gold #ecb765 and trench accent #d6a05c; circuit cyan #64d7df in the far skyline only.

Scene: rainy night trench. High Sproto stands ankle-deep at the left, looking at his open hands, lost. Floodgate mid-frame. Cyan city far away. Lamps. He is small against the walls. Water and mud only in the bottom band. Motif: the world is already going, and he has just noticed he is in it.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames. Do not depict sprotos as robots, androids, cyborgs, or metal people. No creator, no maker, no author, no god on a throne, no face in the sky, no figure watching from outside the world. No headsets, no earpieces, no radios. No player other than High Sproto.

**CS-01 panel 2**

Pixel-art story still for Sproto Arena, matching the shipped cutscene stills in public/story/ and the 1280×720 stage panoramas. Aspect 16:9, 1280×720. Crisp chunky pixels, visible square pixels, nearest-neighbor edges, dithered light, no anti-aliasing, no soft painting, no 3D, no photo. Thick black contour around every character. Side-view. Sprotos are big-headed blue-furred fighters, not machines. High Sproto: blue fur, yellow jagged crown-hair, half-lidded yellow eyes with red pupils, wide red mouth, red jacket, white cuffs, dark shoes.

Scene: close on a trench puddle. High Sproto’s face reflected in lamp-gold water. Three identical ripple rings frozen in a row, the same splash repeating. Rain streaks. No second character. Motif: a loop in the water.

NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI. Do not depict sprotos as robots. No creator, no maker, no face in the sky, no headset. No player other than High Sproto.

**CS-01 panel 3**

Pixel-art story still for Sproto Arena, matching public/story/trenches/03-march.webp in pixel density but with no letters anywhere. Aspect 16:9, 1280×720. Crisp chunky pixels, black contours, dithered rain. Side view from the waterline. High Sproto crouches behind a pipe at the left, red jacket, yellow crown-hair, his own yellow eyes. On the ridge, four sprotos walk in exact lockstep through floodwater, all facing the same way, eyes glowing magenta and nothing else glowing. One is Yannix: purple-blue fur, tall hair, gold collar, dark vest, a tear on his cheek. The other three are ordinary blue-furred fighters in simple clothes. Cyan city and gold lamps behind. Motif: a route, not a march of machines.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No headsets, no earpieces, no antennas, no robots. No creator figure. No writing on clothes. No player other than High Sproto.

**CS-01 panel 4**

Pixel-art story still for Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, dithered trench rain, colors #142b42, #685143, #ecb765. High Sproto stands in the flood, red jacket, yellow crown-hair, mouth closed, one hand extended. Yannix is a step away, purple-blue, gold collar, eyes still magenta, about to come down off the ridge. Floodgate and rain behind. Faces sit in the upper-middle of the frame. The bottom band is only water. Motif: he will knock the alarm loose, and he does not want to.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No headsets. No robots. No creator. No face for the Voice. No player other than High Sproto.

**Continuity.** Next still is CS-02, after this fight. Yannix’s eyes are still magenta here. The ripple pattern returns there, broken.

---

## CS-02 — First Quiet

**Act 1. Must. Replaces EX-02.**

**Story beat.** First mind set loose. Live game gives that win to Yannix. This still is after the first fight, so the player is not drawn. Yannix’s own eyes clear and he walks the empty path. Dialogue `story-v1-mox` after-lines stay in the caption: he forgot he had legs. The plan’s Halloween “same night” beat is CS-24, not this scene.

**Where it is implemented.** Same hook as EX-02. `onRoundEnd` in `src/storyMode.ts`: winner is the player, encounter is `trenchesOpening`, `showCutscene(cutscenes.yannix)` then `showResult`. Before: the match outro on the 1280×720 canvas, Yannix down. After: result slate “recruited,” Next goes to encounter 2. Leave returns to the map. Skip skips the stills, not the win. Journal does not store this scene.

**Image spec.** Three stills. Folder `yannix`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-02-01-legs.png` | `public/story/yannix/11-legs.webp` |
| 2 | `public/cutscenes/cs-02-02-splash.png` | `public/story/yannix/12-splash.webp` |
| 3 | `public/cutscenes/cs-02-03-up.png` | `public/story/yannix/13-up.webp` |

**Motif.** Magenta dies in the eyes. One splash finally finishes, and two older rings stay frozen beside it.

**Shot 1.** Drainage floodgate, rain, the room from `public/story/yannix/01-awake.webp` without the receiver. Yannix kneels alone, looking at his own feet, eyes yellow, not magenta. The floor behind him is empty. This is his waking, not a second figure helping him up.

**Shot 2.** The water at the gate: two frozen ripple rings and one ring still opening. A seam in the concrete, unlabelled, like a crack in the set. No figure in the seam.

**Shot 3.** Yannix walks up out of the water alone, eyes clear. Ridge empty. Lamps. The path toward the camera is empty stone.

### Prompts

**CS-02 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, dithered rain, trench night #142b42, lamps #ecb765, matching public/story/yannix/01-awake.webp. Yannix kneels in floodwater at a drainage gate: purple-blue fur, tall swept hair, yellow eyes with no magenta, gold collar, dark blue vest. He looks at his own feet, awake and embarrassed. The deck behind him is empty. No object in Yannix’s hands. Bottom band is water.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No receiver, no headset, no robot. No creator. The Voice has no body. No player character, no hero, no protagonist figure in frame.

**CS-02 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, trench water and a concrete seam. No characters in the middle. At the edge, only Yannix’s gold collar, cropped. No second sleeve. In the water, two identical frozen ripples and one ripple still opening. A hairline crack in the wall with darkness behind it and no one standing there. Motif: the loop misses one beat.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No face in the crack. No creator. No machines with faces. No player character, no hero, no protagonist figure in frame.

**CS-02 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, rainy trench. Yannix walks up out of the water alone toward a higher path. His eyes are ordinary yellow. The ridge behind him is empty. The path in front of the camera is empty stone. Gold lamps, cyan city far off. He is small in the frame. Motif: one way up, on his own feet.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No magenta eyes. No player character, no hero, no protagonist figure in frame.

**Continuity.** The Circuit still (CS-11) is SISMA, not Yannix. The seam returns at Verse, wider.

---

## CS-11 — The Route

**Act 1. Must. New.**

**Story beat.** Circuit Gate. The city is a route, not a home. Dialogue beat `arrival:circuit`: everybody walking the same street; the Voice says back in line, and is not given a body. Plan chapter 2. The face that has stepped off the route is SISMA, the first Circuit fight (`story-v1-sisma`, encounter 37). Yannix stays in the trenches.

**Where it is implemented.** New. There is no illustrated cutscene on this entrance. `showResult` sees the next encounter’s stage change and calls `scene(next, true, from)`. `scene()` builds a `.story-slate` because `openingFor` is empty for Circuit. The new still would mount with `showCutscene` at the start of that `scene()` when `between && encounter.stage==='circuit'`, then fall through to the existing Fight button. First Circuit encounter is 37, `story-v1-sisma`. `journal.mark('arrival:circuit')` already runs here. Before: trenches result. After: slate or Fight on encounter 37, then versus card. On-screen card “NOBODY LEAVES THE ROUTE.” stays in the UI, not in the art. Once per arrival, and again if the player re-enters the chapter from the map (`kind==='return'` can use panel 1 only).

**Image spec.** Two stills. New folder `circuit`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-11-01-street.png` | `public/story/circuit/01-street.webp` |
| 2 | `public/cutscenes/cs-11-02-leash.png` | `public/story/circuit/02-leash.webp` |

**Motif.** The same street arrow, repeated, with no readable glyph: chevrons worn into the tile, not painted letters. A magenta ripple in the air above the crowd, sourceless.

**Shot 1.** Day-neon avenue, accent `#64d7df`, wet tile, crowds of gripped sprotos all walking one direction, eyes magenta. They walk toward the empty foreground. SISMA has stepped out of the line: blue fur, swept blue hair, wide red mouth, yellow eyes clear of magenta, yellow gloves and shoes, a plain yellow disk on the chest with no letters. He looks back at the route. Sprite: `public/fighters/poses/sisma/01.png`. The shipped disk reads as letters. This still leaves it blank.

**Shot 2.** Closer. The tile repeats one chevron every few steps. Above the heads, a thin magenta shimmer with no body. SISMA looks up into it. No one stands at his shoulder.

### Prompts

**CS-11 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, dithered neon. Circuit Gate avenue, cyan #64d7df and night ink #081326, wet pavement. A crowd of blue-furred sprotos walks toward the camera, eyes magenta. The near pavement is empty. SISMA has stepped out of the route and looks back: blue fur, swept blue hair, wide red mouth, clear yellow eyes, yellow gloves and shoes, a blank yellow disk on the chest with no letters. Motif: a route. Chevrons in the tile are worn grooves, not symbols and not letters. Bottom band is empty pavement.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles, no signs with writing. No robots. No creator. No face in the shimmer. No player character, no hero, no protagonist figure in frame.

**CS-11 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Low angle on wet cyan street tile with the same chevron groove repeated three times, grooves only, not glyphs. No face in the upper left. A thin magenta ripple in the empty air above the crowd, with no source and no body. SISMA, blue fur, swept blue hair, wide red mouth, clear yellow eyes, blank yellow chest disk with no letters, looks up into that empty air. Motif: an alarm with nowhere to stand.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No mask. No headset. No player character, no hero, no protagonist figure in frame.

**Continuity.** The marina lie (CS-12) is the next region. The ripple stays faceless.

---

## CS-13 — Not in the Water

**Act 1. Should. New.**

**Story beat.** Captain Green, Relic guardian, Tidebreak Marina. He is not fully held. Victory advances the story and does not recruit him (`isStoryRecruitable` is false for `sproto3215`). Dialogue `story-v1-sproto3215`: whoever High is after is not in the water; keep climbing. Plan chapter 3 closer, live encounter 83, not the last marina fight.

**Where it is implemented.** New. After `onRoundEnd` win on encounter id `story-v1-sproto3215` (stage `yacht`, chapter 3, index 82), before `showResult`. Same shape as the Yannix branch: a `showCutscene` inserted beside that id. Before: Captain down on the marina canvas (`public/stages/higgsfield/yacht.png` family, water `#397b89`, deck `#bea57b`). After: result slate, “defeated” not “recruited,” Next continues encounter 84. Hub boss ticket uses `STORY_BOSSES` in `src/hub/config.ts`. No new save key.

**Image spec.** Two stills. Folder `yacht-green`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-13-01-deck.png` | `public/story/yacht-green/01-deck.webp` |
| 2 | `public/cutscenes/cs-13-02-climb.png` | `public/story/yacht-green/02-climb.webp` |

**Motif.** A party that continues behind him, and open water with no far dock. He points up, not out to sea.

**Shot 1.** Night deck, strings of warm lamps, gripped guests with magenta eyes still dancing in the deep background, looped poses. Captain Green in the foreground: green hair, blue mask, yellow suit, red cape, clear eyes, pride, not puppet. He looks toward the empty foreground. No shore. No second fighter.

**Shot 2.** Captain points up a stair off the deck, toward the empty foreground. The sea is a flat repeating pattern of the same wave.

### Prompts

**CS-13 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. Tidebreak Marina at night. Water #397b89, deck #bea57b, lamps warm gold. Captain Green stands on the deck: green swept hair, blue domino mask, yellow eyes, red mouth, yellow suit, red cape, red gloves and boots, a blank shield on the chest with no emblem and no letter. Eyes not magenta. He faces the empty foreground. Far behind, a few sprotos dance in a repeated pose, eyes magenta. No land on the horizon. Motif: a party with no dock.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No writing on the cape or the shield. No player character, no hero, no protagonist figure in frame.

**CS-13 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Captain Green, same costume, points up a stair that leaves the yacht, toward the camera. The near end of the stair is empty. The sea is three copies of the same wave. Magenta eyes only on tiny background guests. Bottom band is deck planks. Motif: the way out is up, not across the water.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No map. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-12, the arrival, is the wide lie. This is the guardian after the lie has been stood in. Ranch sunset is later.

---

## CS-14 — Sunset That Does Not Move

**Act 1. Must. New.**

**Story beat.** Sproto Ranch. Dialogue `arrival:ranch`: nice light, it isn’t going anywhere; somebody hosts a show out here, loud, you’ll hear him before you see him. Plan chapter 4. The sun is the loop. The sproto who has noticed the sun is stuck is Osho, the first Ranch fight (`story-v1-osho`, encounter 109). Not Yannix.

**Where it is implemented.** New. Same entrance as CS-11, for `encounter.stage==='ranch'` inside `scene()` when `between` is true. First ranch encounter is 109, `story-v1-osho`. `clear:ranch` still fires from the previous chapter’s handoff via `clearDialogue('throne')` wait: leaving throne calls `clearDialogue` of the **from** stage. Entering ranch happens when the previous encounter’s stage differs. `journal.mark('arrival:ranch')`. Before: throne result. After: Fight on encounter 109. The distant show is a glow and a dust thump, not Morelight’s body. He is not seen until CS-07.

**Image spec.** Three stills. Folder `ranch`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-14-01-sun.png` | `public/story/ranch/01-sun.webp` |
| 2 | `public/cutscenes/cs-14-02-fence.png` | `public/story/ranch/02-fence.webp` |
| 3 | `public/cutscenes/cs-14-03-far-show.png` | `public/story/ranch/03-far-show.webp` |

**Motif.** The sun is the same height in all three panels. A speaker horn in the far barn throws light and dust, and has no face and no grille pattern that reads as a letter.

**Shot 1.** Wide paddock, accent `#efbd7a`, long shadow, sun stuck just above the barn. The road toward the camera is empty. Osho stands off the road looking at the stuck sun: blue fur, one yellow hair tuft, red goggles, wide yellow mouth, red shirt, blue legs, red-and-white shoes. His eyes behind the goggles are clear, not magenta. Sprite: `public/fighters/poses/osho/01.png`. Gripped ranch hands lean in a repeated pose on the fence, magenta eyes. None of them is Yannix.

**Shot 2.** Same sun, same pixel position. A gripped sproto’s hand on a fence post, magenta eyes, frozen mid-lean. Dust not moving. No red sleeve.

**Shot 3.** Far barn doors cracked, warm blast of light, a plain horn shape, no one in the light. The near road is empty. Do not draw Morelight. Do not draw a listener.

### Prompts

**CS-14 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, ranch sunset #efbd7a, dust, long shadows. The sun sits just above a barn roof. The dirt road in the foreground is empty. Osho stands small beside it looking at the stuck sun: blue fur, yellow hair tuft, red goggles, wide yellow mouth, red shirt, blue legs, red-and-white shoes, eyes clear. Along the fence, other sprotos lean in the same pose, eyes magenta. No gold collar, no purple hair. Motif: the hour does not change. Leave the bottom band as empty grass.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No face in the sun. No player character, no hero, no protagonist figure in frame.

**CS-14 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Same sunset, the sun in the same place as a wide ranch shot. Close on a gripped sproto’s blue hand on a wooden fence post, magenta eyes. Dust hangs in identical specks. A magenta-eyed sproto beyond the fence, frozen mid-lean. Motif: a loop you can touch.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-14 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, ranch dusk #efbd7a. The foreground road is empty, looking toward a distant barn. The barn doors are cracked. Warm light and dust pour out. A plain cone speaker sits in the light with nobody behind it and no face, no mouth, no letters. The sun has not moved. Motif: you hear the show before you see who hosts it. Do not draw Morelight. Do not draw a person in the doorway.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No silhouette of a host. No player character, no hero, no protagonist figure in frame.

**Continuity.** Morelight’s body waits until Verse (CS-07). The horn is only a promise.

---

## CS-16 — A Lot of Crown

**Act 1. Should. New.**

**Story beat.** Crown Relay Chamber arrival. Dialogue `arrival:throne`: a lot of crown for one room; the Voice says kneel. The picture answers with an empty aisle. The lead kneeling face is Berserk, the first throne fight (`story-v1-berserk`, encounter 145). Sun God is a later still.

**Where it is implemented.** New. `scene()` when `between && stage==='throne'`. First throne encounter is 145, `story-v1-berserk`. `journal.mark('arrival:throne')`. Before: ranch result. After: Fight on 145. Accent `#e5b65f`. Placeholder night `#272b47` if a panorama is missing; prefer the throne panorama family in `public/stages/`.

**Image spec.** Two stills. Folder `throne`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-16-01-hall.png` | `public/story/throne/01-hall.webp` |
| 2 | `public/cutscenes/cs-16-02-no.png` | `public/story/throne/02-no.webp` |

**Motif.** One oversized cracked crown on a relay of gold rings. A pressure in the air, magenta, with no mouth. The aisle stays empty.

**Shot 1.** Hall of stone and gold rings. The crown is too big for the chair and already split. Berserk kneels at the front of a repeated row, eyes magenta: blue swept hair, red mouth, red suit, yellow gloves, red shoes with white soles (`public/fighters/poses/berserk/01.png`). The others kneel in the same pose. The aisle toward the camera is empty. No letters of his name.

**Shot 2.** Low angle. Empty stone, no shoes. The crown looms, cracked, no jewels that form a glyph. Magenta haze under the vault, empty.

### Prompts

**CS-16 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. Crown Relay Chamber, night stone #272b47, gold #e5b65f. A cracked crown, far too large, sits on a chair in a hall of gold rings. Berserk kneels at the front, eyes magenta: blue swept hair, red mouth, red suit, yellow gloves, red shoes with white soles. Rows behind him kneel in the same pose. They face the camera down an empty aisle. Nobody stands. No letters. Motif: pageantry of a loop. The crown has no letters and no numbers.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No face in the vault. No player character, no hero, no protagonist figure in frame.

**CS-16 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Floor-level view of empty stone, no shoes. The cracked gold crown fills the top of the frame, empty, no one wearing it. A magenta haze with no body under the ceiling. Motif: the alarm says kneel, and there is no one there to say it.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No god on the throne. The throne is empty. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-17 is Sun God, later in this chapter, encounter 156.

---

## CS-21 — Waiting to Be Born

**Act 1. Must. New.**

**Story beat.** Hatchery arrival. Dialogue `arrival:hatchery`: they’re waiting to get born again; don’t stare, the eggs stare back; if this is where we come from, it still doesn’t say who I am. One shell is cold and empty. That empty shell is a hollow cast. It is not a character and it does not wake. No press, no operator, no printer-with-a-face.

**Where it is implemented.** New. `scene()` when `between && stage==='hatchery'`. First Hatchery encounter is 218, `story-v1-guest12`. `journal.mark('arrival:hatchery')`. Before: Bar clear (Sprotel’s chapter ends at 217; CS-20 has just played on his win, then this arrival). After: Fight on 218. Accent `#c4d75c`, hive `#171d31`.

**Image spec.** Three stills. Folder `hatchery-arrival`. Do not reuse the Artchick nursery filenames.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-21-01-row.png` | `public/story/hatchery-arrival/01-row.webp` |
| 2 | `public/cutscenes/cs-21-02-cold.png` | `public/story/hatchery-arrival/02-cold.webp` |
| 3 | `public/cutscenes/cs-21-03-obama.png` | `public/story/hatchery-arrival/03-obama.webp` |

**Motif.** A repeating row of mint eggs. One egg is dark, cracked, and vacant. The sproto who points at the row is $Bitcoin Obama, the first Hatchery fight (`story-v1-guest12`, encounter 218). Theo fights in the Bar and is not in this room. No digits.

**Shot 1.** Resin hive, starlit cracks, rows of glowing mint eggs `#c4d75c` on `#171d31`. The root path toward the camera is empty. $Bitcoin Obama stands among the eggs, small, clear yellow eyes, looking along the row: blue fur, red shirt, red mouth, blue legs (`public/fighters/poses/guest12/01-breathe.png`). Eggs are bright and have no faces.

**Shot 2.** One egg in the row is cold gray, split, interior empty. No fetus, no skeleton, no robot frame, no face. Nothing touches it. The space in front of the shell is empty.

**Shot 3.** $Bitcoin Obama stands by a root arch, pointing deeper, toward the empty path. Blue fur, red shirt, yellow eyes, red mouth, blue legs. Clear eyes. No tally marks. No second chest spots. Theo is not here.

### Prompts

**CS-21 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. The Hatchery: dark hive #171d31, roots, a repeating row of mint glowing eggs #c4d75c. No faces on the eggs. The near root path is empty. $Bitcoin Obama stands among the eggs, clear yellow eyes, blue fur, red shirt, red mouth, blue legs, looking along the row. Starlit cracks above. Motif: minds waiting to start again. Bottom band is root floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots, no wires, no factory, no printing press, no operator. No creator. No face inside an egg. No player character, no hero, no protagonist figure in frame.

**CS-21 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. A row of mint eggs. The nearest egg is cold gray and split. Its inside is empty darkness. No body, no bones, no metal frame, no face. The space in front of the shell is empty. Nothing touches it. Motif: a hollow cast, nothing that can wake.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robot. No creator. No fetus. No skull. No player character, no hero, no protagonist figure in frame.

**CS-21 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, hatchery mint and ink. $Bitcoin Obama: blue fur, red shirt, yellow eyes, red mouth, blue legs, eyes not magenta. He points down a root arch toward more eggs, and toward the empty foreground. No charts, no tallies, no digits. Motif: the first mind in this room, and he still does not know a source.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No face in the dark of the arch beyond a distant egg glow. No player character, no hero, no protagonist figure in frame.

**Continuity.** Buddha (CS-22) is in the Bar, earlier on the route, and can be read again here as the warning High already heard. Schizos (CS-23) are deeper in this region.

---

## CS-22 — Isn’t Theirs

**Act 1. Should. New.**

**Story beat.** SPROTO BUDDHA (Shadow Mode), `story-v1-buddhashadow`. Dialogue: the voice you hear isn’t theirs. He is a waking mind with a dark poise, not a hollow echo. Live encounter 194, **Bar**, not the Hatchery.

**Where it is implemented.** New. `onRoundEnd` win on `story-v1-buddhashadow` before `showResult`. Stage `bar`. He is recruitable. Before: the club fight canvas. After: result, then encounter 195 (Theo). Shirt mark drawn as a plain gold circle.

**Image spec.** Two stills. Folder `buddha`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-22-01-poise.png` | `public/story/buddha/01-poise.webp` |
| 2 | `public/cutscenes/cs-22-02-quiet.png` | `public/story/buddha/02-quiet.webp` |

**Motif.** A dark ring of pixel smoke from his mouth, the fight’s `darkRing`, dissolving. Magenta in the club air, not in his eyes, and not shaped like a person.

**Shot 1.** Club corner, amber `#efaa65`, Buddha standing square: black head, red points, yellow eyes, red shirt, gold circle with no numeral, red shorts. Eyes clear. A dark ring fading.

**Shot 2.** Buddha touches his own temple. His eyes stay clear. A magenta wisp breaks in the empty air in front of him and has no face. The question the story gives the hero is, in this picture, Buddha’s own hand at his temple.

### Prompts

**CS-22 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. HPOS10i Club corner, amber light #efaa65, dark wood. SPROTO BUDDHA Shadow Mode stands square and calm: round black head with small red points, yellow eyes, red mouth, red shirt, yellow belt, red shorts, yellow shoes. A plain gold circle on the shirt with no numeral and no letter. Eyes not magenta. A dark smoke ring fades in front of his mouth. Motif: a mind that can tell the alarm from the person. Bottom band is floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. He is not a hollow ghost and not a machine. No player character, no hero, no protagonist figure in frame.

**CS-22 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, club amber and night. Buddha touches his own temple, clear yellow eyes, plain gold circle on the red shirt. A magenta wisp breaks into pixels in the empty air in front of him and has no face, no mask, no body. Motif: the alarm is not the fighter.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No face inside the wisp. No player character, no hero, no protagonist figure in frame.

**Continuity.** Schizos will hear the alarm speak three words, later, with still no body (CS-23).

---

## CS-24 — The Same Night

**Act 1. Must. New.**

**Story beat.** Halloween 2008, `story-v1-zephyr`. Dialogue: stuck in the same Halloween; the lantern is out; he can see past it; a Voice was in all of them and now it is quiet. Pickups in data: Burnt Lantern, Dimmed Glow Shard. The hub grants the Tidebreaker Belt on this win (`BELT_OPPONENT` `zephyr`, `src/main.ts`, `src/hub/report.ts`), even though `clear:trenches` still has Halloween say the belt came off in the trench. This still follows the live wire. The slate is not edited here.

**Where it is implemented.** New. `onRoundEnd` win on encounter 223, stage `hatchery`, id `story-v1-zephyr`, before `showResult`. He is recruitable. Before: Hatchery fight. After: result, then encounter 224. Not the opening. Not EX-02.

**Image spec.** Three stills. Folder `halloween`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-24-01-lantern.png` | `public/story/halloween/01-lantern.webp` |
| 2 | `public/cutscenes/cs-24-02-out.png` | `public/story/halloween/02-out.webp` |
| 3 | `public/cutscenes/cs-24-03-belt.png` | `public/story/halloween/03-belt.webp` |

**Motif.** A ring of the same jack-o-lantern glow repeating into the dark, then going out. The belt is a plain weathered band, no plate, no text. The pumpkin badge on his chest is the sprite’s orange badge, not a carved word.

**Shot 1.** Hatchery edge gone autumn for a moment: the same lantern lighting the same step, three times, down a root hall. Halloween in the red suit, blue face, orange eyes, magenta still in the eyes, mid-fight memory.

**Shot 2.** He sits, eyes orange and clear. The lantern at his feet is smoked black. A small dim shard of magenta glass, not a gem with a rune.

**Shot 3.** Halloween holds a plain belt of wet leather and dull metal, no buckle inscription, in his own red-gloved hand. His lantern is dead. He looks up an empty root stair. Eggs faint behind them so the room is still the Hatchery.

### Prompts

**CS-24 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. A root hall that is also Halloween night: three identical pumpkin lanterns lighting three identical steps, the same moment repeated. Halloween 2008 stands in the nearest pool of light: blue face, red suit, yellow collar, orange eyes glowing magenta, small orange pumpkin badge with a green stem and no carving that looks like writing, red shoes. Motif: one night on a loop. Hatchery dark #171d31 at the edges.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No words carved in the pumpkins. No player character, no hero, no protagonist figure in frame.

**CS-24 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Halloween 2008 sits on a root floor, blue face, red suit, yellow collar, orange eyes clear of magenta, pumpkin badge with no writing. A burnt-out lantern at his feet, glass black. A tiny dim magenta shard on the ground, plain, no rune. He is alone. Mint eggs faint behind. Motif: the night finally ends. Bottom band is floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-24 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, hatchery mint and night. Halloween 2008 holds up a plain weathered belt in his own hand, dull metal and dark strap, buckle a blank rectangle with no engraving. His eyes are clear. A dead lantern hangs in the other hand. He looks up an empty root stair. Motif: a keepsake that remembers a mind coming loose, not a prize plaque.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no inscriptions. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**Continuity.** The belt and the lantern return as unlabeled objects on the shelf in CS-28.

---

## CS-29 — Salt Past the Neon

**Act 1. Should. New.**

**Story beat.** H.E. ZEPUMP, `story-v1-zepump`. Dialogue: all that neon and it was a doorframe; he can smell salt. The draft put him at the end of Circuit. Live encounter 241, Hatchery, a paired fighter (`zepump` plus companion). Two bodies, one life, like the other duets.

**Where it is implemented.** New. `onRoundEnd` win on `story-v1-zepump` before `showResult`. Stage `hatchery`, encounter 241. Before: the duet fight. After: result, encounter 242. Draw both bodies from `public/fighters/poses/zepump/` and the companion atlas if present; if the companion sheet differs, match it. Do not invent a third body.

**Image spec.** Two stills. Folder `zepump`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-29-01-neon.png` | `public/story/zepump/01-neon.webp` |
| 2 | `public/cutscenes/cs-29-02-salt.png` | `public/story/zepump/02-salt.webp` |

**Motif.** A neon arch that is only a doorframe, opening onto a taste of marina blue `#66d7e8`. The two bodies blink clear together.

**Shot 1.** Both bodies under a buzzing neon arch inside the hive, eyes clearing from magenta, looking toward the empty foreground. One is round and blue. The other is yellow with blue hair, red gloves, and red shoes (`public/fighters/poses/zepump/01.png` and `zepump-companion/01.png`). The space in front of them is empty.

**Shot 2.** Through the arch, a slice of sea light and salt haze. No yacht yet. The arch repeats a broken tube, the same flicker.

### Prompts

**CS-29 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. Inside the Hatchery, a neon arch of cyan tubes #64d7df. Two sprotos who are a pair stand under it, eyes just losing their magenta glow. One is a round blue body, yellow eyes, small red mouth, blue fists. The other is yellow, with blue swept hair, red gloves, red shoes, and a small red mouth. Not machines. They face the empty foreground. Motif: a finish line that is only a frame. Bottom band is hive floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no neon signs with writing. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-29 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Looking through a broken neon doorframe. Beyond it, marina blue haze #66d7e8 and a hint of salt air, no boat, no shore text. The neon tube flickers in a repeated stutter. The near side of the doorway is empty. No one is seen from behind. Motif: past the light, water.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No signage. No player character, no hero, no protagonist figure in frame.

**Continuity.** The marina itself was earlier in the route (CS-12, CS-13). This still is the memory of salt catching up in the hive. Do not reorder the campaign.

---

## CS-30 — Last Planted

**Act 1. Should. New.**

**Story beat.** 999, `story-v1-sproto999`. Dialogue: he was the last one they planted down here; the trench exhaled. Live encounter 12, trenches, not the chapter’s last fight (that is encounter 36, `loadthebags`). He is the only trenches face in this still. Yannix is not here.

**Where it is implemented.** New. `onRoundEnd` win on encounter 12, `story-v1-sproto999`, stage `trenches`, before `showResult`. Recruitable. Before: trench fight. After: result, encounter 13. Draw 999 from `public/fighters/poses/sproto999/` if the idle differs from a generic sproto; keep him a blue-furred fighter with a tired posture. No badge that needs a digit, even though the name is a number. The picture has no numeral.

**Image spec.** Two stills. Folder `nine`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-30-01-wall.png` | `public/story/nine/01-wall.webp` |
| 2 | `public/cutscenes/cs-30-02-exhale.png` | `public/story/nine/02-exhale.webp` |

**Motif.** He had been standing in the mud so long the water made a ring around his ankles. The ring breaks. A breath of dust leaves the trench lip. No emergency mark, no digit.

**Shot 1.** 999 planted in the mud, looking toward the empty foreground: blue face, swept blue hair, yellow headband with a small red gem and no letter, half-lidded yellow eyes gone magenta, red mouth, blue suit, red gloves and boots. The shipped sprite has small marks on the chest and gloves. Draw those as plain yellow dots, not numerals. A circular tide-ring at his boots. He faces an empty patch of mud.

**Shot 2.** Eyes clear. The ring broken into droplets. A pale breath leaves the concrete lip above them, like the trench sighing. No face in it.

### Prompts

**CS-30 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, rainy trench #142b42 and mud #685143. 999 stands planted in the mud like a post: blue face, swept blue hair, yellow headband with a plain red gem, half-lidded eyes glowing magenta, red mouth, blue suit, red gloves and boots. Chest and glove dots are plain yellow circles with no numeral. A perfect circular ripple is frozen around the ankles. He faces the empty foreground. No badge, no numeral, no sign. Motif: a mind used as a wall.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No headset. No player character, no hero, no protagonist figure in frame.

**CS-30 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, trench rain. The same fighter now has clear half-lidded yellow eyes and a loosened stance. Yellow headband, blue suit, red gloves. Dots stay plain circles. The ankle ripple has broken into separate droplets. Above the concrete lip, a pale puff of dust leaves the wall and has no face. No one else watches. Motif: the trench lets one breath go. Bottom band is mud.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No face in the dust. No player character, no hero, no protagonist figure in frame.

**Continuity.** Chapter 1 still has many gripped minds after him. CS-11 is the city, after the whole trench chapter.
