# Implementation map

Nothing in this table is wired. Paths are where a later change would point. Dialogue ids are the beats already in `src/storyDialogueData.ts`, read by `src/storyDialogue.ts`.

The hooks do not change. What the picture contains does. **CS-01** is the only pre-first-fight still and may show High Sproto. Every other row is enemies, objects, and rooms. No player figure. Presentation (dialog, caption under the art, Next, Skip) is unchanged.

The lead enemy of each still is the column in [CUTSCENE_INDEX.md](CUTSCENE_INDEX.md). Yannix leads only the encounter-1 pair (CS-01, CS-02). He is a back-row figure in CS-27 and is not the face of any other still.

Save keys, for the person wiring this later:

- Route progress: `sproto-arena-story-v3` (`STORY_SAVE_KEY` in `src/storyProgress.ts`).
- Lines and knowledge names: `sproto-arena-story-v4` (`STORY_DIALOGUE_SAVE_KEY` in `src/storyDialogueSave.ts`). These flags do not play or suppress stills today.
- Belt event: `BELT_OPPONENT = 'mox'` (encounter 1) in `src/hub/config.ts`, sent from `src/main.ts` when that rival is beaten.

Shared functions: `scene`, `openingFor`, `openingCutscene`, `showCutscene`, `onRoundEnd`, `showResult`, `beforeBossOutro` in `src/storyMode.ts`. Panel player: `mountStoryCutscene` in `src/storyCutscene.ts`. In-fight clips: `storyAnimationPlan` / `createStoryAnimation` in `src/storyAnimation.ts`. They stay.

“New” means there is no illustrated scene on that beat. “Replace” means the brief is the new art and the new proposed lines for an entry in [EXISTING_CUTSCENES.md](EXISTING_CUTSCENES.md). Do not register a second cutscene on a replace hook.

