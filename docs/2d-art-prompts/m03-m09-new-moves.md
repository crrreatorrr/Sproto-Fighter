# M3-M9: new move art (needs a code change first)

These seven items are states the game already plays with borrowed drawings. Unlike M1 and M2, none of them has a pose slot or clip key today: `POSE_SLOTS` is exactly 32 (`src/poseAtlas.ts:11-18`, enforced at `:148`), clip keys and lengths are fixed (`src/animationEvents.ts:2-7`), and an unknown clip key rejects the whole roster load. So the art can be made now, but it can only be registered after a code change adds the keys and the selection branches. That change is presentation only (`src/poseAtlas.ts`, `src/animationEvents.ts`); it does not touch `src/sim/*`, so online play is unaffected.

Read [the index](../2D-ART-PROMPTS.md) first. Per-body variables are in [fighters.md](fighters.md). M3-M8 apply to all 255 fighters (275 bodies); M9 to 27 fighters (30 bodies).

**All frame counts, clip names and file numbers in this file are proposed.** The repo sets none of them. They follow the patterns the code already uses (startup / active / recovery cels like `heavy` and `airKick`) so the sampler for each new clip can mirror an existing one.

## Proposed layout of the new-move folder

One folder per body, `public/fighters/moves/<body>/`, fixed numbers per item, so a body's new-move cels sit together and a missing item leaves a visible gap:

| Files | Proposed clip key | Cels | Item |
| --- | --- | ---: | --- |
| `00.png`-`03.png` | `lowLight` | 4 | M3 |
| `04.png`-`07.png` | `airLight` | 4 | M4 |
| `08.png`-`13.png` | `airHeavy` | 6 | M5 |
| `14.png`-`15.png` | `crouchBlock` | 2 | M6 |
| `16.png`-`21.png` | `knockdown` | 6 | M7 |
| `22.png`-`24.png` | `getUp` | 3 | M7 |
| `25.png`-`28.png` | `throwUp`, `throwForward`, `throwBack`, `throwDown` (1 each) | 4 | M8 |
| `29.png` | `heldVictim` | 1 | M8 |
| `30.png`-`32.png` | `crouchSpit` | 3 | M9 (30 bodies only) |

## The code change these items need (describe only)

For the record of what the art is for; this PR makes no code change.

| Item | Where the borrowed drawing is chosen today | What the change would do |
| --- | --- | --- |
| All | `src/animationEvents.ts:2-7` (clip length tables), `src/poseAtlas.ts:158` (length check) | Add the new keys with the lengths above so the loader accepts them; keep them optional so bodies without them still load |
| M3 | `selectSlot` has no `low` branch, falls to the standing punch (`src/poseAtlas.ts:541`) | Branch for `move.id === 'low'` that samples `lowLight` with the `low` move's startup / active / recovery |
| M4 | `airLight` falls to the standing punch (`src/poseAtlas.ts:530`, `:541`) | Branch for `airLight` sampling `airLight` |
| M5 | `airMedium` and `airHeavy` share `airKick` / slots 22-23 (`src/poseAtlas.ts:473-480`, `:530`) | `airHeavy` samples `airHeavy`, falling back to `airKick` when absent |
| M6 | blockstun always draws slot 25 (`src/poseAtlas.ts:440`, `:512`) | When the defender is holding down, sample `crouchBlock` |
| M7 | knockdown rotates slot 9 flat (`src/poseAtlas.ts:495`, rotation `:592-619`); get-up shows slot 10 for 4 frames (`:492`) | `knockdown` for the flight and down phases and `getUp` for the 6-frame rise, bypassing the rotation the way authored `death` clips already do |
| M8 | up-throw uses `uppercut`, the rest share `throwRelease`, the victim shows `hit` (`src/poseAtlas.ts:503-509`) | Pick the release cel by `throwState.direction`; show `heldVictim` during the hold. A new victim pose moves the held torso landmark, so `holdContact.torso` and the core throw grips need re-measuring (see `docs/SPRITE-SCALE-WORKFLOW.md`, `poseRegistration`) |
| M9 | crouching spit shows slot 10 for the whole move (`src/poseAtlas.ts:459`, `:525`) | `isCrouchingSpit` samples `crouchSpit` with the bolt timing |

