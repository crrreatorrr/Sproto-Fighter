# ChatGPT prompts for the missing 2D art

- **Date:** 2026-12-14
- **For:** the 16 partial items in [MISSING-MODELS.md](MISSING-MODELS.md) (M1-M16). Every one is extra sprite art for an existing fighter. Nothing here is a new character, stage or prop.
- **Checked against:** `origin/main` at `3ec67bc`: `public/fighters/pose-atlas.json`, `src/poseAtlas.ts`, `src/animationEvents.ts`, `src/sim/roster.ts`, `src/sim/combat.ts`, `src/sim/step.ts`, the art requests under `art/` and the docs cited below.
- **Who makes the art:** ChatGPT image generation, from the templates in this folder. These docs make no images and change no code.

| File | What is in it |
| --- | --- |
| This file | Summary, how to use ChatGPT for this game, the shared prompt blocks, post-processing, the T-pose reference sheet template |
| [2d-art-prompts/m01-m02-heavy-and-victory.md](2d-art-prompts/m01-m02-heavy-and-victory.md) | M1 heavy finisher, M2 victory. Data only, no code change |
| [2d-art-prompts/m03-m09-new-moves.md](2d-art-prompts/m03-m09-new-moves.md) | M3 crouching light, M4 air light, M5 air heavy, M6 crouching block, M7 knockdown and get-up, M8 directional throws and held victim, M9 crouching spit. Each needs a code change before the art can play |
| [2d-art-prompts/m10-team-special-assist.md](2d-art-prompts/m10-team-special-assist.md) | M10 Team Special assist clips. Needs an owner decision first |
| [2d-art-prompts/m11-m16-single-fixes.md](2d-art-prompts/m11-m16-single-fixes.md) | M11-M16, one fighter each |
| [2d-art-prompts/fighters.md](2d-art-prompts/fighters.md) | The per-fighter variable table: all 275 bodies, the cels to attach, traits, timing and which items apply |

## Summary

A **body** is one drawn figure with its own atlas. 255 fighters have 275 bodies, because 20 fighters are two-body teams (for example candles = `duo` + `duo-blue`). Every body is drawn separately. A **cel** is one 256 × 256 PNG frame. A **request** is one ChatGPT image (one sheet of cels) at the layouts given per item.

