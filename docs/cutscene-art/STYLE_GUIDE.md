# Sproto Arena style guide

Measured from the repo on 1 Dec 2026. Every ChatGPT prompt in `cutscenes/` pastes the style anchor from the bottom of this file, unchanged, so a new chat still matches the game.

The look to match is the **shipped story stills**, not a new style. Those stills are detailed pixel illustrations: chunky pixels, black contours, dithered lamps and neon, wide stages, big-headed sprotos standing in the lower half. They already sit in the journey dialog at 16:9 with `image-rendering: pixelated`.

## Frame

| Fact | Value | Source |
| --- | --- | --- |
| Fight canvas | 1280 × 720 | `index.html` canvas `#game`; `src/sim/constants.ts` `WIDTH = 1280`; `src/stage.ts` draws scenery into 1280×720 |
| Floor line | y = 578 | `src/sim/constants.ts` `FLOOR = 578` |
| Stage source | 1280 × 720 PNG, shown as WebP | `public/stages/higgsfield/trenches.png`; `webpCopy()` in `src/stage.ts` |
| Cutscene frame | 16:9, `object-fit: contain`, pixelated | `src/storyCutscene.css` `.story-cutscene-art` and `img` |
| Dialog chrome around the picture | width up to 960px; picture width `min(100%, max(530px, 52dvh * 16/9))` | `src/storyCutscene.css` |
| Pose source cell | 256 × 256, nearest-neighbor in the match | `public/fighters/pose-atlas.json`; `ctx.imageSmoothingEnabled = false` in `src/storyAnimation.ts` `draw` and `src/stage.ts` `drawStagePreview` |
| Camera | Side view. Horizon in the upper half. Floor band in the lower third. Fighters read at roughly a quarter to a third of the 720 height in a wide still, larger in a close-up. Existing still `public/story/trenches/01-wake.webp` is the proportion to copy. | story stills; floor constant |
| Type in the UI (never inside the picture) | Pixelify Sans | `index.html` preload `/fonts/PixelifySans.woff2`; `src/pixelUI.css`; `src/render.ts` HUD |
| Caption sits **under** the picture today | `.story-cutscene-caption`, border `#7d6046`, speaker `#f9c88c`, line `#f3f0f7` | `src/storyCutscene.css` |

Generate masters at **1280×720**. File finished WebPs later at `public/story/<folder>/<panel>.webp`, which is what `storyCutsceneArt()` loads. Drop PNG masters in `public/cutscenes/` first. That folder is only an inbox.

**Safe area.** The line is not painted on the picture. It types in the caption under the art (`mountStoryCutscene` in `src/storyCutscene.ts`). Keep faces, hands, and the one important prop out of the bottom 140 pixels (about y 580–720) anyway, so a later overlay cannot cover them. The top 70 pixels can hold sky, pipes, or neon. Do not put a title, a name, or a letter anywhere in the picture. The journey title already sits above the art in `#journey-title`.

## Palette pulled from code

UI and night:

| Hex | Role | Where |
| --- | --- | --- |
| `#081326` | Page background | `src/style.css` `:root`, `index.html` theme-color |
| `#070911` | Menu night, mystic ink | `src/mysticUI.css` `--mystic-ink` is `#0b0d19`; page background `#070911` |
| `#0b0d18` | Cutscene frame fill | `src/storyCutscene.css` `.story-cutscene` |
| `#09121e` | Empty art well | `.story-cutscene-art` |
| `#dec48b` | Mystic gold | `--mystic-gold` |
| `#f9c88c` | Cutscene speaker | `.story-cutscene-speaker` |
| `#7d6046` | Cutscene frame line | `.story-cutscene` border |
| `#f4e8c5` | Round banner | `src/render.ts` KO banner |
| `#050a14` | Banner veil | same |
| `#3c8dff` / `#ff4f5f` / `#ffda45` | UI blue, red, yellow | `src/style.css` `--blue --red --yellow` |
| `#ffe064` | Versus “VS”, countdown gold | `src/versusScreen.css` |
| `#6db6ff` / `#ff6876` | Versus P1 / rival card edges | same |

Stage accents (`src/stage.ts` `STAGES`):