Then the usual checks: `node scripts/pose-atlas-smoke.mjs`, `node scripts/event-clips-smoke.mjs`, `npm run sprite-scale-qa`, `npm run check`, `npm run test:fast`, `npm run build`.

Fill `{BODY_ID}`, `{KEY_TRAITS}`, `{BODY_NOTES}` and the other `{...}` fields from the body's row before sending.

---

## M3. Crouching light attack (`low`)

**Purpose.** Down + Light (S+J) performs `low`, but the fighter stands up and plays the standing punch (`src/sim/combat.ts:234`, `src/poseAtlas.ts:541`). It should punch low from the crouch.

**Timing.** `low` is 5 startup, 5 active, 14 recovery on every fighter (`MOVES.low`, `src/sim/roster.ts:43`). Proposed sampling: startup → cel 0, active → cels 1-2, recovery → cel 3.

**Frame by frame (proposed 4 cels)**

| Cel | Phase | Pose |
| ---: | --- | --- |
| 0 | Startup | Crouch of slot 10; front shoulder coils back, fist chambered at the hip |
| 1 | Active | Low straight punch fully extended to the right at shin-to-knee height, torso stays low |
| 2 | Active | Holds the extension, slight follow-through |
| 3 | Recovery | Fist retracts; back in the slot 10 crouch |

**Attach:** image 1 = guard (slot 0). Image 2 = crouchLanding (slot 10), the crouch height to keep. Image 3 = punchExtended (slot 12), the standing punch to lower.

