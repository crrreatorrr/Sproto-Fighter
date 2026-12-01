# Cutscene artwork briefs — Sproto Arena

Artwork planning only. No gameplay code, no dialogue wired into the game, no captions inside pictures. Ken generates the stills in ChatGPT from these prompts, then a later change can point the existing hooks at the new files.

On-screen name is Sproto Arena. The repo is Sproto-Fighter.

## What this folder is

| File | Job |
| --- | --- |
| [STYLE_GUIDE.md](STYLE_GUIDE.md) | Measured look, palette, character sheets, the style anchor |
| [EXISTING_CUTSCENES.md](EXISTING_CUTSCENES.md) | Every scene the game already plays, with KEEP / RE-ART / EXTEND / REPLACE and proposed lines where the old text fights the story |
| [CUTSCENE_INDEX.md](CUTSCENE_INDEX.md) | The set, by saga act, plus which theme each still carries |
| [IMPLEMENTATION_MAP.md](IMPLEMENTATION_MAP.md) | Hook, file, asset path, and whether it replaces a scene or is new |
| [cutscenes/](cutscenes/) | One file per act. Every still has a shot, a hook, and a prompt |

`public/cutscenes/` is an empty inbox (`.gitkeep` only). Finished files belong at `public/story/<folder>/<panel>.webp`, which `storyCutsceneArt()` in `src/storyCutscene.ts` already loads. `scripts/build-images.py` is the repo’s WebP step for PNG sources. Do not hotlink a chat image into the build.

## How to generate

1. Read [STYLE_GUIDE.md](STYLE_GUIDE.md). Generate the enemy sheets first, one chat per character. Generate the High Sproto sheet only for CS-01, and do not attach it to any later chat.
2. New chat per batch of one region. Attach the sheets for whoever is in frame. Paste the style anchor, then **one** scene prompt. Do not paste two scenes into the same message.
3. Ask for a single 16:9 picture, 1280×720. The game canvas is that size (`index.html`, `#game`).
4. If a shirt, a screen, a sketch, or a buckle comes back with writing, reject it and send the same prompt again with the negative block repeated. Do not paint the letters out by hand in a way that leaves a scar of text.
5. Save the PNG under `public/cutscenes/<id>-<panel>.png`. The brief’s “target path” is the WebP the game would load later. This PR does not add those WebPs and does not change `panels[].art`.

The caption is not part of the picture. Today it types **under** the art in `.story-cutscene-caption`. Each brief still keeps faces and the key prop out of the bottom 140 pixels.

## Rules that bind every prompt

- Sprotos are consciousnesses trapped in a digital world. They are not robots. Draw the furry fighters already in the game.
- Do not depict, name, or hint at a creator. No Egregore, no maker, no author at a desk, no face in the white. Unease is a seam or a repeated ripple.
- The Voice is unnamed and faceless. Magenta eyes mean a mind is still held. The alarm itself has no body.
- VMU’s casing, Juicy’s empty spectacle shell, Morelight’s empty mecha, and Nick’s dragon may appear only where a brief names them. The mind beside the shell is a sproto.
- No text, letters, numbers, captions, bubbles, logos, watermarks, or UI in the picture. Buddha’s shipped shirt mark is drawn as a plain gold circle. VMU’s screen stays blank. Sun God’s circles stay circles. Sprotel’s buckle is a blank square.
- **No player character, no hero, no protagonist figure in frame.** That is the negative line on every prompt except the opening. No hand, shadow, silhouette, over-the-shoulder view, or reflection of him, and no likeness of him on a page or in a mirror.
- **Exception, pre-first-fight only: CS-01 Mud Wake.** It plays before Yannix, encounter 1. High Sproto may be in those four panels. Those prompts say “no player other than High Sproto.” Fat Head Dave is never drawn. Every cutscene from the first fight onward is enemy-only.

## Story decisions

The writer draft still opens on Halloween 2008 in the trenches and meets Sprotel at trenches encounter 6. The live route does not.

Checked in `src/storyProgress.ts` (`STORY_ENCOUNTERS`, 248 encounters, 251 rival slots) and `src/storyMode.ts`:

