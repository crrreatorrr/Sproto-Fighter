# M10. Team Special assist clips

**Owner decision first.** The repo calls the current behaviour the intended fallback: `docs/PARTNER-EXPANSION-QA.md:31` describes the partner system as reusing each fighter's existing intro, special, signature-cast, aerial and heavy drawings, and the audit (`docs/MISSING-MODELS.md`, M10) reads that as intended. Only four bodies have dedicated assist clips. 271 bodies × 28 cels is about 7,600 images. Confirm the work is wanted, and for which fighters, before starting. The template is complete so it is ready if the answer is yes.

Read [the index](../2D-ART-PROMPTS.md) first. Per-body variables are in [fighters.md](fighters.md) (Items column: M10).

**Purpose.** When a fighter is picked as the partner in a Team Special (P / RT), it runs in, attacks with the main fighter's contact schedule, and leaves. With assist clips it plays its own drawings for that; without them it reuses other clips (`src/poseAtlas.ts:406-457`).

**Applies to.** 252 fighters, 271 bodies: every body except `sproto3152`, `sproto3181`, `sproto3181-companion` and `vaudream`, which have assist clips (`public/fighters/assist/<body>/00.png`-`31.png`).

**No code change.** `eventSelection` tries `assistEnter` before anything else when the partner has it (`src/poseAtlas.ts:406-418`), so dropping the clips in and registering them is enough. That includes the 13 fighters in `PARTNER_ATTACKS` (`src/sim/roster.ts:395`: `sproto313`, `sproto1414`, `sproto2884`, `sproto215`, `sproto102`, `sproto834`, `sproto1815`, `sproto1601`, `sproto2789`, `sproto818`, `sproto282`, `sproto2075`, `sproto704`): their assist clips would replace their custom choreography drawings, while their effects (`src/partnerEffects.ts`) and whole-body travel (`src/teamSpecial.ts`) stay. Check those 13 in a live match, because a planted attack drawing may look wrong during a flying or diving partner move.

## Timing (from the code)

| Clip | Cels | How cels are picked (`src/poseAtlas.ts:406-418`) |
| --- | ---: | --- |
| `assistEnter` | 6 | Spread evenly from the special's start to the first contact: `min(5, floor((t - start) × 6 / (first - start)))` |
| `assistAttack` | 16 | Four beats of four cels. Cel = `(beat mod 4) × 4 + phase`, where phase is 1 for frames 0-2 after a contact, 2 for frames 3-5, 3 for frames 6-8, and 0 after that until the next contact |
| `assistExit` | 6 | From 10 frames after the last contact, 3 frames per cel |
| `assistVictory` | 4 (optional) | Win pose, 15 frames per cel, **only when the body has no `victory` clip** (`src/poseAtlas.ts:435`) |

So inside each beat, cel `4k` is the ready stance shown while waiting for the next contact (after strike `k`), `4k+1` is the impact, `4k+2` the follow-through and `4k+3` the retract. The main fighter's special has 2 to 6 contacts (`specialFrames`), so beats wrap after four.

**Skip `assistVictory` once M2 is done.** `victory` wins over `assistVictory` (`choose('victory') ?? choose('assistVictory')`). After M2 every body has a `victory` clip, so a new `assistVictory` would never be seen. The totals assume 28 cels per body; add 4 only for a body that will not get M2.

## Frame by frame

The rows follow Pissing Sproto's assist request (`art/sprotos-expansion/pissing-assist/request.json`), generalised: confident run-in, planted attacks, quick retreat.

