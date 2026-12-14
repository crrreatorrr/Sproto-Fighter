# M11-M16: single-fighter fixes

Each item is one fighter whose pose slot or clip borrows another drawing. None needs a code change: replace or add the file, point the manifest entry at it, recompute `bounds` and `contactHull`, bump `revision`. Read [the index](../2D-ART-PROMPTS.md) first; per-body variables are in [fighters.md](fighters.md).

Single-cel requests use one square 1:1 image with one centred figure. Generate 2-3 takes and keep the best rather than editing one.

M12 and M15 may be intentional (the audit flags both), so they need an owner decision before the art is used.

## M11. candles, blue body: kick recovery

**Purpose.** Slot 19 `kickRecover` of `duo-blue` points at slot 16's file (`/fighters/poses/duo-blue/16-kickChamber.png`); no slot 19 drawing exists. It plays for frames 2-4 of the Medium kick's recovery (`src/poseAtlas.ts:538`: kickHalf for 2 frames, kickRecover for 3, then punchRecover, then guard), so today the blue body re-chambers in its chamber drawing. `docs/DUO-QA.md:8` and `:10`: "Blue core19 recovery still needs correction", "Blue19 fails the intended rechamber".

**The pose (1 cel).** Rechamber after the kick: the kicking knee is still up at hip height but the shin has folded back, so the foot is pulled in under or just behind the knee, heel toward the hip. Support leg planted, torso upright and settling back, red gloves returning to guard. It must differ from slot 16, where the foot is still forward and loaded.

**Attach:** image 1 = `public/fighters/poses/duo-blue/00-guard.png`. Image 2 = `public/fighters/poses/duo-blue/16-kickChamber.png`. Image 3 = `public/fighters/poses/duo-blue/17-kickHalf.png`. Image 4 = `public/fighters/poses/duo-blue/18-kickFull.png`.

**Template**