| Item | Art | Fighters (bodies) | Cels per body | Total cels | ChatGPT requests | Destination | Code change |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| [M1](2d-art-prompts/m01-m02-heavy-and-victory.md#m1-heavy-finisher) | Heavy finisher clip | 118 (119) | 8 | 952 | 119 | `public/fighters/motion/<body>/12.png`-`19.png`, `clips.heavy` | No |
| [M2](2d-art-prompts/m01-m02-heavy-and-victory.md#m2-victory) | Victory clip | 117 (118) | 6 | 708 | 118 | `public/fighters/motion/<body>/26.png`-`31.png`, `clips.victory` | No |
| [M3](2d-art-prompts/m03-m09-new-moves.md#m3-crouching-light-attack-low) | Crouching light attack | 255 (275) | 4 (proposed) | 1,100 | 275 | Proposed `public/fighters/moves/<body>/00.png`-`03.png` | Yes |
| [M4](2d-art-prompts/m03-m09-new-moves.md#m4-air-light-attack-airlight) | Air light attack | 255 (275) | 4 (proposed) | 1,100 | 275 | Proposed `moves/<body>/04.png`-`07.png` | Yes |
| [M5](2d-art-prompts/m03-m09-new-moves.md#m5-air-heavy-airheavy) | Air heavy, separate from air medium | 255 (275) | 6 (proposed) | 1,650 | 275 | Proposed `moves/<body>/08.png`-`13.png` | Yes |
| [M6](2d-art-prompts/m03-m09-new-moves.md#m6-crouching-block) | Crouching block | 255 (275) | 2 (proposed) | 550 | 275 | Proposed `moves/<body>/14.png`-`15.png` | Yes |
| [M7](2d-art-prompts/m03-m09-new-moves.md#m7-knockdown-and-get-up) | Knockdown (6) and get-up (3) | 255 (275) | 9 (proposed) | 2,475 | 275 | Proposed `moves/<body>/16.png`-`24.png` | Yes |
| [M8](2d-art-prompts/m03-m09-new-moves.md#m8-directional-throws-and-the-held-victim) | Four throw releases and a held-victim pose | 255 (275) | 5 (proposed) | 1,375 | 550 | Proposed `moves/<body>/25.png`-`29.png` | Yes |
| [M9](2d-art-prompts/m03-m09-new-moves.md#m9-crouching-spit) | Crouching spit | 27 (30) | 3 (proposed) | 90 | 30 | Proposed `moves/<body>/30.png`-`32.png` | Yes |
| [M10](2d-art-prompts/m10-team-special-assist.md) | Team Special assist: enter, attack, exit (+ optional win) | 252 (271) | 28 (32 with `assistVictory`) | 7,588 (8,672) | 1,084 | `public/fighters/assist/<body>/00.png`-`27.png` (`28`-`31`), `clips.assist*` | No. Owner decision |
| [M11](2d-art-prompts/m11-m16-single-fixes.md#m11-candles-blue-body-kick-recovery) | candles blue body, kick recovery | 1 (1) | 1 | 1 | 1 | New `public/fighters/poses/duo-blue/19-kickRecover.png`, `frames[19]` | No |
| [M12](2d-art-prompts/m11-m16-single-fixes.md#m12-candles-ko-sequence) | candles KO, both bodies | 1 (2) | 16 | 32 | 4 | Proposed `public/fighters/identity/duo/16.png`-`31.png` and `identity/duo-blue/`, `clips.death` | No. Owner decision |
| [M13](2d-art-prompts/m11-m16-single-fixes.md#m13-virtuagram-air-kick-extension) | Virtuagram air kick | 1 (1) | 1 | 1 | 1 | `public/fighters/poses/guest14/23-airKickFull.png`, `frames[23]` | No |
| [M14](2d-art-prompts/m11-m16-single-fixes.md#m14-big-swole-special-pose) | Big Swole special pose | 1 (1) | 1 | 1 | 1 | `public/fighters/poses/bigswole/31-special.png` | No |
| [M15](2d-art-prompts/m11-m16-single-fixes.md#m15-error-333-kick-extension) | Error 333 kick | 1 (1) | 1 | 1 | 1 | `public/fighters/poses/sproto1870/18.png` | No. Owner decision |
| [M16](2d-art-prompts/m11-m16-single-fixes.md#m16-10-inu-lead-body-idle-breathe) | 10 Inu lead body, breathe | 1 (1) | 1 | 1 | 1 | `public/fighters/poses/sproto3181/01.png` | No |
| [T-pose](#t-pose-reference-sheet-template) | Reference sheet, not shipped | 255 (275) | 1 | 275 | 275 | `art/<body>/chatgpt/tpose.png` (working file) | No |
| **Total shipped** | | | | **17,625** (18,709 with `assistVictory`) | **3,285** | | |

"Proposed" marks a frame count the repo does not set. M3-M9 have no slot or clip in the code today (`POSE_SLOTS` is exactly 32 and clip lengths are fixed), so the counts, clip names and the `moves/` folder are planning proposals for the code change to settle. The numbering in that folder is fixed per item so each body's new-move cels sit in one place.

Scale: M3-M8 and M10 together are about 15,900 cels. Do a pilot first: Golden Sproto (`rivet`, has M1, M2, M9, M10), candles (`duo` and `duo-blue`, a paired team with M11 and M12) and Virtuagram (`guest14`, M13). Yannix (`mox`) already has every clip and is the reference for what finished clips look like (`public/fighters/motion/mox/00.png`-`31.png`).

## 1. How to use this with ChatGPT

### 1.1 Order of work for one body

1. Open a **new ChatGPT chat for each body**. Never put two bodies in one chat, not even the two halves of a team: ChatGPT blends them.
2. Optional, recommended for the first sheet of a body: generate the [T-pose reference sheet](#t-pose-reference-sheet-template). It locks the look in that chat. Check it against the guard cel before going on.
3. For each item that applies to the body (the "Items" column of [fighters.md](2d-art-prompts/fighters.md), plus M3-M8 for everyone), attach the listed cels, paste the item's template with the variables filled in, and send **one template per message**.
4. Check the sheet against the item's acceptance checklist. If it fails, send the same prompt again with the failing rule repeated at the top ("You drew text on the jacket. No text."). Do not ask ChatGPT to "edit" a sheet: edits drift the palette.
5. Download the PNG and post-process it ([1.6](#16-post-processing-describe-only-nothing-here-changes-code)).

### 1.2 What to attach every time

ChatGPT has never seen these fighters. The prompt text alone is not enough; the attached cels are the identity authority. Attach real files from the repo, never a screenshot of the game.

| Image | File | Every template? |
| --- | --- | --- |
| Image 1 | The body's **guard cel**, slot 0: `public/fighters/poses/<body>/00.png` or `00-guard.png`. Exact path per body in the "Guard cel" column of [fighters.md](2d-art-prompts/fighters.md) | Yes, always first |
| Image 2, 3 | The pose slots or clip cels the template names (for example slot 10 crouch, slot 18 kick). Exact path: `fighters.<body>.frames[N].url` in `public/fighters/pose-atlas.json`, printed by the command below | Per template |
| Last image | The T-pose sheet from this chat, if you made one | Optional |

Print every slot path of a body (run from the repo root; a few bodies keep some slots in `scale-fix/` or `identity/` subfolders, so do not guess file names):

```sh
node -e 'const m=require("./public/fighters/pose-atlas.json").fighters,b=process.argv[1],u=f=>f.url??f;for(const i of [0,1,9,10,12,16,18,19,22,23,24,25,26,27,28,29,30,31])console.log(String(i).padStart(2,"0"),"public"+u(m[b].frames[i]))' rivet
```

Slot numbers used by the templates (`POSE_SLOTS`, `src/poseAtlas.ts:11-18`): 0 guard, 1 breathe, 8 airRise, 9 airFall, 10 crouchLanding (today's crouch), 12 punchExtended, 16 kickChamber, 17 kickHalf, 18 kickFull, 19 kickRecover, 22 airKickChamber, 23 airKickFull, 24 hit, 25 block, 26 grabReach, 27 grabHold, 28 throwRelease, 29 powerCharge, 30 powerRelease, 31 special.

The fighter's large portrait (`public/portraits/large/<fighter id>.webp`, 400 × 400) is only for the T-pose sheet. It is a different crop and style from the cels, so do not attach it to clip requests.

### 1.3 The shared prompt blocks

Every template below contains these three blocks, already pasted in, so a template can be copied whole.

**Style lock.** This is the repo's own wording, copied unchanged from the requests that made the shipped motion clips (`art/named-midday-nov02/motion-requests.json`). About 500 other fighter requests under `art/` open with the same paragraph, with "slender long torso" where this one says "the specific body shape described below". It is what makes new cels match the existing ones: pixel art with stepped pixels and dark outlines, one actor per cell, facing right, magenta background.

```text
Production PIXEL ART for the existing Sproto fighting game. Crisp stepped pixels, dark outlines, compact limited-color shading. Not smooth vector or painterly art. Each cell contains exactly ONE complete actor facing RIGHT, consistent three-quarter side view. Preserve the reference identity, facial shape, exact eye count, colors, clothing, accessories and the specific body shape described below. Same head, torso and limb proportions in every frame. Exactly two arms and two legs per actor, legs rooted at the LOWEST pelvis below the belly. Low hip, chambered knee and connected ankle for every kick. Never attach legs to the chest. Keep all limbs and feet wholly inside their own cell with generous empty margins; no clipping. Flat solid pure MAGENTA #ff00ff background, no grid lines, labels, shadows, trails, floating particles or weapons. Worn/held identity accessories must remain attached to body or hand. Extend cropped lower bodies conservatively using matching skin/clothing colors and simple shoes. Complete separate body drawings; no limb cutouts. Both feet need readable soles. No extra subjects.
```

**Match block** (added for ChatGPT, which works from attachments rather than the repo's media IDs):

```text
MATCH THE ATTACHED SPRITES. Image 1 is this fighter's shipped in-game guard cel. Copy its exact design: head shape and size, face, eye count and colours, mouth, ears/spikes, clothing, hands, feet, palette, outline weight and pixel density. This is new animation for an existing character, not a redesign: no new colours, accessories, hairstyles or details, nothing cuter, older, more realistic or more detailed. Same body size in every cell as in image 1; crouching and lying poses are lower, never enlarged. Same three-quarter side view, facing RIGHT, in every cell. All cells line up on one shared floor level unless a cell is airborne.
```

**Negative block:**

```text
NEGATIVE: no text, letters, numbers, labels or logos anywhere, including on clothing and screens; no floor line, shadow, scenery, frame or cell borders; no blur, motion lines, speed lines, sparks, impact stars, projectiles or other effects (the game draws its own effects); no opponent, partner or second character; no extra, missing or duplicated limbs, fingers or eyes; nothing cropped by the cell edge.
```

**Body-note snippets.** Put the ones that apply to the body into `{BODY_NOTES}` (the "Notes" column of [fighters.md](2d-art-prompts/fighters.md) says which). They come after the style lock on purpose, so they override its two-arms-two-legs and no-weapons lines where needed.

| Body note | Paste this |
| --- | --- |
| Paired body (20 teams, 40 bodies) | `This is ONE body of a two-body team. Draw ONLY this body, exactly as in image 1. Its partner has its own separate sheet and must not appear, not even a hand or a shadow.` |
| Hover body (`sproto1870`, `vaudream`) | `This fighter has NO arms and NO legs. It floats. Ignore the arms, legs, feet and soles rules above and never add limbs. Keep the floating silhouette of image 1 at the same size and the same height above the floor. Attacks are whole-body motion: windups bank BACKWARD by 30 degrees; straight RAM contacts lean FORWARD by 40 degrees with intense focused eyes; upward strikes pitch UP by 55 degrees; low attacks roll and bank DOWN by 35 degrees; air attack contacts form a steep 45 degree downward-forward dive. Keep the exact eye count in every cell.` (angles from `art/sprotos-expansion/hover-melee-requests.json`) |
| Weapon wielder (`sproto1011` staff, `sproto1815` halberd, `sproto2616` staff, `sproto2789` staff, `melo` sword; from `docs/WEAPON-SCALE-QA-20261104.md`) | `The held {WEAPON} is part of the character, the one weapon allowed. It stays attached to the hand in every cell at the same size as in image 1. Every strike is made with the {WEAPON}, not with fists or kicks.` |
| Different anchor or render scale (`vaudream` anchor `[112,234]`; render scale other than 1.25 on `anni`, `solanadelray`, `solanadelray-companion`, `zepump-companion`, `sproto3181-companion`, `nosmileclown-companion`) | Nothing in the prompt. Post-processing matches the body's own guard cel, see 1.6. |

### 1.4 Output rules

| Rule | Value | Source |
| --- | --- | --- |
| Final cel | 256 × 256 RGBA PNG, hard alpha (every pixel fully opaque or fully transparent) | `width`/`height` 256 on all 275 bodies; shipped cels have alpha 0 or 255 only |
| Baseline | Feet on the floor line: anchor `[112, 210]`. The lowest opaque row of a standing cel is y 209. Airborne cels sit on the same line (the engine lifts the body), as Yannix's jump and air kick cels do | `anchor` in `pose-atlas.json`; `motion/mox/06-25.png` bounds |
| Exceptions | `vaudream` anchor `[112, 234]`. `sproto1870` hovers: its lowest pixel is about y 179 | manifest; `poses/sproto1870/00.png` bounds |
| Figure size | Same size as the body's own guard cel. Standing guards are 118-128 px tall (median 128) inside the 256 cel | measured on all 275 guard cels |
| Facing | Right. The engine mirrors the cel for left-facing play, so draw right only and keep the design's asymmetry as in image 1 | `facing: 1` on every body |
| Background | Flat pure magenta `#FF00FF`, keyed out in post-processing. A transparent background is also fine if ChatGPT offers it. Never white, grey, gradient, checkerboard or scenery | repo style lock; `art/sprotos-expansion/process.py` keys magenta |
| Content | One complete figure per cell. No text, numbers, logos, floor, shadow, effects, projectiles, opponents or partners | style lock, negative block |
| Sheet layout | Regular grid, equal cells, no borders, read left to right then top to bottom. Cell count and frame order exactly as the template lists | each template |
| ChatGPT canvas | 4 × 2, 3 × 2, 4 × 1, 3 × 1 and 2 × 1 sheets: landscape 3:2 (1536 × 1024). 3 × 3 sheets and single cels: square (1024 × 1024). T-pose: portrait 2:3 (1024 × 1536) | ChatGPT image sizes |

Clip lengths are fixed by code, and a wrong count rejects the whole roster load (`src/poseAtlas.ts:158`): `heavy` 8, `victory` 6, `airKick` 6, `death` 16, `assistEnter` 6, `assistAttack` 16, `assistExit` 6, `assistVictory` 4 (`src/animationEvents.ts:2-7`).

### 1.5 Consistency rules

- **One body per chat, one template per message.** Keep all sheets of one body in the same chat so palette and proportions hold.
- **Attach the guard cel every time**, even later in the same chat.
- **Same body size in every cell.** Crouching and lying poses are lower, never stretched to standing height. A raised arm, kick or weapon makes the silhouette bigger, not the body.
- **Check identity cell by cell:** eye count and colour (Virtuagram has four pupils, Bongraker two faces, `sproto313` four eyes), mouth shape and teeth, ears, spikes, hat, scarf, gloves or bare hands, shoes, clothing colours. The traits column lists what to check per body.
- **Naming.** In the prompt call the fighter "Sproto fighter `<body id>`". Do not paste the display name. Several names reference real people (for example the "Bitcoin ..." fighters), and ChatGPT may refuse or try a likeness; these are cartoon Sprotos, and the attached cel is all it needs.
- **No text anywhere.** Reject any sheet with letters, digits or a logo on clothing, a screen or a badge (`vaudream`'s screen stays blank). Do not paint text out by hand.
- **Reject and resend** when a cell is cropped, a figure is missing or duplicated, a cell holds two figures, limbs are detached or extra, or the count is wrong.
- **Paired teams:** both bodies of a team should get the same clip in the same batch so they play together (candles win and lose together).

### 1.6 Post-processing (describe only; nothing here changes code)

The repo has done this before for its own generated sheets: `art/sprotos-expansion/process.py` is the shared normalizer and `docs/SPRITE-SCALE-WORKFLOW.md` is the acceptance gate. These steps follow them.

1. **Keep the original.** Save the ChatGPT PNG unchanged as `art/<body>/chatgpt/<item>-<yyyymmdd>-raw.png`.
2. **Key the background.** Magenta pixels become transparent. `process.py` treats a pixel as key when `min(R, B) - G > 65` and `R > 125` and `B > 125`, and flood-fills only a border-connected white background if one came back. Then make alpha hard: alpha < 128 transparent, the rest opaque. Remove any magenta fringe left on the outline.
3. **Cut the cels.** Take each connected figure (ignore specks smaller than about 2.5% of a cell), sort into rows by height, then left to right. The grid is only a layout hint: a raised fist may overhang its cell. The count must equal the template's cell count.
4. **Scale once per sheet.** Choose one uniform scale for the whole sheet so the head and torso match the guard cel (image 1). Measure an upright cell, not a crouch or a kick: a standing figure about the guard's height (118-128 px, median 128). Use nearest-neighbour resampling. Never fit each cel to its own bounding box (see "Authoring contract" in `docs/SPRITE-SCALE-WORKFLOW.md`).
5. **Register to the anchor.** Paste each cel into a transparent 256 × 256 canvas with the planted support foot centred on x 112 and the lowest support pixel on y 209, so the floor line is y 210 (`vaudream`: 234; `sproto1870`: same hover height as its guard cel). Airborne cels: lowest pixel on y 209, like the existing air cels. Floor cels (lying): body on y 209, lower than standing, not enlarged. Leave at least 1 px of transparent border on every side: `process.py` rejects a cel that touches the edge ("canonical clipping"). A long kick may reach x 254.
6. **Name and file it** at the destination given per item (two-digit numbers, `00.png` style).
7. **Register it in `public/fighters/pose-atlas.json`** (data, not code). For a clip: `fighters.<body>.clips.<name>` is an array of exactly the clip's length, each entry `{ "url": "/fighters/<folder>/<body>/NN.png", "bounds": [l, t, r, b], "contactHull": [[x, y], ...] }`. `bounds` is the opaque box with right and bottom exclusive (Pillow `getbbox()`), `contactHull` is the convex hull of the opaque pixels (`hull()` in `process.py`). Recompute both from the final PNG, never copy them. For a replaced pose slot: point `fighters.<body>.frames[N].url` at the file and recompute its `bounds` and `contactHull`. Then bump the manifest's top-level `revision` string so browsers fetch the new files. Items M3-M9 need code first (see that file); until then their cels cannot be registered.
8. **Check.** `node scripts/pose-atlas-smoke.mjs`, `node scripts/event-clips-smoke.mjs`, `npm run sprite-scale-qa -- --out <dir> --baseline <report.json from before>`, `npm run check`, `npm run test:fast`, `npm run build`. Then watch the move at game speed in `/art/pose-atlas-lab.html` (both facings) and in a real match. A passing script is not visual approval.

Release builds pack the cels into sheets with `scripts/build-sheets.py`; nothing extra is needed for that.

## T-pose reference sheet template

**Purpose.** Lock a body's look in a fresh ChatGPT chat before asking for clips, and give a clean front view to check against. It is a working reference only: the game never shows a T-pose, and the file is not shipped (`art/<body>/chatgpt/tpose.png`).

**Attach:** image 1 = guard cel (slot 0). Image 2 = breathe cel (slot 1). Image 3 = `public/portraits/large/<fighter id>.webp`.

**Output:** one portrait 2:3 image, one figure, front view. Not cut, not scaled, not registered.

```text
Attached: image 1 and image 2 are this fighter's in-game sprites (side view, facing right). Image 3 is its menu portrait. Use them only to copy the character's exact design.

Draw a CHARACTER REFERENCE SHEET of ONE cartoon fighter, Sproto fighter `{BODY_ID}`, in the same pixel-art style as image 1: crisp stepped pixels, dark outlines, compact limited-color flat shading, not smooth vector, not painterly, not 3D.

POSE: T-pose, FRONT VIEW, facing the viewer. Arms straight out to the sides at shoulder height, hands open, palms down, fingers together. Legs straight, feet shoulder-width apart, both soles flat on one level. Head straight, neutral calm expression, eyes open. Whole body visible from the top of the head (including spikes, ears, hat or hair) to the soles, centered, with generous empty margin all round.

IDENTITY: copy image 1 exactly: head shape, face, exact eye count and colors, nose, mouth and teeth, ears and spikes, skin colors, clothing, gloves or bare hands, shoes, accessories and body proportions. {KEY_TRAITS} Front view means you show the side of the head and body that image 1 hides; continue the same colors and clothing simply and plausibly. Do not invent new clothing, symbols or accessories.

{BODY_NOTES}

BACKGROUND: plain flat light grey #D0D0D0, nothing else.

NEGATIVE: no text, letters, numbers, labels, arrows, measurement lines, turnaround views, color swatches, logos or watermark; no floor, shadow, scenery or frame; no second character; no weapon unless image 1 holds one (then hold it loosely in one outstretched hand, pointing down).
```

For a hover body replace the POSE paragraph with: `POSE: FRONT VIEW, facing the viewer, floating, whole body visible and centered. It has no arms or legs; do not add any.` For a weapon wielder, `{BODY_NOTES}` carries the weapon line.

**Accept when:** one figure, front view, arms level and straight, every identity point of image 1 present (eye count, mouth, ears, colours, clothing), no text, plain background.

## Template variables

| Variable | Meaning | Where it comes from |
| --- | --- | --- |
| `{BODY_ID}` | The body's atlas id, for example `rivet`, `duo-blue`, `sproto3181-companion` | Body column of [fighters.md](2d-art-prompts/fighters.md) |
| `{FIGHTER_ID}` | The roster id (same as the body for single-body fighters) | Fighter id column |
| `{KEY_TRAITS}` | One short paragraph of visual traits | Key visual traits column |
| `{BODY_NOTES}` | Body-note snippets from 1.3, or nothing | Notes column |
| `{WEAPON}` | staff, halberd or sword | Notes column |
| `{HEAVY_TIMING}` | Heavy startup / active / recovery frames | Heavy s/a/r column |
| `{KIT}` | The fighter's special name and move signature, for attack flavour | Kit column |

Back to [MISSING-MODELS.md](MISSING-MODELS.md).
