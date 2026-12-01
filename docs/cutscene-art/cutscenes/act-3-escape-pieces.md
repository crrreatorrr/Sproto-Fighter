# Act 3 — Pieces of the escape

Knowledge, not a map to a person. A bar that is a copy of a real room, a stair past the club, a matchbook with no writing, a rival who stays so others can leave, and a shelf of unlabeled things. The real street in Nassau is not shown. This game only smells it.

Shared presentation matches Act 1. Caption under the picture. Bottom 140 pixels clear. No player in frame. His step, his question, and his hands become the enemy, the object, or an empty floor.

---

## CS-18 — A Copy of a Room

**Act 3. Must. New.**

**Story beat.** HPOS10i Club arrival. Dialogue `arrival:bar` says the room is a copy. The picture is the copied room and bobdobbs, the first fight in the club. Sprotel is not drawn here. His line can sit in the caption later. He pours and does not explain in CS-20. The Voice does not get a clean grip here; that is a later-saga rule, so the magenta in this room is thin and already failing. Plan chapter 6. The real Club HPOS10I is not this room and is not drawn.

**Where it is implemented.** New. `scene()` when `between && stage==='bar'`. First bar encounter is 182, `story-v1-bobdobbs`. `journal.mark('arrival:bar')`. Before: throne result. After: Fight on 182. Accent `#efaa65`. Sprotel himself is the chapter’s last fight (CS-20, encounter 217), so he is only a shape at the taps here, back turned, not a portrait with a name.

**Image spec.** Two stills. Folder `bar-arrival`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-18-01-copy.png` | `public/story/bar-arrival/01-copy.webp` |
| 2 | `public/cutscenes/cs-18-02-thin.png` | `public/story/bar-arrival/02-thin.webp` |

**Motif.** The room repeats: the same lamp, the same bottle row, as if the set was copied. A magenta wisp that cannot hold a shape over the counter. The face is bobdobbs, the first Bar fight (`story-v1-bobdobbs`, encounter 182). Sprotel’s hat and face wait for CS-20.

**Shot 1.** Wide club, amber lamps, mural-dark walls `#302c39`, wood `#694939`. The doorway is empty. The bottle row is the same three bottles, repeated. bobdobbs sits a stool, eyes just losing their magenta: round blue body, swept blue hair, yellow eyes, wide flat red mouth, red pants, two plain yellow buttons (`public/fighters/poses/bobdobbs/01.png`). Other patrons are dimmer and smaller.

**Shot 2.** Closer on the counter. The wisp frays and never becomes a face. bobdobbs looks at it. No Santa hat. No label on any bottle.

### Prompts

**CS-18 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. HPOS10i Club at night, amber #efaa65, walls #302c39, bar wood #694939. The doorway in the foreground is empty. The back bar repeats the same three plain bottles with no labels, three times. bobdobbs sits a stool, eyes dimming from magenta: round blue body, swept blue hair, yellow eyes, wide flat red mouth, red pants, two plain yellow buttons. Other patrons are smaller. No Santa hat. Motif: a copied room. Bottom band is floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no bottle labels, no menu boards. No robots. No creator. No Santa hat. No player character, no hero, no protagonist figure in frame.

**CS-18 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, club amber. Close across the bar. A magenta wisp frays into pixels above the wood and never becomes a face. bobdobbs, round and blue with a wide red mouth and red pants, looks at the wisp. No hat. The near side of the counter is empty. No hands. No drink with a logo. Motif: the alarm cannot hold in this room.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No face in the wisp. No Santa hat. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-19 points past this room. CS-20 is Sprotel, who is not in this picture.

---

## CS-19 — Past the Club

**Act 3. Should. New.**

**Story beat.** Pissing Sproto, `story-v1-sproto3152`. Relic guardian. Dialogue: past the club is the Hatchery; weird eggs. He is not recruited. Live encounter 192, bar, not the last fight. Draw him zipped and pointing. No stream.

**Where it is implemented.** New. `onRoundEnd` win on `story-v1-sproto3152` before `showResult`. `STORY_BOSSES` includes him. Before: club fight. After: result “defeated,” encounter 193 (Michael). No cone prop. The cone is another game.