```text
Attached: images 1-4 are this fighter's in-game GUARD, KICK CHAMBER, HALF KICK and FULL KICK sprites. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `duo-blue`. {KEY_TRAITS}
This is ONE body of a two-body team. Draw ONLY this body, exactly as in image 1. Its partner has its own separate sheet and must not appear, not even a hand or a shadow.

TASK: ONE pose, facing RIGHT: KICK RECOVERY, the instant after the full kick of image 4. The kicking knee is still raised to hip height, but the lower leg has FOLDED BACK so the foot is pulled in under the knee, heel toward the hip. The support leg is planted on the floor. Torso upright, settling back. Red gloves returning to guard. This must look clearly different from image 2, where the foot is still forward and loaded for the kick.

LAYOUT: ONE square image, ONE figure centered, generous empty margin.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

**Output.** New file `public/fighters/poses/duo-blue/19-kickRecover.png`; set `fighters["duo-blue"].frames[19]` to `{ "url": "/fighters/poses/duo-blue/19-kickRecover.png", "width": 256, "height": 256, "anchor": [112, 210], "bounds": [...], "contactHull": [...] }` (match the other entries of that body).

**Acceptance checklist**

- [ ] Support foot on y 209; same size, hat, gloves and face as the guard.
- [ ] Clearly different from slot 16 at game size; sequence 17 → 19 → guard reads as kick, rechamber, plant.
- [ ] Watched in the candles kick at game speed (compare the red body's `public/fighters/poses/duo/19-kickRecover.png`).

## M12. candles KO sequence

**Owner decision.** `docs/pose-atlas-sequences.md:52` allows repeated cells as deliberate holds. The audit lists this one because `docs/DUO-QA.md:18` flags it ("Some terminal cells repeat; not12 unique defeat drawings"). Redraw only if the owner wants it.

**Purpose.** `clips.death` (16 cels, takes priority over `defeat`, `src/poseAtlas.ts:434`) on `duo` and `duo-blue` uses 6 drawings: `/fighters/events/<body>/20, 20, 21, 21, 23, 23, 25, 26, 27, 27, 27, 27, 27, 27, 27, 27.png`. The collapse steps in pairs and the last drawing holds for half the sequence.

**Timing (from the code, `deathFrame`, `src/animationEvents.ts`).** Upright KO: cels 0-15 for 4, 4, 5, 5, 5, 5, 5, 7, 6, 6, 6, 6, 7, 7, 8, 10 frames, the last held through the result. If the KO already happened on the floor ("fromFloor"), playback **starts at cel 8**, so cel 8 must be a complete lying pose. Cels 0-7 go from standing to first floor contact; cels 8-15 stay on the floor.

**Frame by frame (16 cels per body; both bodies)**

The rows follow the candles signature defeat already written in `art/identity-actions/batch_a/requests.json` ("reach toward the off-sheet partner, stumble and curl on side").

| Cel | Pose |
| ---: | --- |
| 0 | Surprised impact reaction, head snaps back |
| 1 | Head and shoulders turn toward the partner off-sheet |
| 2 | Weight shifts awkwardly, knees bend |
| 3 | One hand reaches toward the partner |
| 4 | One knee drops toward the floor |
| 5 | Hands reach down to cushion the fall |
| 6 | Body tipping almost horizontal |
| 7 | First full floor contact, head left, feet right |
| 8 | Lying on the side, curled, head left, feet right (fromFloor starts here) |
| 9 | Lying body settles, small shoulder drop |
| 10 | One relaxed hand slides forward |
| 11 | Knees and feet relax |
| 12 | Face softens, eyes closing |
| 13 | Tiny final hand release |
| 14 | Fully relaxed lying body |
| 15 | Final motionless rest (held) |

Cels 13-15 may be near-identical holds; aim for at least 13 distinct drawings.

**Requests.** Two per body (four in all), one chat per body: request 1 = cels 0-7, request 2 = cels 8-15, each one landscape 3:2 sheet of 4 × 2.

**Attach:** image 1 = the body's guard (`public/fighters/poses/duo/00-guard.png` or `public/fighters/poses/duo-blue/00-guard.png`). Image 2 = its hit (slot 24). Image 3 = its existing collapse drawing `public/fighters/events/<body>/23.png`. Image 4 = its existing floor drawing `public/fighters/events/<body>/27.png`. For request 2 also attach request 1's cleaned sheet as image 5.

**Template, request 1 (cels 0-7)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its HIT reaction, images 3 and 4 its existing KO collapse and KO floor drawings. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
This is ONE body of a two-body team. Draw ONLY this body, exactly as in image 1. Its partner has its own separate sheet and must not appear, not even a hand or a shadow.

TASK: part 1 of 2 of a 16-frame KNOCKOUT animation, facing RIGHT: hit, stumble while reaching toward the partner just off the sheet to the {PARTNER_SIDE}, collapse, and land lying on the side with the HEAD to the LEFT and FEET to the RIGHT as in image 4. Every frame is a NEW drawing: no two frames the same. Lying bodies stay low and keep the body size of image 1.

LAYOUT: ONE landscape image, EXACTLY 4 columns x 2 rows = 8 equal cells, no borders, one complete figure per cell, read left to right, then top to bottom. Exactly 4 figures per row.
Row 1: (1) surprised impact reaction, head snaps back; (2) head and shoulders turn toward the partner off the sheet to the {PARTNER_SIDE}; (3) weight shifts awkwardly as the knees bend; (4) one hand reaches toward the partner.
Row 2: (5) one knee drops toward the floor; (6) both hands reach down to cushion the fall; (7) body tipping almost horizontal; (8) first full floor contact, lying on the side, head LEFT, feet RIGHT.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

**Template, request 2 (cels 8-15)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 4 its existing KO floor drawing, image 5 part 1 of this animation. Copy the character from image 1 exactly and continue from the last frame of image 5.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
This is ONE body of a two-body team. Draw ONLY this body, exactly as in image 1. Its partner has its own separate sheet and must not appear, not even a hand or a shadow.

TASK: part 2 of 2 of the KNOCKOUT animation. ALL EIGHT frames are LYING ON THE FLOOR on the side, curled, HEAD to the LEFT and FEET to the RIGHT. No standing, kneeling or sitting. Each frame is a small, different settling change, ending completely still. Same body size as image 1, low on the floor, never stretched.

LAYOUT: ONE landscape image, EXACTLY 4 columns x 2 rows = 8 equal cells, no borders, one complete figure per cell, read left to right, then top to bottom. Exactly 4 figures per row.
Row 1: (1) lying on the side, curled, complete body visible; (2) body settles with a small shoulder drop; (3) one relaxed hand slides forward; (4) knees and feet relax.
Row 2: (5) face softens, eyes closing; (6) tiny final hand release; (7) fully relaxed lying body; (8) final motionless rest.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

`{PARTNER_SIDE}`: `LEFT` for `duo-blue`, `RIGHT` for `duo` (in a right-facing match the red body stands behind the blue one; `bodyOffsets`, `src/sim/roster.ts`).

**Output (proposed).** New files `public/fighters/identity/duo/16.png`-`31.png` and `public/fighters/identity/duo-blue/16.png`-`31.png` (the folder and numbers 156 other bodies use for `death`), and repoint both `clips.death` arrays to them. This leaves `events/<body>/20.png`-`27.png` untouched for the `defeat` clip. Replacing the `events/` files in place, as the audit's first suggestion says, would also change `defeat`, which shares those files (it never plays while `death` exists).

**Acceptance checklist**

- [ ] 16 cels per body; at least 13 distinct drawings; cel 8 is a complete lying pose (the fromFloor start).
- [ ] Cels 7-15 lie on y 209, head left, feet right, body not enlarged; floor-rest check in `sprite-scale-qa` passes.
- [ ] Both bodies read as a pair falling together (watched in a real KO, both facings).

## M13. Virtuagram air kick extension

**Purpose.** Slot 23 `airKickFull` of `guest14` is the active pose of Air Medium and Air Finisher (no `airKick` clip, `src/poseAtlas.ts:530`). The manifest points it at the grounded `18-kickFull.png`. A file `public/fighters/poses/guest14/23-airKickFull.png` exists but is unreferenced: `docs/MOVEMENT-LIVE-REVIEW-20261102.md:21` records that it "used a walking/guard-like drawing". `docs/SPRITE-REWORK-QA.md:52`: "Air leg extension remains less emphatic".

**The pose (1 cel).** Airborne, both feet off the ground. Rear knee tucked up under the hips, front leg fully extended diagonally down and to the right, black shoe sole leading. Arms out for balance, white gloves. All four pupils visible. Must not read as walking, guarding or standing on one leg.

**Attach:** image 1 = `public/fighters/poses/guest14/00-guard.png`. Image 2 = `public/fighters/poses/guest14/22-airKickChamber.png` (the frame before). Image 3 = `public/fighters/poses/guest14/18-kickFull.png` (grounded; its planted support leg is what to avoid). Image 4 = `public/fighters/poses/guest14/09-airFall.png`.

**Template**

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its AIR KICK CHAMBER, image 3 its GROUNDED kick and image 4 its JUMP FALL. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `guest14`. {KEY_TRAITS} Each white eye has TWO black pupils: FOUR pupils in total, clearly visible.

TASK: ONE pose, facing RIGHT: AIR KICK at full extension, in mid-jump, the frame right after image 2. BOTH feet are off the ground: no support leg, no floor. Rear knee tucked up under the hips. Front leg fully extended DIAGONALLY DOWN and to the RIGHT, straight from hip to heel, the black shoe sole leading. Arms out for balance. It must NOT look like walking, guarding or the grounded kick of image 3.

LAYOUT: ONE square image, ONE figure centered, generous empty margin.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

**Output.** Replace `public/fighters/poses/guest14/23-airKickFull.png` with the new cel (keep the rejected file in `art/guest14/` if you want it) and point `fighters.guest14.frames[23].url` at it (today it points at `18-kickFull.png`).

**Acceptance checklist**

- [ ] Clearly airborne: no foot planted; lowest pixel on y 209 after registration, like the other air cels.
- [ ] Leg extends further than slot 22 and reads as a kick at game size; four pupils visible.
- [ ] Air Medium and Air Finisher watched in a jump, both facings.

## M14. Big Swole special pose

**Purpose.** Slot 31 `special` of `bigswole` is the special's finishing pose: it shows for 3 frames after the last contact (`src/poseAtlas.ts:521-522`; Big Swole has no `special` clip). The file is a byte copy of slot 30 `powerRelease` (MD5 `a765be08d201a9652fe1a9a45a3d7017`), so the finish looks like every contact.

**The pose (1 cel, proposed).** The special is ATLAS CRASH, "two massive upward/downward impacts" (`COMBAT_STYLES.bigswole`). Slot 29 is the overhead windup (fists clasped above the head) and slot 30 the ground slam (crouched, both fists on the floor). Proposed finish: the explosive rising blow after the slam: standing tall from the crouch, both fists driven straight up overhead with the arms apart in a wide V, chest out, one heel lifting, white eyes wide. It must differ from both slot 29 (clasped, wind-up) and slot 30 (crouched slam). The exact pose is the owner's choice.

**Attach:** image 1 = `public/fighters/poses/bigswole/00-guard.png`. Image 2 = `public/fighters/poses/bigswole/29-powerCharge.png`. Image 3 = `public/fighters/poses/bigswole/30-powerRelease.png`.

**Template**

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its POWER WINDUP and image 3 its GROUND SLAM. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `bigswole`. {KEY_TRAITS}

TASK: ONE pose, facing RIGHT: the FINISHING POSE of a super move, the moment after the ground slam of image 3. The fighter has exploded up out of the crouch: standing tall, both fists driven straight UP overhead with the arms apart in a wide V, chest out, one heel lifting off the floor, huge white eyes wide, red nose, yellow crescent earring and red neck ring clearly visible. It must look different from image 2 (fists clasped together) and image 3 (crouched slam).

LAYOUT: ONE square image, ONE figure centered, generous empty margin above the raised fists.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

**Output.** Replace `public/fighters/poses/bigswole/31-special.png`; recompute `fighters.bigswole.frames[31]` `bounds` and `contactHull` (the URL stays).

**Acceptance checklist**

- [ ] MD5 differs from `30-powerRelease.png`; the pose reads as a finish, different from slots 29 and 30.
- [ ] Planted foot on y 209; raised fists inside the cel with 1 px clear.
- [ ] Watched at the end of ATLAS CRASH in a match.

## M15. Error 333 kick extension

**Owner decision.** `docs/SPROTOS-EXPANSION-QA.md:14` describes #1870 as "one legless floating body", so a kick that reuses the punch lunge may be intended.

**Purpose.** Slot 18 `kickFull` of `sproto1870` is the active pose of every Medium kick (`src/poseAtlas.ts:533`). `/fighters/poses/sproto1870/18.png` is a byte copy of `12.png`, the punch lunge (MD5 `758e5387f61384e82b811eb426f527c8`), so Light and Medium look the same at contact.

**The pose (1 cel, proposed).** The fighter has no limbs, so a "kick" is a different whole-body strike than the punch. Slot 12 is a straight forward ram (both faces level, spike fan streaming back). Proposed: a low swinging strike led by the LOWER face: the body rolls and banks DOWN about 35 degrees so the small lower face thrusts forward and down to the right, the large upper face tilted back. Same size, same hover height. This uses the repo's hover rule for low attacks (`art/sprotos-expansion/hover-melee-requests.json`).

**Attach:** image 1 = `public/fighters/poses/sproto1870/00.png`. Image 2 = `public/fighters/poses/sproto1870/12.png` (the punch it must differ from). Image 3 = `public/fighters/poses/sproto1870/16.png` (kick chamber, the frame before). Image 4 = `public/fighters/poses/sproto1870/17.png` (half kick).

**Template**

```text
Attached: image 1 is this floating fighter's in-game GUARD sprite, image 2 its PUNCH ram, images 3 and 4 the two frames before this kick. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `sproto1870`. {KEY_TRAITS}
This fighter has NO arms and NO legs. It floats. Ignore the arms, legs, feet and soles rules above and never add limbs. Keep the floating silhouette of image 1 at the same size and the same height above the floor. Keep exactly FOUR yellow eyes and BOTH faces.