| Cel | Clip | Pose |
| ---: | --- | --- |
| 0 | assistEnter | Low forward lean, entering from the left |
| 1 | assistEnter | Rear leg pushes into a quick step |
| 2 | assistEnter | Travelling stride |
| 3 | assistEnter | Front foot plants and brakes |
| 4 | assistEnter | Upright, settling, fists rising |
| 5 | assistEnter | Planted ready stance |
| 6 | assistAttack 0 | Ready stance between strikes, fists up |
| 7 | assistAttack 1 | Beat 1 impact: straight punch fully extended right |
| 8 | assistAttack 2 | Beat 1 follow-through |
| 9 | assistAttack 3 | Beat 1 retract |
| 10 | assistAttack 4 | Ready stance, weight shifted to the other foot |
| 11 | assistAttack 5 | Beat 2 impact: front kick or side kick waist-high to the right |
| 12 | assistAttack 6 | Beat 2 follow-through |
| 13 | assistAttack 7 | Beat 2 retract, foot replants |
| 14 | assistAttack 8 | Ready stance, low coil |
| 15 | assistAttack 9 | Beat 3 impact: rising uppercut, fist high |
| 16 | assistAttack 10 | Beat 3 follow-through, up on the toes |
| 17 | assistAttack 11 | Beat 3 retract, landing back in stance |
| 18 | assistAttack 12 | Ready stance, wide windup |
| 19 | assistAttack 13 | Beat 4 impact: strongest finisher, two-hand palm thrust to the right |
| 20 | assistAttack 14 | Beat 4 follow-through, hold |
| 21 | assistAttack 15 | Beat 4 retract toward guard |
| 22 | assistExit | Rearward weight shift |
| 23 | assistExit | First quick backward step |
| 24 | assistExit | Backpedal with guard raised |
| 25 | assistExit | Short backward hop, knees bent |
| 26 | assistExit | Lands on the rear foot |
| 27 | assistExit | Settled relaxed guard |
| 28-31 | assistVictory (optional) | Cheeky grin; one fist raised; small salute; composed guard |

**Variants.** Weapon wielder: beats 1-4 become `{WEAPON}` thrust, overhead swing, rising swing and full-length two-hand finishing strike. Hover body (`sproto1870`; `vaudream` already has assist clips): beats become forward ram (lean 40 degrees), low roll (bank down 35 degrees), upward strike (pitch up 55 degrees), strongest ram. `{KIT}` from [fighters.md](fighters.md) may flavour beat 4 (for example `{KIT}` "crushing hammer" → overhead hammer fist), but keep the impact readable and to the right.

## Requests

Four requests per body, each one landscape 3:2 sheet of 4 × 2 (request D is 4 × 1 without `assistVictory`).

| Request | Cels | Sheet |
| --- | --- | --- |
| A | 0-7: enter 0-5, attack 0-1 | 4 × 2 |
| B | 8-15: attack 2-9 | 4 × 2 |
| C | 16-23: attack 10-15, exit 0-1 | 4 × 2 |
| D | 24-27: exit 2-5 (+ 28-31 victory if wanted) | 4 × 1 (4 × 2) |

**Attach to every request:** image 1 = guard (slot 0). Image 2 = punchExtended (slot 12). Image 3 = kickFull (slot 18). For requests B-D also attach the previous sheet's cleaned output as image 4 ("continue from this sheet").

### Template A

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its PUNCH and image 3 its KICK. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: part 1 of 4 of a TAG-TEAM ASSIST animation, facing RIGHT: the fighter runs in from the LEFT, plants, and starts a four-strike combo. Feet on one shared floor level.

LAYOUT: ONE landscape image, EXACTLY 4 columns x 2 rows = 8 equal cells, no borders, one complete figure per cell, read left to right, then top to bottom. Exactly 4 figures per row.
Row 1 ENTER: (1) low forward lean, running in; (2) rear leg pushes into a quick step; (3) travelling stride, arms pumping; (4) front foot plants and brakes.
Row 2 ENTER and ATTACK: (5) upright, settling, fists rising; (6) planted ready stance, fists up; (7) ready stance between strikes, weight on the rear foot; (8) STRIKE 1 impact: straight punch fully extended to the RIGHT, like image 2.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