**Template (ChatGPT, one landscape 3:2 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its CROUCH, image 3 its standing PUNCH. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: a 4-frame CROUCHING LIGHT PUNCH, facing RIGHT. The fighter stays down in the crouch of image 2 the whole time: hips low, knees deeply bent, both feet planted, head no higher than in image 2. It is a quick low jab, not a big swing.

LAYOUT: ONE landscape image, EXACTLY 4 columns x 1 row = 4 equal cells, no borders, one complete figure per cell, read left to right.
(1) crouch of image 2, front shoulder coils back, punching fist chambered at the hip, other fist guards the face;
(2) low straight punch fully extended to the RIGHT at shin-to-knee height, arm straight, torso still low, the same punch as image 3 but from the crouch;
(3) hold the extension, slight follow-through;
(4) fist retracts, back to the crouch of image 2.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

Weapon wielder: replace frames 2-3 with `low poke with the {WEAPON} tip at shin height, both hands on the {WEAPON}`. Hover body: replace the TASK sentence about hips and knees with `The floating body dips low toward the floor and stays low.` and frames 2-3 with `low attack: the whole body rolls and banks DOWN by 35 degrees and rams forward low`.

**Output:** 4 cels, proposed `public/fighters/moves/<body>/00.png`-`03.png`, clip `lowLight`.

**Acceptance checklist**

- [ ] 4 cels; head height in every cel no higher than slot 10; feet planted on y 209.
- [ ] Cel 1 reaches low (fist below knee height of a standing pose) and clearly to the right.
- [ ] Cel 3 matches slot 10 closely, so the return to crouch does not pop.
- [ ] Identity, palette, size as the guard cel; no text or effects.

---

## M4. Air light attack (`airLight`)

**Purpose.** Light (J) in the air plays the grounded punch drawing mid-air (`src/sim/combat.ts:234`, `src/poseAtlas.ts:541`). Only `airMedium` and `airHeavy` have air poses today.

**Timing.** `airLight` is 4 startup, 6 active, 11 recovery (`src/sim/roster.ts:45`). Proposed sampling: startup → cel 0, active → cels 1-2, recovery → cel 3.

**Frame by frame (proposed 4 cels)**

| Cel | Phase | Pose |
| ---: | --- | --- |
| 0 | Startup | Airborne tuck, knees under the hips, punching fist chambered at the shoulder |
| 1 | Active | Quick straight mid-air jab to the right, angled slightly down, knees still tucked |
| 2 | Active | Holds the jab |
| 3 | Recovery | Fist back to guard, legs start to reach down for landing (like slot 9) |

**Attach:** image 1 = guard (slot 0). Image 2 = airRise (slot 8). Image 3 = airFall (slot 9).

**Template (ChatGPT, one landscape 3:2 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its JUMP RISE and image 3 its JUMP FALL. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: a 4-frame AIR LIGHT PUNCH done in mid-jump, facing RIGHT. All four are airborne silhouettes like images 2 and 3: no floor, no standing, feet off the ground, legs tucked or bent. A quick jab, smaller than a kick.

LAYOUT: ONE landscape image, EXACTLY 4 columns x 1 row = 4 equal cells, no borders, one complete figure per cell, read left to right.
(1) airborne tuck, knees pulled under the hips, punching fist chambered at the shoulder;
(2) quick straight mid-air jab to the RIGHT, aimed slightly downward, arm fully extended, knees still tucked;
(3) hold the jab, slight follow-through;
(4) fist returns to guard, legs begin to reach down for landing as in image 3.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

Weapon wielder: frames 2-3 become `quick one-hand {WEAPON} jab to the RIGHT, slightly downward`. Hover body: `All four are hovering silhouettes. (1) aerial back-bank coil 30 degrees; (2) quick forward ram leaning 40 degrees; (3) hold; (4) bank back level.`

**Output:** 4 cels, proposed `public/fighters/moves/<body>/04.png`-`07.png`, clip `airLight`. Lowest pixel on y 209 like the existing air cels (the engine lifts the body).

**Acceptance checklist**

- [ ] 4 airborne cels, no planted foot, same body size as the guard.
- [ ] Reads as a punch, clearly different from the air kick (slots 22-23).
- [ ] Cel 3 hands over to slot 9 without a pop.
- [ ] Identity, palette; no text, trails or effects.

---

## M5. Air heavy (`airHeavy`)

**Purpose.** Air Medium (K) and Air Finisher (L) share the same drawings (`clips.airKick` or slots 22-23), only the timing differs (`src/poseAtlas.ts:473-480`, `:530`). The air finisher needs its own, stronger drawing.

**Timing.** `airHeavy` is 8 startup, 7 active, 21 recovery (`src/sim/roster.ts:47`). Proposed: six cels sampled like `airKick` (startup → cels 0-1, active → cels 2-3, recovery → cels 4-5), the same formula `src/poseAtlas.ts:473-480` uses for air moves.

**Frame by frame (proposed 6 cels)**

| Cel | Phase | Pose |
| ---: | --- | --- |
| 0 | Startup | Big aerial wind-up: body curls, both knees pulled to the chest, arms raised |
| 1 | Startup | Body pitches forward, both legs chamber together |
| 2 | Active | Two-footed drop kick driving diagonally down-right, both legs fully extended together, arms swept back: the strongest silhouette |
| 3 | Active | Holds the drop kick |
| 4 | Recovery | Legs fold back under the hips |
| 5 | Recovery | Airborne balance, feet below the hips, ready to land |

**Attach:** image 1 = guard (slot 0). Image 2 = airKickChamber (slot 22). Image 3 = airKickFull (slot 23), the air **medium** this must look different from.

**Template (ChatGPT, one landscape 3:2 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite. Images 2 and 3 are its existing AIR MEDIUM kick (chamber and extension). Copy the character from image 1 exactly. The new move must look clearly DIFFERENT from and STRONGER than images 2 and 3.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: a 6-frame AIR HEAVY FINISHER done in mid-jump, facing RIGHT: a two-footed diving drop kick. All six are airborne silhouettes: no floor, no standing.

LAYOUT: ONE landscape image, EXACTLY 3 columns x 2 rows = 6 equal cells, no borders, one complete figure per cell, read left to right, then top to bottom. Exactly 3 figures per row.
Row 1: (1) big aerial wind-up, body curls, both knees pulled to the chest, arms raised; (2) body pitches forward, both legs chamber together, soles facing the RIGHT; (3) TWO-FOOTED DROP KICK driving diagonally DOWN and to the RIGHT, both legs fully extended side by side, arms swept back, the longest reach and strongest pose of the sheet.
Row 2: (4) hold the drop kick one beat; (5) legs fold back under the hips; (6) airborne balance, feet below the hips, ready to land.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

Weapon wielder: frames 2-3 become `overhead two-hand {WEAPON} chop plunging diagonally DOWN and to the RIGHT, arms fully extended`. Hover body: `(1) aerial back-bank coil 30 degrees; (2) drive upward and rotate forward; (3) forceful steep 45 degree downward-forward diving ram; (4) hold; (5) retract from the ram; (6) level hover.` (the repo's own hover AIR RAM row).

**Output:** 6 cels, proposed `public/fighters/moves/<body>/08.png`-`13.png`, clip `airHeavy`.

**Acceptance checklist**

- [ ] 6 airborne cels; cel 2 visibly bigger and different from slot 23 (two feet, steeper angle).
- [ ] No body-size change against the guard (the legs make the silhouette longer, not the body bigger).
- [ ] Identity, palette; no trails, impact stars or effects.

---

## M6. Crouching block

**Purpose.** Lows must be blocked while holding down (`src/sim/combat.ts:132`), but blockstun always draws the standing block (slot 25, `src/poseAtlas.ts:440`, `:512`): the fighter pops up from the crouch to block.

**Timing.** Blockstun length depends on the attack. Proposed 2 cels: cel 0 for the first part of blockstun, cel 1 for the impact push-back (or cel 0 for a block held without a hit; the code change decides).

**Frame by frame (proposed 2 cels)**

| Cel | Pose |
| ---: | --- |
| 0 | Crouching guard: slot 10 height, both forearms up in front of face and chest as in slot 25 |
| 1 | Crouching block impact: same, pushed back slightly, eyes squeezed, rear foot sliding |

**Attach:** image 1 = guard (slot 0). Image 2 = crouchLanding (slot 10). Image 3 = block (slot 25).

**Template (ChatGPT, one landscape 3:2 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its CROUCH and image 3 its standing BLOCK. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: a 2-frame CROUCHING BLOCK, facing RIGHT: the block of image 3 done while staying down in the crouch of image 2. Head no higher than in image 2, both feet planted.

LAYOUT: ONE landscape image, EXACTLY 2 columns x 1 row = 2 equal cells, no borders, one complete figure per cell, read left to right.
(1) crouching guard: hips low, knees deep, both forearms raised in front of the face and chest as in image 3, front shoulder tucked, chin down;
(2) the same crouching block absorbing a hit: body pushed back slightly, eyes squeezed, rear foot sliding back a little.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

Weapon wielder: `the {WEAPON} held crosswise in front of the body as a guard`. Hover body: `the floating body dips low toward the floor in a defensive tuck, banked back 30 degrees`.

**Output:** 2 cels, proposed `public/fighters/moves/<body>/14.png`-`15.png`, clip `crouchBlock`.

**Acceptance checklist**

- [ ] Both cels at crouch height (compare with slot 10), feet on y 209.
- [ ] Reads as blocking (arms up, guarded), not as hit (slot 24).
- [ ] Identity, palette; no shield effect or sparks.

---

## M7. Knockdown and get-up

**Purpose.** After a sweep, throw or other knockdown the game rotates the air-fall pose (slot 9) toward flat and pins it to the floor (`src/poseAtlas.ts:495`, `:592-619`), and the get-up shows the crouch for 4 frames then guard (`:492`). Docs call this out: no prone or get-up art exists (`docs/SPRITE-REWORK-QA.md:99`, `docs/CLAUDE-HANDOFF-THROWS.md:99`). This is the in-round knockdown; the round-end KO has its own `death` / `defeat` clips.

**Timing (from the code).** A knockdown has three phases (`src/sim/step.ts:139-140`, `:212`; constants `src/sim/roster.ts:774`): **flight** (variable, until the body lands), **down** (12 frames, `KNOCKDOWN_FRAMES`, or the fighter's rise delay) and **rise** (6 frames, `GETUP_FRAMES`). Proposed: `knockdown` cels 0-2 in flight, 3 at landing, 4-5 during down (5 held); `getUp` cels 0-2 over the 6 rise frames, then guard.

**Direction.** The fighter is knocked away from the attacker, so it falls on its back with the head to the LEFT and feet to the RIGHT while facing right, the same convention as the existing `death` / `defeat` floor cels.

**Frame by frame (proposed 9 cels: knockdown 6 + getUp 3)**

| Cel | Clip | Pose |
| ---: | --- | --- |
| 0 | knockdown | Impact: body jolts backward, head snaps back, feet leaving the floor, arms flung forward |
| 1 | knockdown | Airborne backward, torso tilted about 45 degrees back |
| 2 | knockdown | Near-horizontal fall, back toward the floor, head left, feet right |
| 3 | knockdown | Back hits the floor: small bounce, limbs lifted |
| 4 | knockdown | Lying flat on the back, whole body on the floor |
| 5 | knockdown | Lying still, limbs relaxed (held during the down phase) |
| 6 | getUp | Rolls to one side and pushes up on one hand |
| 7 | getUp | Kneeling on one knee, rising |
| 8 | getUp | Almost upright, stepping into guard |

**Attach:** image 1 = guard (slot 0). Image 2 = hit (slot 24). Image 3 = airFall (slot 9). Image 4 = the body's last KO floor cel ("KO floor cel" column), which shows how this body lies on the floor.

**Template (ChatGPT, one square 1:1 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its HIT reaction, image 3 its FALLING pose and image 4 how it lies on the floor after a KO. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: a 9-frame KNOCKDOWN AND GET-UP. The fighter faces RIGHT, is knocked backward, lands on its BACK with the HEAD to the LEFT and FEET to the RIGHT (like image 4), then gets up. Lying bodies stay low and keep the same body size as image 1: never stretch a lying body to standing height.

LAYOUT: ONE square image, EXACTLY 3 columns x 3 rows = 9 equal cells, no borders, one complete figure per cell, read left to right, then top to bottom. Exactly 3 figures per row.
Row 1 KNOCKED DOWN: (1) impact, body jolts backward, head snaps back, feet just leaving the floor, arms flung forward; (2) airborne backward, torso tilted 45 degrees back; (3) nearly horizontal fall, back toward the floor, head LEFT, feet RIGHT, arms trailing.
Row 2 ON THE FLOOR: (4) back hits the floor with a small bounce, arms and legs lifted; (5) lying flat on the back, whole body on the floor, head LEFT, feet RIGHT; (6) the same lying body, still, limbs relaxed, eyes dazed.
Row 3 GET UP: (7) rolls toward the RIGHT side and pushes up on one hand; (8) kneeling on one knee, rising, fists coming up; (9) almost upright, stepping into the guard of image 1.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

Hover body: replace the TASK and rows with `TASK: a 9-frame KNOCKDOWN AND RECOVERY for a floating fighter with no limbs. Row 1: (1) impact, whole body jolts and banks backward 30 degrees; (2) tumbling backward; (3) tumbling sideways, dropping. Row 2: (4) bumps onto the floor tilted sideways; (5) resting sideways on the floor; (6) same resting body, eyes dazed. Row 3: (7) lifts off the floor, still tilted; (8) rising, leveling; (9) level hover guard as in image 1.` Weapon wielder: add `The {WEAPON} stays in one hand throughout, lying along the body on the floor.`

**Output:** 9 cels, proposed `public/fighters/moves/<body>/16.png`-`21.png` (`knockdown`, cels 0-5) and `22.png`-`24.png` (`getUp`, cels 6-8).

**Acceptance checklist**

- [ ] Floor cels (3-5) lie on y 209, head left, feet right, body size equal to the guard (not enlarged, not squashed).
- [ ] `contactHull` hugs the floor: `sprite-scale-qa` runs a rotated floor-rest check; floor cels must rest without hovering or sinking.
- [ ] Get-up ends near the guard pose (cel 8 to slot 0 without a pop).
- [ ] Identity visible even lying down (face readable, eye count right).

---

## M8. Directional throws and the held victim

**Purpose.** Slots 26-28 are the whole throw vocabulary. The thrower holds in `grabReach`; on release an up-throw uses `uppercut` and forward, back and down all use the same `throwRelease`; the held victim shows its ordinary `hit` pose (`src/poseAtlas.ts:503-509`). Docs call direction-specific throw art a "prototype limitation" (`docs/SPROTOS-EXPANSION-QA.md:39`).

**Timing and motion (from the code, `src/sim/combat.ts:95-125`).** The hold lasts until release; the release pose shows for 6 frames, then `grabHold` until frame 10, then `punchRecover` (`src/poseAtlas.ts:503-505`). On release the victim flies: **up** high and nearly straight up (vy -18), **forward** low and far (vx 14, vy -8), **down** slammed into the floor (vy +12), **back** high over the thrower's shoulder (vy -22, no forward travel), and **the thrower turns to face the throw direction** for a back throw.

**Frame by frame (proposed 4 + 1 cels)**

| Cel | Clip | Pose |
| ---: | --- | --- |
| 0 | throwUp | Both arms thrust straight overhead, palms up, legs driving up, looking up |
| 1 | throwForward | Two-hand heave forward at chest height, front leg lunging, torso leaning right |
| 2 | throwBack | Having pivoted: back arched, both arms finishing an over-the-shoulder heave up and back over the head toward the left (behind it), still drawn facing right |
| 3 | throwDown | Bent forward over the front knee, both arms driven down hard toward the floor in front |
| 4 | heldVictim | Being held by the chest: lifted so the feet dangle just off the floor, arms flailing, legs limp, pained face, facing right toward the thrower |

The hands are empty in cels 0-3: the victim is the other fighter, drawn by the engine with its own `heldVictim` cel.

**Request A, thrower. Attach:** image 1 = guard (slot 0). Image 2 = grabReach (slot 26). Image 3 = grabHold (slot 27). Image 4 = throwRelease (slot 28).

**Template A (ChatGPT, one landscape 3:2 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite. Images 2, 3 and 4 are its existing GRAB, HOLD and THROW poses. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: FOUR different THROW RELEASE poses, one per throw direction, all facing RIGHT. Each is the instant the fighter hurls an opponent away. The hands are EMPTY: do not draw the opponent or any object. Both feet on one shared floor level.

LAYOUT: ONE landscape image, EXACTLY 4 columns x 1 row = 4 equal cells, no borders, one complete figure per cell, read left to right.
(1) UP THROW: both arms thrust straight up overhead, palms up, knees driving upward, chin up, looking up;
(2) FORWARD THROW: two-hand heave straight forward at chest height, arms fully extended to the RIGHT, front leg lunging, torso leaning RIGHT;
(3) BACK THROW: the fighter has just pivoted; back arched, torso twisted, both arms finishing a big heave up and back OVER ITS OWN HEAD toward the LEFT, as if flinging something over its shoulder behind it; still drawn facing RIGHT;
(4) DOWN THROW: bent forward over the front knee, both arms driven hard DOWN toward the floor just in front, a slam.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

**Request B, held victim. Attach:** image 1 = guard (slot 0). Image 2 = hit (slot 24).

**Template B (ChatGPT, one square 1:1 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite and image 2 its HIT reaction. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: ONE pose, facing RIGHT: this fighter BEING HELD in a throw. Someone off-picture holds it by the chest. Body lifted so both feet dangle a little above the floor, legs limp, arms flailing outward, head tilted back, pained face. The chest and torso centre stay clearly visible and unobstructed. Do NOT draw the person holding it, hands, or any object.

LAYOUT: ONE square image, ONE figure centered, generous empty margin.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

Weapon wielder, Template A: `the {WEAPON} stays in one hand, swung along with each throw`. Hover body, Template A: `(1) whole body pitches UP 55 degrees in a head flick; (2) forward ram lean 40 degrees; (3) spin back, banking backward 30 degrees; (4) bank DOWN 35 degrees in a downward slam`. Hover body, Template B: `the floating body tilted and jolted, as if gripped from the front`.

**Output:** 5 cels, proposed `public/fighters/moves/<body>/25.png` (up), `26.png` (forward), `27.png` (back), `28.png` (down), `29.png` (held victim).

**Acceptance checklist**

- [ ] Four release poses read as four different directions at game size; none is a copy of slot 28 or of the uppercut.
- [ ] Hands empty, no opponent, no object.
- [ ] Held victim: feet a few pixels above y 209 after registration, torso centre clear (the engine pins it to the thrower's hands), same body size as the guard.
- [ ] Throw checks (`node scripts/throw-smoke.mjs`, `node scripts/paired-contact-smoke.mjs`) after the code change and the `holdContact` update.

---

## M9. Crouching spit

**Purpose.** For the 27 horizontal-spit fighters, Down + Ranged (S+I) fires a low spit (`src/sim/roster.ts:1177`) while the body shows the crouch pose for the whole move (`src/poseAtlas.ts:459`, `:525`). `docs/DIRECTIONAL-SPIT-QA.md:49`: "no new dedicated crouched spit animation frames were generated".

**Applies to.** `HORIZONTAL_SPIT_FIGHTERS` (`src/sim/roster.ts:1091`): 27 fighters, 30 bodies (both bodies of `zepump`, `peterpan` and `solanadelray` draw the move, because team bodies copy the owner's id, `src/poseAtlas.ts:365`). M9 in the Items column of [fighters.md](fighters.md).

**Timing.** The move is `bolt`: startup 18-22, active 2, recovery 18-22 frames per fighter (`BALANCE_KITS`). Proposed sampling like `castFrame` (`src/animationEvents.ts`): startup → cel 0, release held at least 4 frames → cel 1, recovery → cel 2.

**Frame by frame (proposed 3 cels)**

| Cel | Phase | Pose |
| ---: | --- | --- |
| 0 | Startup | Crouch of slot 10; head and shoulders draw back, cheeks puff, chest fills |
| 1 | Release | Head thrust forward and low, mouth open toward the right at knee height; the same release gesture as the cast cel, done from the crouch |
| 2 | Recovery | Mouth closes, back in the slot 10 crouch |

**Attach:** image 1 = guard (slot 0). Image 2 = crouchLanding (slot 10). Image 3 = the body's cast cel ("Cast cel" column): its current standing release.

**Template (ChatGPT, one landscape 3:2 image)**

```text
Attached: image 1 is this fighter's in-game GUARD sprite, image 2 its CROUCH and image 3 its standing RANGED release. Copy the character from image 1 exactly.

Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.

MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.

CHARACTER: Sproto fighter `{BODY_ID}`. {KEY_TRAITS}
{BODY_NOTES}

TASK: a 3-frame CROUCHING SPIT, facing RIGHT: the ranged release of image 3 done low, while staying in the crouch of image 2. Head no higher than in image 2, both feet planted. Do NOT draw the spit, projectile, liquid, egg or any effect: the game draws it.

LAYOUT: ONE landscape image, EXACTLY 3 columns x 1 row = 3 equal cells, no borders, one complete figure per cell, read left to right.
(1) crouch of image 2, head and shoulders draw back, cheeks puff, chest fills;
(2) head thrust forward and LOW, mouth open toward the RIGHT at knee height, the same release gesture as image 3 but from the crouch;
(3) mouth closes, back to the crouch of image 2.

NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

If the body's cast cel releases from the hands rather than the mouth, replace frame 2 with `the same hand release as image 3, aimed low to the RIGHT at knee height, from the crouch`.

**Output:** 3 cels, proposed `public/fighters/moves/<body>/30.png`-`32.png`, clip `crouchSpit`.

**Acceptance checklist**

- [ ] 3 cels at crouch height, feet on y 209.
- [ ] Cel 1 mouth (or hands) at about knee height and pointing right, where the low spit spawns (check against the projectile origin in a match).
- [ ] No projectile drawn; identity, palette, size as the guard.