| Stage | Accent |
| --- | --- |
| Mudline Trenches | `#d6a05c` |
| Circuit Gate | `#64d7df` |
| Neon Tomorrow (free play) | `#df86de` |
| Tidebreak Marina | `#66d7e8` |
| Sproto Ranch | `#efbd7a` |
| Crown Relay Chamber | `#e5b65f` |
| Moonkeep Castle (free play) | `#adabed` |
| HPOS10i Club | `#efaa65` |
| The Hatchery | `#c4d75c` |
| Verse Gate | `#ad92f4` |

Placeholder paints in `buildPlaceholder()` (`src/stage.ts`) are the fallback when a panorama is missing. Use them as the local color of a region:

- Trenches night `#142b42`, concrete `#34434b`, mud `#685143`, lamp `#ecb765`.
- Marina sky `#406978`, water `#397b89`, deck `#bea57b`.
- Club wall `#302c39`, bar wood `#694939`, lamp `#dda96a`.
- Throne night `#272b47`, stone `#62616f`.
- Hatchery hive `#171d31`, shell `#765130`, egg glow `#c3c535` / `#e2e84b`.
- Verse ink `#17172d`, gate ring `#69d5ef`, outer ring `#7c6bc6`, deck `#363d5d`.

Fighter HUD colors are the roster `color` fields in `src/sim/roster.ts` (health bar uses that hex). They are accent lights, not a license to recolor the sprite.

Particles in `src/render.ts`: sparks `#ffd084` and `#ff771f`; heal glow `#54f5a7` to `#bdffdf`. Magenta eye-glow for a gripped mind is the stills’ existing signal color (see `public/story/trenches/03-march.webp`). Use about `#d24ad4`. It is light in the eyes only.

## Line, light, mood

- Outlines are black and a few pixels thick on characters. Backgrounds use darker pixel clusters, not a second ink line around every brick.
- Shading is two or three steps per material. Dither does the lamps, the rain, and the neon bloom.
- Light is local: a practical lamp, a portal ring, an egg, a frozen sun. No soft studio key.
- Rain, when the trenches are in frame, is vertical pixel streaks. Puddles repeat the lamp color.
- Glitch seams, when a prompt asks for them, are a one-pixel offset in the masonry or a repeated ripple in water. They are not HUD scanlines and they contain no glyphs.
- Loop motif: the same splash, the same sun, the same street arrow, the same egg row. Show the repetition in the picture. Do not label it.
- The world is a digital place that looks like a place. Concrete, neon, yacht glitter, ranch dust, castle gold, club neon, hive resin, verse stone. It should not look like a circuit board worn as skin.

## What a sproto is, in the picture

Sprotos are minds in a digital world. Draw them as the furry, big-headed fighters already in the game. No metal joints, no visors, no antennae, no panel lines, no robot teeth, no “powered armor” as their body.

These are machines, and they may look mechanical when a prompt names them:

- Nobu is not in this game’s scenes.
- VMU (`vaudream`) is a legless floating casing with a face. He is a sproto consciousness in that form. His screen stays blank. No letters, no the syllabic display name, no numerals.
- Juicy’s robot and Morelight’s mecha are **spectacle shells** already played by `storyAnimationPlan` in `src/storyAnimation.ts`. The mind steps out as the sproto. The shell can sit empty. Do not draw the sproto as the robot.
- Nick’s dragon is a mount from the `nick-mount` / `nick-flight` sheets, not a claim about what Nick is.
- A hollow egg in the Hatchery is an empty cast. It has no face. Do not invent a printer, a press operator, or a maker.

The Voice is an alarm. If it is in frame at all, it is magenta pressure in the eyes, or a ripple with no source. No mouth, no mask, no silhouette of a speaker, no figure outside the world.

No creator, no Egregore, no “person who wrote this,” no face in the white of the last door. Unnamed unease is a seam in the wall or a repeated ripple. That is the ceiling.

## Who may be in the picture

**CS-01 only.** It plays before the first fight (Yannix, encounter 1). High Sproto may be in those four panels. Use his sheet below, and only for that batch. The negative line on those prompts is “no player other than High Sproto.”

**Every other still.** Enemies, regulars, bosses, the Voice as a faceless pressure, objects, and rooms. The camera can sit where he would stand: empty floor, an enemy looking toward the lens. Do not draw him, a stand-in, a silhouette, a hand, a shadow, an over-the-shoulder view, or a reflection. Do not draw his likeness on a page or in a mirror. Fat Head Dave is the other starter and is never in these stills. The negative line is “no player character, no hero, no protagonist figure in frame.”