### Template B

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its PUNCH, image 3 its KICK, image 4 part 1 of this animation. Copy the character from image 1 exactly and continue from image 4.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: part 2 of 4 of the TAG-TEAM ASSIST animation, facing RIGHT, feet planted on one floor level.

LAYOUT: ONE landscape image, EXACTLY 4 columns x 2 rows = 8 equal cells, no borders, one complete figure per cell, read left to right, then top to bottom. Exactly 4 figures per row.
Row 1: (1) STRIKE 1 follow-through, punching arm still forward; (2) STRIKE 1 retract to guard; (3) ready stance, weight shifted to the other foot; (4) STRIKE 2 impact: side kick waist-high to the RIGHT, like image 3.
Row 2: (5) STRIKE 2 follow-through; (6) STRIKE 2 retract, foot replants; (7) ready stance, low coil; (8) STRIKE 3 impact: rising uppercut, fist high above the head.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

### Template C

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its PUNCH, image 3 its KICK, image 4 part 2 of this animation. Copy the character from image 1 exactly and continue from image 4.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: part 3 of 4 of the TAG-TEAM ASSIST animation, facing RIGHT, feet on one floor level.

LAYOUT: ONE landscape image, EXACTLY 4 columns x 2 rows = 8 equal cells, no borders, one complete figure per cell, read left to right, then top to bottom. Exactly 4 figures per row.
Row 1: (1) STRIKE 3 follow-through, up on the toes; (2) STRIKE 3 retract, landing back in stance; (3) ready stance, wide windup; (4) STRIKE 4 impact: the strongest finisher, two-hand palm thrust fully extended to the RIGHT.
Row 2: (5) STRIKE 4 follow-through, hold; (6) STRIKE 4 retract toward guard; (7) EXIT: rearward weight shift; (8) EXIT: first quick backward step.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

### Template D

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 4 part 3 of this animation. Copy the character from image 1 exactly and continue from image 4.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: part 4 of 4 of the TAG-TEAM ASSIST animation: the fighter backs out of the fight, still FACING RIGHT while moving to the LEFT.

LAYOUT: ONE landscape image, EXACTLY 4 columns x 1 row = 4 equal cells, no borders, one complete figure per cell, read left to right.
(1) backpedal with guard raised; (2) short backward hop, knees bent, feet just off the floor; (3) lands on the rear foot; (4) settled relaxed guard.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

Only if `assistVictory` is wanted (body without M2): make D a 4 × 2 sheet and add `Row 2 WIN: (5) cheeky upright grin; (6) one fist raised confidently; (7) small two-finger salute; (8) composed upright guard.`

## Output spec

| | |
| --- | --- |
| Cels | 28 per body (32 with `assistVictory`) |
| Files | `public/fighters/assist/<body>/00.png`-`05.png` enter, `06.png`-`21.png` attack, `22.png`-`27.png` exit, `28.png`-`31.png` victory. The layout the four existing bodies use |
| Manifest | `clips.assistEnter` (6), `clips.assistAttack` (16), `clips.assistExit` (6), optional `clips.assistVictory` (4), entries `{url, bounds, contactHull}` |
| Code | None |
| Checks | `npm run partners-qa` (`scripts/pissing-assist-qa.mjs`, `scripts/partner-expansion-qa.mjs`) in addition to the usual ones; `art/partner-expansion-lab.html` for a visual pass |

## Acceptance checklist

- [ ] 28 cels (or 32) in the exact order above; all four sheets of a body look like one animation (same size, palette and floor line).
- [ ] Cels 7, 11, 15 and 19 are clear impacts to the right; cels 6, 10, 14 and 18 are ready stances that can hold for many frames.
- [ ] Enter starts moving in from the left; exit backs out to the left; the fighter faces right throughout.
- [ ] Identity, palette and size match the guard in every cel; no partner, effects or text.
- [ ] Watched in a real Team Special with this fighter as partner, with a 2-contact and a 6-contact main fighter, and for the 13 `PARTNER_ATTACKS` fighters during their flying or diving moves.