**Image spec.** Two stills. Folder `pissing`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-19-01-corner.png` | `public/story/pissing/01-corner.webp` |
| 2 | `public/cutscenes/cs-19-02-stair.png` | `public/story/pissing/02-stair.webp` |

**Motif.** A service stair at the back of the club, mint light leaking up from below. He points at the stair, not at the camera.

**Shot 1.** Purple-blue fur, half-lidded yellow eyes now clear, red mouth, yellow gloves and shoes. Corner booth. He looks toward the empty side of the booth.

**Shot 2.** He points down a narrow stair. Mint egg-glow at the bottom. No sign.

### Prompts

**CS-19 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, club amber #efaa65. Pissing Sproto stands in a corner booth, fully clothed, purple-blue fur, half-lidded yellow eyes with no magenta, red mouth, yellow gloves, yellow shoes. He looks caught and proud. He looks toward the empty foreground. No stream, no liquid gag, no puddle gag. Motif: a guardian of a corner, not a puppet. Bottom band is floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no speech bubbles. No robots. No creator. No bodily fluid. No player character, no hero, no protagonist figure in frame.

**CS-19 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Pissing Sproto, same clothed design, points down a narrow back stair. Mint light #c4d75c leaks up from below, suggesting eggs without showing a face. The near side of the stair is empty. He points down it. No sign on the wall. Motif: past the club, the hive. Bottom band is the top step.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No stream. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-21 is the room at the bottom of that stair, played later, when the chapter actually changes.

---

## CS-20 — I Pour

**Act 3. Must. New.**

**Story beat.** Sprotel Bitcoin, `story-v1-guest10`. He was already loose. He let the fight happen. The picture is Sprotel, already himself, looking across an empty bar. A bar in the Bahamas, a copy of a real one. He pours. He does not explain. He is not the creator. Pickup: Bar Matchbook. Live encounter 217, last of the Bar.

**Where it is implemented.** New. `onRoundEnd` win on encounter 217, stage `bar`, before `showResult`. Because the next encounter changes stage, `showResult` will call `scene()` for the Hatchery. Play this still first, then the existing result path, which leads into CS-21 if that arrival still is wired. Before: club fight, Sprotel in the Santa coat. After: result, then Hatchery arrival. `clear:bar` lines can sit in the caption under the last panel later. Do not put them in the picture.

**Image spec.** Three stills. Folder `sprotel`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-20-01-round.png` | `public/story/sprotel/01-round.webp` |
| 2 | `public/cutscenes/cs-20-02-pour.png` | `public/story/sprotel/02-pour.webp` |
| 3 | `public/cutscenes/cs-20-03-match.png` | `public/story/sprotel/03-match.webp` |

**Motif.** He is calm in a room where everyone else was gripped. The matchbook is blank: red cover, no word, no address. A warm haze in the doorway suggests a real night somewhere else, with no skyline you could name and no sign.

**Shot 1.** Sprotel, clear-eyed the whole time, blue face, red Santa coat, hat, blank gold buckle, blue gloves. He has just stood up from a hit, grinning toward the empty foreground. Patrons behind are only now blinking clear.

**Shot 2.** He pours into a plain glass and looks across the empty bar. Sprotel’s mouth is a small smile, not a lecture.

**Shot 3.** He slides a blank red matchbook across the wood. The open doorway is a wash of warm real light, out of focus in pixels, no buildings with names.

### Prompts

**CS-20 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, club amber. Sprotel Bitcoin: blue face, red Santa coat with white trim, red hat with white pom, black belt with a blank square gold buckle, blue gloves, black shoes, red mouth, yellow eyes with no magenta. He is on his feet after a fight, grinning, already himself. He looks toward the empty foreground, already himself. Background sprotos are just opening clear eyes. Motif: an ally who was never fully held. Bottom band is floor.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. Sprotel is a sproto, not a builder of the world. No writing on the hat or the buckle. No player character, no hero, no protagonist figure in frame.

**CS-20 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, club wood and amber light. Sprotel, same Santa coat and hat, pours from a plain bottle with no label into a plain glass. The near side of the bar is empty. He looks across it. Sprotel’s smile is small. No map, no photograph of a city, no flag. Motif: he pours, he does not explain.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no labels. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**CS-20 panel 3**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Sprotel’s blue glove slides a blank red matchbook across the bar. The cover has no word, no mark, no address. The near edge of the bar is empty. No waiting hand. The club door is open on a wash of warm pixel light, no readable skyline, no sign, no street name. Motif: a real room exists somewhere, and this is not the picture of it. Bottom band is the bar top without the matchbook’s lower edge crowded; keep the matchbook above the bottom 140 pixels.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no writing on the matchbook. No robots. No creator. No map. No player character, no hero, no protagonist figure in frame.

**Continuity.** The matchbook is on the shelf in CS-28. The Hatchery stair from CS-19 is the next region.

---

## CS-25 — No One Left Below

**Act 3. Should. New.**

**Story beat.** Golden Sproto, `story-v1-rivet`. He is getting out and will come back. “No one left below.” Dialogue after-lines. Live encounter 245, Hatchery, just before the art gauntlet. He is recruitable. In `arrival:verse` he is the one who stays. The upper step in this still is empty. This still is his win, so the verse line has already been promised.