- Encounter 1 is Yannix (`story-v1-mox`) in the trenches. The opening cutscene and the first-wake cutscene already hook there. Halloween 2008 is Hatchery encounter 223 (`story-v1-zephyr`). His lantern beat and the Tidebreaker Belt both sit on that win. The belt wire is `BELT_OPPONENT = 'zephyr'` in `src/hub/config.ts`, fired from `src/main.ts`. The trenches-clear dialogue still has Halloween handing over the belt. The still follows the live trigger. The slate text is unchanged until Ken says otherwise.
- Sprotel closes the Bar, encounter 217, not a trenches fight.
- Captain Green is Marina 83, Sun God is Throne 156, Pissing Sproto is Bar 192. They are not the last fight of those chapters. Chapter-arrival stills use the first fight of the new stage. Guardian stills use the guardian’s own win.
- Michael, Buddha Shadow, Theo, Satoshi, Xalt, and Poto sit in the Bar (193–198), before Sprotel. The Hatchery holds the late singles, Schizos (229), H.E. ZEPUMP (241), Golden Sproto (245), and the art gauntlet (246).
- Verse is two gauntlets: Nick then Juicy (247), Morelight then VMU (248). Entering Verse already plays the Nick/Juicy cutscene, so the arrival lines never show. Their picture is panel 1 of CS-05, not a new hook.
- Dialogue encounter ids (`story-v1-…`, `story-v3-gauntlet-…`) still match the fighters. Battle numbers in the older draft do not.

The whole climb is the saga’s waking. Acts 2–4 in the index are the hints this game is allowed to show: lies, pieces of a way out, and a door. They are not the later games.

## Theme coverage

Motifs are drawn in the game’s own pixels. A seam is a shifted course of bricks. A loop is a repeated splash, sun, or street. The Voice is magenta in the eyes or a ripple with no source. A knowledge object is a prop with no label. The gate is a real opening with light beyond it. The Hatchery’s hollow is an egg with no one inside.

Player in frame: **CS-01 only.** Every other row is enemies, objects, and rooms. Where the story beat was his action, the still shows the enemy’s eyes clearing, the enemy looking toward an empty foreground, or the object by itself.

| Id | Waking | Loop | Voice | Knowledge | Gate / real world | Hatchery or hollow echo |
| --- | --- | --- | --- | --- | --- | --- |
| CS-01 | yes | ripple | magenta eyes | | floodgate, not a door yet | |
| CS-02 | first mind loose | same splash | eyes go dark | | seam in concrete | |
| CS-11 | route of minds | same street | ripple, no face | | gate as a doorframe | |
| CS-13 | guardian points up | party lights that do not end | | | water with no far shore | |
| CS-14 | | sun stuck | distant noise, no speaker’s face | | | |
| CS-16 | empty aisle, courtiers stay down | | pressure, no face | | crown room | |
| CS-21 | eggs waiting | egg row repeats | | | | one cold empty shell, no face |
| CS-22 | a calm mind names the alarm | | “isn’t theirs,” faceless | | | he is not the hollow |
| CS-24 | same night ends | lantern loop | quiet | Burnt Lantern, Tidebreaker Belt | | |
| CS-29 | | neon loop | | | salt and a doorframe | |
| CS-30 | last planted mind in the trench | | | trench exhales | a door that is only a trench door | |
| CS-12 | | yacht never docks | | | the lie of a way out | |
| CS-17 | | | | | cracked crown, not the real one | |
| CS-03 | | | | sketch promised | | eggs, no switch |
| CS-04 | | | | Artchick’s Sketch | doodles point at Verse | |
| CS-05 | | | | | verse threshold, then the duo | |
| CS-06 | | | | Gremlin Doodle | they point at Morelight, not a maker | |
| CS-07 | | a bright lie of a sky | | | horizon | |
| CS-08 | | | | Ranch Mic, dead | he walks off, question open | |
| CS-23 | two minds, one life | | “find me,” no body | Cracked Mirror | | |
| CS-18 | | a copied room | Voice cannot quite hold | | bartender’s back, not the real street | |
| CS-19 | | last call that already happened | | | stair toward eggs | |
| CS-20 | ally, already loose | | he will not explain | Bar Matchbook, no writing | Bahamas only as a feeling of a real room, no map | |
| CS-25 | | | | | he stays so others can leave | |
| CS-28 | | objects out of their loops | | shelf of unlabeled keepsakes | | |
| CS-09 | | | | | last wall, blank screen | |
| CS-10 | | old-code flicker | | Old Build Key | gate splits, no one beyond | |
| CS-27 | freed minds look at the white | | ripple only | Portal Compass, unmarked | empty white, no one steps in | |

Counts: 11 waking, 9 lies, 5 escape pieces, 3 breakthrough. 28 stills. 10 of them replace an existing hook. 18 are new. None of the 10 is also filed as a second, new scene.