A beat that was his waking or his action is redrawn as the enemy’s own eyes clearing, the enemy looking at an object, or the room with nobody in the foreground.

## Character sheets

Generate these **before** the scene batch. One chat per character. Then attach that sheet to later chats in the same batch. Match the idle sprite named here. Roster `color` is the health-bar accent, listed so it is not used to repaint the body.

Turnaround ask, for each prompt below: three views on one 1280×720 sheet (front three-quarter, side, back three-quarter) plus four small heads (calm, gripped with magenta eyes, newly awake, hurt). Plain dark backdrop `#0b0d18`. Same pixel style. No floor text, no names, no turnaround labels, no arrows, no numbers.

### High Sproto (`highsproto`) — CS-01 only

Use this sheet only when generating Mud Wake. Do not attach it to any later batch.

Sprite: `art/highsproto/reference.png`, fight poses under `art/highsproto/processed/`. Accent `#79a9e8` / dark `#243458`. Blue fur, yellow jagged crown-hair, half-lidded yellow eyes with red pupils, wide red mouth, red jacket, white cuffs, dark shoes. Relaxed stance. Smoke is a warm wisp, not a weapon icon. Fat Head Dave is not a cutscene subject.

### Yannix (`mox`)

As drawn in `public/story/yannix/01-awake.webp` and the march still. Accent `#a49eff` / `#4d468a`. Purple-blue fur, tall swept hair, yellow eyes, black nose, gold collar, dark blue vest, white button. Lean, long reach.

### Halloween 2008 (`zephyr`)

Sprite: `public/fighters/poses/zephyr/01-breathe.png`. Accent `#ffa74f` / `#bd5929`. Blue face, red suit, yellow collar and belt, small pumpkin badge on the chest (orange, green stem, no carving that reads as a face with a letter), orange eyes, red shoes. The story calls the night pumpkin-orange. The body stays this sprite: blue face, red suit, orange badge and eyes.

### Sprotel Bitcoin (`guest10`)

Sprite: `public/fighters/poses/guest10/01.png`. Accent `#d9ccaa` / `#526070`. Blue face, red Santa coat with white trim, red hat with white brim and white pom, black belt with a square gold buckle (no numeral), blue gloves, black shoes, red mouth. A sproto who woke earlier. Not a builder of the world. Not a robot in a costume.

### Captain Green (`sproto3215`)

Sprite: `public/fighters/poses/sproto3215/01.png`. Accent `#ffe168`. Green swept hair, blue domino mask, yellow eyes, red mouth, yellow suit, red cape, red gloves and boots, small plain shield on the chest with no letter. Yacht guardian. Pride, not a puppet.

### Sun God (`sproto2616`)

Sprite: `public/fighters/poses/sproto2616/01.png`. Accent `#60aaff`. Blue face, yellow spiral cheeks, small gold points on the head, red mouth, blue suit with gold circles (circles only, no numerals), red staff with a gold curl at the tip. The crown in his scene is a prop in the room, and it is cracked. It is not a real crown and it has no inscription.

### Pissing Sproto (`sproto3152`)

Sprite: `public/fighters/poses/sproto3152/01.png`. Accent `#b59aff`. Purple-blue fur, half-lidded yellow eyes, red mouth, yellow gloves and shoes. Draw him zipped and pointing. Do not draw the stream. The gag stays in the fight, not in the still.

### Schizos (`sproto1625`)

Two bodies, one life. `public/fighters/poses/sproto1625/01.png`: yellow spiked hair, red gloves, blue legs, red mouth. Companion `public/fighters/poses/sproto1625-companion/01.png`: blue hair with a yellow streak, red gloves, yellow legs, red-and-blue top. Always both. Never a single merged robot.

### Artdude (`sproto865`) and Artchick (`sproto943`)

Artdude: `public/fighters/poses/sproto865/01.png`. Blue fur, purple-red crest, yellow eyes, light blue shirt, dark blue legs, white shoes with red soles. Artchick: `public/fighters/poses/sproto943/01.png` and `public/story/artchick/01-witness.webp`. Blue fur, tall yellow starburst hair, red eyes, red jacket, blue legs, red shoes with white soles. In the stills the sketch is seen from the back. Do not draw High Sproto on the page. The paper is blank of writing.