| ID | Kind | Trigger | Hook | Asset folder | Beside this dialogue |
| --- | --- | --- | --- | --- | --- |
| CS-01 | Replace EX-01 | Encounter 1, `story-v1-mox`, before the bout | `openingFor` → `cutscenes.trenches` → `openingCutscene` | `public/story/trenches/11-*.webp` | Beat `opening` |
| CS-02 | Replace EX-02 | Win on `story-v1-mox` | `onRoundEnd` → `cutscenes.yannix` → `showResult` | `public/story/yannix/11-*.webp` | `story-v1-mox` after-lines |
| CS-11 | New | Stage becomes `circuit`, encounter 37 `story-v1-sisma` | `scene()` when `between && stage==='circuit'` | `public/story/circuit/` | `arrival:circuit`, and `clear:trenches` in the caption only |
| CS-12 | New | Stage becomes `yacht`, encounter 73 `story-v1-saburdo` | `scene()` when `between && stage==='yacht'` | `public/story/yacht-arrival/` | `arrival:yacht` |
| CS-13 | New | Win on encounter 83 `story-v1-sproto3215` | `onRoundEnd` before `showResult` | `public/story/yacht-green/` | `story-v1-sproto3215` |
| CS-14 | New | Stage becomes `ranch`, encounter 109 `story-v1-osho` | `scene()` when `between && stage==='ranch'` | `public/story/ranch/` | `arrival:ranch` |
| CS-16 | New | Stage becomes `throne`, encounter 145 `story-v1-berserk` | `scene()` when `between && stage==='throne'` | `public/story/throne/` | `arrival:throne` |
| CS-17 | New | Win on encounter 156 `story-v1-sproto2616` | `onRoundEnd` before `showResult` | `public/story/sun-god/` | `story-v1-sproto2616` |
| CS-18 | New | Stage becomes `bar`, encounter 182 `story-v1-bobdobbs` | `scene()` when `between && stage==='bar'` | `public/story/bar-arrival/` | `arrival:bar` |
| CS-19 | New | Win on encounter 192 `story-v1-sproto3152` | `onRoundEnd` before `showResult` | `public/story/pissing/` | `story-v1-sproto3152` |
| CS-20 | New | Win on encounter 217 `story-v1-guest10` | `onRoundEnd` before `showResult` | `public/story/sprotel/` | `story-v1-guest10`, then `clear:bar` |
| CS-21 | New | Stage becomes `hatchery`, encounter 218 `story-v1-guest12` | `scene()` when `between && stage==='hatchery'` | `public/story/hatchery-arrival/` | `arrival:hatchery` |
| CS-22 | New | Win on encounter 194 `story-v1-buddhashadow` | `onRoundEnd` before `showResult` | `public/story/buddha/` | `story-v1-buddhashadow` |
| CS-23 | New | Win on encounter 229 `story-v1-sproto1625` | `onRoundEnd` before `showResult` | `public/story/schizos/` | `story-v1-sproto1625` |
| CS-24 | New | Win on encounter 223 `story-v1-zephyr` | `onRoundEnd` before `showResult` | `public/story/halloween/` | `story-v1-zephyr`. The Belt event is encounter 1, not this win |
| CS-25 | New | Win on encounter 245 `story-v1-rivet` | `onRoundEnd` before `showResult` | `public/story/golden/` | `story-v1-rivet` |
| CS-29 | New | Win on encounter 241 `story-v1-zepump` | `onRoundEnd` before `showResult` | `public/story/zepump/` | `story-v1-zepump` |
| CS-30 | New | Win on encounter 12 `story-v1-sproto999` | `onRoundEnd` before `showResult` | `public/story/nine/` | `story-v1-sproto999` |
| CS-03 | Replace EX-03 | Art gauntlet, encounter 246, between `sproto865` and `sproto943` | `onRoundEnd` → `cutscenes.artchickBefore` → `launch` next wave | `public/story/artchick/11-*.webp` | Gauntlet bout 0 after, bout 1 pre |
| CS-04 | Replace EX-04 | Win on Artchick | `onRoundEnd` → `cutscenes.artchickAfter` → `showResult` | `public/story/artchick/14-*.webp` | Gauntlet bout 1 win and after |
| CS-05 | Replace EX-05 | Encounter 247, `story-v3-gauntlet-nick+guest07` | `openingFor` → `cutscenes.nickJuicyBefore` | `public/story/nick-juicy/11-*.webp` | `arrival:verse` on panel 1, then Nick’s pre-fight. The arrival slate does not mount today |
| CS-06 | Replace EX-06 | Win on that gauntlet | `onRoundEnd` → `cutscenes.nickJuicyAfter` → `showResult` | `public/story/nick-juicy/15-*.webp` | Juicy’s after-lines |
| CS-07 | Replace EX-07 | Encounter 248, opponent `vela` | `openingFor` → `cutscenes.morelightBefore` | `public/story/morelight/11-*.webp` | Finale bout 0 pre-fight |
| CS-08 | Replace EX-08 | Mecha form, `vela`, win already stored | `beforeBossOutro` from `src/main.ts` → `cutscenes.morelightAfter` → ejection / wizard / exit | `public/story/morelight-mecha/11-*.webp` | “I’m not the real Morelight.” |
| CS-09 | Replace EX-09 | Next bout is `vaudream` | `onRoundEnd` → `cutscenes.vmu` → `launch` | `public/story/vmu/11-*.webp` | Finale bout 1 pre-fight |
| CS-10 | Replace EX-10 | VMU form, win not stored yet, outro about to start | `beforeBossOutro` → `cutscenes.vmuAfter` → `vmu-shield`, `vmu-black-hole` | `public/story/vmu-after/11-*.webp` | Door opens. Maker-taunt is caption only if Ken keeps it |
| CS-27 | New | `showResult` and `finaleWon` | New still above `storyLineList` in `showResult` | `public/story/ending/` | `ending` beat, title `CAMPAIGN_WIN_TITLE` |
| CS-28 | New | Optional, not on the route | Later: Cutscene viewer, or a result with several `journal.grant` names. Flag `keepsakes` does not exist yet | `public/story/keepsakes/` | Pickup names already on the bouts. No new items |

Masters, until WebP conversion, live in `public/cutscenes/` under the filenames in each brief. The game will not see them there. `storyCutsceneArt` only reads `public/story/<folder>/<art>.webp`.

In-fight sheets under `public/story-animations/` stay. So do the versus card, the countdown, the map, and the barks. See the audit.