TASK: ONE pose, facing RIGHT: the KICK at full extension, continuing from images 3 and 4. The whole floating body rolls and banks DOWN by about 35 degrees so the SMALL LOWER FACE thrusts forward and down to the RIGHT and leads the strike, while the large upper face tilts back and the red spike fan streams behind. It must look clearly different from image 2, where both faces ram straight forward level.

LAYOUT: ONE square image, ONE figure centered, generous empty margin.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

**Output.** Replace `public/fighters/poses/sproto1870/18.png`; recompute `fighters.sproto1870.frames[18]` `bounds` and `contactHull`.

**Acceptance checklist**

- [ ] MD5 differs from `12.png`; at game size the kick reads differently from the punch.
- [ ] Four eyes, two faces, no limbs; same size; lowest point at the guard's hover height (about y 179), not on the floor.
- [ ] Light and Medium watched back to back in a match.

## M16. 10 Inu lead body: idle breathe

**Purpose.** Slot 1 `breathe` of `sproto3181` alternates with guard every 36 idle frames (`src/poseAtlas.ts:551-552`). The file is a byte copy of slot 0 (MD5 `22b8b4b1971c3b394a91b14fcb510ddd`), so the lead never breathes while the companion does. `docs/PAIRED-INTEGRATION-HANDOFF.md:84` says the lead "had updated breathe" frames; today that file is a copy of guard.