### Nick (`nick`) and Juicy (`guest07`)

Nick reference: `art/nick/reference.png`. Blue, red crest, huge yellow eyes with red rims, yellow muzzle, red mouth, red gloves. In the causeway still he is short, in blue shorts. Juicy: `public/fighters/poses/guest07/01.png`. Taller blue body, swept blue hair, yellow eyes, orange beak-like muzzle. His spectacle shell, if shown, is empty metal he has left. His body is this sprite.

### Morelight (`vela`)

Sprite: `public/fighters/poses/vela/01-breathe.png` and `public/story/morelight/01-the-horizon.webp`. Accent `#6ba9ff` / `#244da8`. Round blue body, blue swept hair, yellow eyes, red mouth, yellow belly, red bow tie. Loud posture, small body. The mecha is a separate blue-and-gold shell (`src/storyAnimation.ts` cockpit fill `#111d34`). He talks from the hatch or stands beside a dead shell. He is not the shell.

### Golden Sproto (`rivet`)

Sprite: `public/fighters/poses/rivet/01-breathe.png`. Accent `#ffda55` / `#98702e`. Yellow fur and swept hair, green half-lidded eyes, red mouth, black suit, red tie. Compact. He is a sproto getting out, not a statue and not a machine.

### SPROTO BUDDHA (Shadow Mode) (`buddhashadow`)

Sprite: `public/fighters/poses/buddhashadow/01.png`. Accent `#ffe238` / `#242424`. Black round head with red points, yellow eyes, red mouth, red shirt, yellow belt, red shorts, yellow shoes. The shipped shirt has a small mark. **In new art the mark is a plain gold circle, with no numeral.** He is a waking mind with a dark poise. He is not a hollow echo. Hollow echoes have no face and do not stand up.

### Theo (`theo`)

Sprite: `public/fighters/poses/theo/01.png`. Accent `#527dff` / `#183a93`. Blue, yellow eyes, red mouth, two red chest spots, blue legs, dark blue shoes. He keeps counts. He does not know a maker. Do not put digits on him or behind him.

### VMU (`vaudream`)

Sprite: `public/fighters/poses/vaudream/01.png` and `public/story/vmu/01-the-guard.webp`. Accent `#60aaff`. Legless blue casing, darker blue spikes, yellow eyes (one large, two small), yellow grin, a diagonal yellow plate, a blank gray screen, round buttons with no labels. Floating. He is the last wall. He is not a creator and not a robot wearing a sproto. The screen never shows a glyph.

## Style anchor (paste into every prompt)

```
Pixel-art story still for Sproto Arena, matching the shipped cutscene stills in public/story/ and the 1280×720 stage panoramas. Aspect 16:9, 1280×720. Crisp chunky pixels, visible square pixels, nearest-neighbor edges, dithered light, no anti-aliasing, no soft painting, no 3D, no photo. Thick black contour around every character. Side-view fighting-game stage, horizon in the upper half, floor band in the lower third. Sprotos are consciousnesses: big-headed, small-bodied, blue-furred fighters with flat colors. They are not machines. When a mind is still gripped, only the eyes glow magenta. The Voice has no body and no face. Colors to hold: night ink #070911, #0b0d18, #081326; trench concrete #142b42 and mud #685143; lamp gold #ecb765 and trench accent #d6a05c; circuit cyan #64d7df; marina water #66d7e8 and #397b89; ranch sunset #efbd7a; throne gold #e5b65f; club amber #efaa65; hatchery mint #c4d75c on hive ink #171d31; verse violet #ad92f4 and gate cyan #69d5ef.
```

Add this sentence only inside CS-01 prompts, after the anchor: “High Sproto, when in frame: blue fur, yellow jagged crown-hair, half-lidded yellow eyes with red pupils, wide red mouth, red jacket, white cuffs, dark shoes.”

## Negative block

Every prompt except CS-01 ends with:

```
NEGATIVE: no text, no letters, no numbers, no captions, no subtitles, no speech bubbles, no logos, no watermark, no signature, no UI, no health bars, no menu frames. Do not depict sprotos as robots, androids, cyborgs, or metal people. No creator, no maker, no author, no god on a throne, no face in the sky, no figure watching from outside the world. No player character, no hero, no protagonist figure in frame.
```

CS-01, and only CS-01, ends with “no player other than High Sproto” instead of that last sentence.
