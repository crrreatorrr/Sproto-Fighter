# M1 heavy finisher and M2 victory

Both are clips the code already supports. Drop the cels in, register them in `public/fighters/pose-atlas.json`, and they play: no code change. Read [the index](../2D-ART-PROMPTS.md) first for what to attach, the shared blocks, output rules and post-processing. Per-body variables are in [fighters.md](fighters.md) (Items column: M1, M2).

Fill `{BODY_ID}`, `{KEY_TRAITS}`, `{BODY_NOTES}` and the other `{...}` fields from the body's row before sending. Everything else in a template block is pasted as is.

## M1. Heavy finisher

**Purpose.** The grounded Finisher (L / B) has no drawings on 118 fighters (119 bodies). Today it falls back to the light punch's three poses held longer (`src/poseAtlas.ts:541`), so the finisher looks like the jab. A `heavy` clip of 8 cels replaces that (`src/poseAtlas.ts:473-480`).

**Applies to:** the 119 bodies with M1 in [fighters.md](fighters.md) (list also in `docs/MISSING-MODELS.md`, M1). candles counts twice (`duo`, `duo-blue`).

**Timing (from the code).** The move is `heavy`: startup 11-14 frames (per fighter, Heavy s/a/r column; Big Swole 13, Sir Sproto 14), active 6, recovery 23, at 60 fps (`BALANCE_KITS`, `src/sim/roster.ts`). `eventSelection` spreads startup over cels 0-2, active over cels 3-4 and recovery over cels 5-7 (`src/poseAtlas.ts:473-480`). So cels 3-4 are the hit, and cels 5-7 are on screen longest.

**House style.** 156 bodies already have a `heavy` clip (for example `public/fighters/motion/mox/12.png`-`19.png`). Of those, 39 have their generation request stored under `art/` (`art/sprotos-expansion/motion-requests.json`, `art/named-midday-nov02/motion-requests.json` and others), and all 39 use the same two rows: 37 a waist-high side kick, the 2 hover bodies a ram. This template copies that row text so new heavies match old ones. Weapon wielders strike with their weapon instead (variant below).

**Frame by frame**

| Cel | Phase | Pose |
| ---: | --- | --- |
| 0 | Startup | Low hip coil out of the guard; weight sinks onto the rear leg |
| 1 | Startup | Front knee chambers up from the low pelvis; torso leans back to balance |
| 2 | Startup | Knee rises to waist height; hips start to turn |
| 3 | Active | Side kick fully extended waist-high to the right; the longest reach in the sheet |
| 4 | Active | Holds the extension one beat (slight follow-through lean) |
| 5 | Recovery | Knee folds back; foot pulled in toward the support knee |
| 6 | Recovery | Kicking foot plants forward; grounded follow-through |
| 7 | Recovery | Back in combat guard, matching the guard cel |

**Attach:** image 1 = guard cel (slot 0). Image 2 = kickFull (slot 18), the medium kick the heavy must beat.