**The pose (1 cel).** The guard of slot 0 at the bottom of an exhale. Feet, stance width and floor contact identical to the guard, because the two cels swap in place. Shoulders drop 1-2 px, fists lower slightly, head dips slightly, chest and belly settle, and the small dark creature on the stomach shifts a little with the breath. Same face, half-lidded red eyes.

**Attach:** image 1 = `public/fighters/poses/sproto3181/00.png`. Image 2 = `public/fighters/poses/sproto3181-companion/01.png` (the companion's breathe, only to show how subtle a breathe is; do not copy its look).

**Template**

```text
Attached: image 1 is this fighter's in-game GUARD sprite. Image 2 is a DIFFERENT character's breathe pose, shown ONLY to show how small the change should be: do not copy anything from image 2. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `sproto3181`. {KEY_TRAITS}
This is ONE body of a two-body team. Draw ONLY this body, exactly as in image 1. Its partner has its own separate sheet and must not appear, not even a hand or a shadow.

TASK: ONE pose, facing RIGHT: IDLE BREATHE, the same guard as image 1 at the bottom of a slow exhale. Feet, stance width and floor contact EXACTLY as in image 1. Only small changes: shoulders drop slightly, fists lower a little, head dips slightly, chest and belly settle, and the small dark creature attached to the stomach shifts a little with the breath. Same face and half-lidded red eyes.

LAYOUT: ONE square image, ONE figure centered, generous empty margin.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

**Output.** Replace `public/fighters/poses/sproto3181/01.png`; recompute `fighters.sproto3181.frames[1]` `bounds` and `contactHull`. The companion body is unchanged.

**Acceptance checklist**

- [ ] MD5 differs from `00.png`; flipping between the two cels shows a small breath, with no foot slide (feet pixel-aligned with the guard after registration).
- [ ] Creature on the stomach still present and attached; same size and palette.
- [ ] Watched standing idle for several seconds in a match.