**Where it is implemented.** New. `onRoundEnd` win on encounter 245, `story-v1-rivet`, stage `hatchery`, before `showResult`. He is in `STORY_BOSSES` (tickets). Before: hatchery fight, yellow suit. After: result, then the art gauntlet (CS-03 sits between its bouts).

**Image spec.** Two stills. Folder `golden`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-25-01-stair.png` | `public/story/golden/01-stair.webp` |
| 2 | `public/cutscenes/cs-25-02-stay.png` | `public/story/golden/02-stay.webp` |

**Motif.** He stops on a root stair that goes up toward violet light, and turns back down toward the eggs. The step above him is empty. Golden chooses the downward turn.

**Shot 1.** Both on the stair, violet above, mint eggs below. Golden’s green eyes clear.

**Shot 2.** Golden’s back as he goes down. The high step stays empty. Small freed sprotos far below, looking up. No one is left as a prop; they are people.

### Prompts

**CS-25 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours. A root stair in the Hatchery. Violet light #ad92f4 at the top, mint eggs #c4d75c below. Golden Sproto: yellow fur, swept yellow hair, green half-lidded eyes, red mouth, black suit, red tie. The step above him is empty. His eyes are clear. He looks up toward that empty step. Motif: the door is up, and the others are down. Bottom band is a step.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No figure in the violet light. No player character, no hero, no protagonist figure in frame.

**CS-25 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. Seen from above. Golden Sproto walks back down the root stair, black suit, yellow hair, toward a few small sprotos waiting by the eggs. The upper step is empty. Motif: no one left below, said by someone who turns around. The upper light is empty.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No player character, no hero, no protagonist figure in frame.

**Continuity.** The empty upper step is CS-05 panel 1, after the artists. Golden is the one who turns back.

---

## CS-28 — What They Remember

**Act 3. Should. New.**

**Story beat.** The keepsakes, as objects only. Burnt Lantern, dim shard, blank matchbook, cracked mirror, copied sketch, winking doodle, plain mic, blank belt, plain key. No labels. Not a shop. Not a menu. The plan’s Saga Shelf does not exist in code. This still is a quiet image so the objects stay consistent when they return in later games. It does not grant items.

**Where it is implemented.** New, and optional. Best hook: the Cutscene viewer, or the first time `journal.grant` would list more than one pickup, inside `showResult` when `pickups.length` is already at least the lantern and the matchbook. Do not build that hook now. If it is wired later, play it once, flag `seen` id `keepsakes` in `sproto-arena-story-v4` (that flag does not exist yet). Before: whatever result opened it. After: the same result’s Next button. It must be skippable and must not gate the route.

**Image spec.** Two stills. Folder `keepsakes`.

| Panel | Master | Later WebP |
| --- | --- | --- |
| 1 | `public/cutscenes/cs-28-01-shelf.png` | `public/story/keepsakes/01-shelf.webp` |
| 2 | `public/cutscenes/cs-28-02-hands.png` | `public/story/keepsakes/02-hands.webp` |

**Motif.** A rough plank in the club’s back room. Objects exactly as drawn in their own stills. No tags. No hands at the edge.

**Shot 1.** Wide shelf, amber side light, each object separate: dead lantern, magenta shard, red blank matchbook, cracked mirror facedown, a sheet of paper face-down, tiny doodle scrap of a generic little sproto with no crown and no red jacket, plain mic, weathered belt, small unmarked key.

**Shot 2.** The shelf with no hands. The mirror stays facedown. No reflection.

### Prompts

**CS-28 panel 1**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels, black contours, club back room, amber side light #efaa65. A rough wooden shelf holds, separated, with space between them: a burnt-out pumpkin lantern, a tiny dim magenta glass shard, a blank red matchbook, a cracked hand-mirror facedown, a sheet of paper face-down, no drawing visible, a tiny winking sproto doodle, a plain microphone, a weathered belt with a blank buckle, and a small plain key. No tags, no notes, no prices. Motif: things a mind can remember with. The shelf is the whole subject. Leave the bottom band as empty wood.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI, no labels, no handwriting. No robots. No creator. No portrait in the mirror. No player character, no hero, no protagonist figure in frame.

**CS-28 panel 2**

Pixel-art story still, Sproto Arena, 16:9, 1280×720, chunky pixels. The shelf edge is empty. No hands, no sleeves. The mirror stays facedown. No hair in the glass. Amber light. Motif: he is not cataloguing them.

NEGATIVE: no text, no letters, no numbers, no captions, no logos, no watermark, no UI. No robots. No creator. No second face. No player character, no hero, no protagonist figure in frame.

**Continuity.** CS-10 adds nothing to the shelf but the door. The key’s “old build” feeling is VMU’s blank screen, not a labeled key.