**Template (ChatGPT, one landscape 3:2 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite. Image 2 is its in-game MEDIUM KICK at full extension. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: an 8-frame HEAVY FINISHER animation: this fighter's strongest, slowest grounded strike, facing RIGHT. It must read clearly bigger than image 2: deeper coil, longer reach, whole-body commitment. Both feet stay on one shared floor level in every cell (no jumping).

LAYOUT: ONE landscape image, EXACTLY 4 columns x 2 rows = 8 equal cells, no borders or dividers, one complete figure per cell, read left to right, then top to bottom. Exactly 4 figures per row.
Row 1 HEAVY KICK: (1) low hip coil out of the guard of image 1, weight on the rear leg; (2) front knee chambers up from the low pelvis, torso leans back for balance; (3) knee rises to waist height, hips start to turn; (4) SIDE KICK fully extended waist-high to the RIGHT, straight leg from hip to heel, support foot planted, the longest reach of the whole sheet.
Row 2 HEAVY RECOVERY: (5) sustain the extended side kick one beat, slight follow-through lean; (6) knee folds back, foot pulled in toward the support knee; (7) kicking foot plants forward, grounded follow-through, torso upright; (8) back in combat guard, the same pose as image 1.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

**Weapon wielder variant** (`sproto1011`, `sproto1815`, `sproto2616` and `sproto2789` are in M1; `melo` already has a heavy): replace the two row lines with

```text
Row 1 HEAVY STRIKE: (1) low coil, the {WEAPON} drawn back past the rear hip in both hands; (2) {WEAPON} lifted high over the rear shoulder, front foot steps in; (3) torso turns, {WEAPON} starts its swing; (4) full-length {WEAPON} strike to the RIGHT at waist height, arms fully extended, the longest reach of the whole sheet.
Row 2 HEAVY RECOVERY: (5) hold the full extension one beat; (6) {WEAPON} pulled back toward the body; (7) feet re-plant, {WEAPON} returns to the ready position; (8) back in the guard of image 1, {WEAPON} held as in image 1.
```

**Output spec**

| | |
| --- | --- |
| Cels | 8, in sheet order 0-7 |
| Files | `public/fighters/motion/<body>/12.png` to `19.png` (cel 0 = `12.png`). Same numbers Yannix uses, so a later dash, jump, air kick or victory set fits around them (00-11, 20-25, 26-31) |
| Manifest | `fighters.<body>.clips.heavy`: 8 entries `{url, bounds, contactHull}`; anchor inherits `[112, 210]` |
| Code | None |

**Acceptance checklist**

- [ ] Exactly 8 cels, 256 × 256, hard alpha, no magenta fringe, at least 1 px clear border.
- [ ] Same head size, palette, face and outline as the guard cel (overlay cel 7 on the guard: they should nearly match).
- [ ] Support foot on the floor line (lowest pixel y 209) in all 8; no sliding between cels 0-2.
- [ ] Cel 3 is the longest reach, clearly longer than slot 18; cel 4 still reads as contact.
- [ ] Cel 7 returns to guard without a pop.
- [ ] No text, effects, shadow, second figure; eye count and colours right.
- [ ] Smoke checks and `sprite-scale-qa` pass; watched at game speed in the pose-atlas lab in both facings.

## M2. Victory

**Purpose.** On 117 fighters (118 bodies) the round winner just stands in guard, alternating guard and breathe (`src/poseAtlas.ts:551-552`). A `victory` clip of 6 cels replaces that.

**Applies to:** the 118 bodies with M2 in [fighters.md](fighters.md): the M1 list without Pissing Sproto (`sproto3152`), which already has a 4-cel `assistVictory`.

**Timing (from the code).** One cel per 12 outro frames over the 96-frame outro: cel index `min(5, floor(frame / 12))` (`src/poseAtlas.ts:435`, `src/animationEvents.ts:9`). Cels 0-4 play for 12 frames each, and **cel 5 holds from frame 60 through the whole result screen**, so it must be a stable, readable final pose.

**House style.** 156 bodies already have a `victory` clip. The stored requests behind them (same files as M1) all use the same rows, as drawn in `motion/mox/26.png`-`31.png`: victory guard, knees coil, hop with a fist up, landing crouch, hero stance, settled triumphant pose. `{VICTORY_FLAVOR}` lets you add one personal touch from the fighter's kit or design; leave it empty for the default fist pump.

**Frame by frame**

| Cel | Pose |
| ---: | --- |
| 0 | Confident upright victory guard: relaxes out of the fight stance |
| 1 | Knees coil, arms gather |
| 2 | Jubilant short hop with one fist punched up (feet just off the floor) |
| 3 | Stylish landing crouch |
| 4 | Proud standing hero stance |
| 5 | Settled triumphant hero pose; held through the result screen |

**Attach:** image 1 = guard cel (slot 0). Image 2 = breathe cel (slot 1).

**Template (ChatGPT, one landscape 3:2 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite and image 2 its idle BREATHE sprite. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: a 6-frame VICTORY animation after winning a round, facing RIGHT, happy and proud. {VICTORY_FLAVOR}

LAYOUT: ONE landscape image, EXACTLY 3 columns x 2 rows = 6 equal cells, no borders or dividers, one complete figure per cell, read left to right, then top to bottom. Exactly 3 figures per row.
Row 1: (1) confident upright victory guard, relaxing out of the fight stance of image 1; (2) victory knees coil, arms gather; (3) jubilant short hop with one fist punched straight up, feet just off the floor.
Row 2: (4) stylish landing crouch; (5) proud standing hero stance; (6) settled triumphant hero pose, both feet planted, chest out, big happy expression. Frame 6 is held on screen for several seconds: make it the clearest, most stable pose of the sheet.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

`{VICTORY_FLAVOR}` examples: `In frames 5-6 the fighter flexes both arms.` / `In frames 5-6 the {WEAPON} is planted upright beside the rear foot.` / empty. For the two candles bodies, `In frames 5-6 this body raises its arm toward the partner standing just off the sheet to the LEFT (do not draw the partner).` for `duo-blue`, and `... to the RIGHT ...` for `duo`. Do not invent props.

**Output spec**

| | |
| --- | --- |
| Cels | 6, in sheet order 0-5 |
| Files | `public/fighters/motion/<body>/26.png` to `31.png` (cel 0 = `26.png`), the numbers Yannix uses |
| Manifest | `fighters.<body>.clips.victory`: 6 entries `{url, bounds, contactHull}` |
| Code | None |

**Acceptance checklist**

- [ ] Exactly 6 cels, 256 × 256, hard alpha, 1 px clear border.
- [ ] Cel 2 hop: keep the sheet's scale and place it so the feet are a few pixels above y 209; do not stretch it. Every other cel stands on y 209.
- [ ] Cel 5 is stable and readable at game size (it holds through the result screen).
- [ ] Identity, palette and head size match the guard cel in every cel; no text, props or effects.
- [ ] For candles both bodies are done and read as a pair.
- [ ] Smoke checks and `sprite-scale-qa` pass; a won round watched in a real match.
