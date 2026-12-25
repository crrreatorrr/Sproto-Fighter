import { COMBAT_STYLES, enableMatchDepth, nextMatchRound, type MatchModifier } from './core';
import { storyChapterRule } from './storyRules';
import { TrainingRecorder, drawTrainingGeometry, trainingReadout } from './training';
import { TutorialCoach, drawTutorial } from './tutorial';
import { fighterMoves, sharedTechniques, type MoveRow } from './moveList';
import { POSE_ATLAS_CACHE_SMALL, ensurePoseAtlases, ensurePosePreviews, getPoseAtlasLoadStatus, setAdditiveHitFlash, setPoseAtlasCache } from './poseAtlas';
import { createSelectionMenu, type MenuMode, type SelectionSetup } from './selectionMenu';
import './style.css';
import './arcadeSelection.css';
import './pixelUI.css';
import './mysticUI.css';
import './campaignMap.css';
import './versusScreen.css';
import './fullscreen.css';
import './storyCutscene.css';
import './phone.css';
import './touchControls.css';
import {createVersusScreen} from './versusScreen';
import {createFightCountdown} from './fightCountdown';
import {mountCampaignMap} from './campaignMap';
import { PadOwner } from './padOwner';
import { DoubleTapDash, FEEDBACK_KEY, HeldInputs, P2_KEYS, PAD_ACTIONS, PAD_DEFAULTS, UNBOUND, keyboardMask, menuKeyDirection, pressedMask, padMask, rebindKey, rebindPad, resolveKeyConflicts, restoreKeyDefaults } from './localInput';
import { PAD, PadInput, MenuRepeat, menuDirection, padButtonName, canBindPadButton, clampDeadzone, LEFT_STICK_DEADZONE, type MenuDirection, type PadView } from './gamepad';
import { keepTabInOverlay, scrollMoveList } from './overlayFocus';
import { FIXED_CONTROLS, loadControls, saveControls } from './controlsStorage';
import { TOUCH_DEFAULTS, createTouchControls, loadTouchSettings, saveTouchSettings, touchPrompt, type TouchSettings } from './touchControls';
import { deviceClass, lowMemory, readDeviceHints } from './deviceProfile';
import { VIEW_HEIGHT, VIEW_WIDTH, createGraphics, effectsReduced } from './graphics';
import { installPageGuards } from './pageGuards';
import { bindFullscreenButtons, escapeLeavesFullscreenOnly } from './fullscreen';
import { A, ROSTER, PLAYABLE_FIGHTERS, TICK_RATE, createState, cpuInput, step, type Action, type PlayableFighterId as FighterId, type Mode, type CombatState } from './core';
import { PHONE_SMALLEST_TEXT, UPRIGHT_SMALLEST_TEXT, largeText, render, setSmallestText } from './render';
import { ensurePowerArt } from './powerArt';
import { playRetainCallout, setRetainPlayer } from './characterVoice';
import { createRoundPresentation, advanceRoundPresentation, beginRoundOutro, type RoundPresentation } from './animationEvents';
import { STAGES, STAGE_IMAGE_CACHE_SMALL, setStage, setStageImageCache, loadStageArt, loadStagePreviews, getStageArtStatus, type StageId } from './stage';
import { STAGE_ZONES, stageZone } from './stageGroups';
import {STORY_ENCOUNTERS} from './storyProgress';
import {saveBeforeLeaving,storyProgress} from './accountProgress';
import {STORY_IMAGE_CACHE_SMALL,storyLocationForEncounter,loadStoryLocation,setActiveStoryLocation,setStoryImageCache} from './stageVariants';
import {bossFightInput,bossKeyInput,drawMovingStoryBoss,drawStoryBossAttacks,drawStoryBossPose,loadStoryBossArt,startStoryBoss,stepStoryBoss,storyBossPlayerPose,storyBossTitle,type StoryBoss,type BossForm} from './storyBoss';
import {createStoryAnimation,storyAnimationPlan} from './storyAnimation';
import { createStoryMode } from './storyMode';
import { fightBark, gameDialogueJournal, hubUnlockLine, menuLine } from './storyDialogue';
import { createFightBark } from './storyDialogueView';
import {createPartnerPicker} from './partnerPicker';
import { connectHub, hubExitUrl, NO_HUB_TEXT, type HubLink } from './hub/link';
import { createAccountPrompts, showAccountPrompt, type PromptMoment } from './hub/accountPrompts';
import { createSharedItems, type Nameplate } from './hub/sharedItems';
import { announceOnlineWin, onlineTitleNote } from './hub/onlineTitle';
import { createItemsDialog } from './itemsDialog';
import { nameplateAt } from './nameplate';
import { BELT_OPPONENT, BELT_WORLD, STORY_BOSSES } from './hub/config';
import { OnlineMatch } from './net/onlineMatch';
import type { DuelOutcome } from './net/hubDuel';
import type { RoomPlan } from './net/duelRoom';
import { roomText } from './net/roomTexts';
import { createRankedMenu } from './rankedMenu';
import { MISSED_DUEL, readTerms, termsText } from './net/ranked';
import { createOnlineMenu } from './onlineMenu';
import { createParty } from './hub/party';
import { createLeaveWarning } from './leaveWarning';
import { createPressGuard } from './pressGuard';
import { stepInGrid } from './gridFocus';
import { isFighterAvailable, fighterLockReason, readRelicCache, writeRelicCache } from './hub/roster';
import { duelLockNotice } from './hub/duelLock';
import { crashGuard, createFrameLoop } from './crash';
import { createAudio, fightBedForZone, isRecordedBed, type MusicCueInput } from './audio';
import { createFightSongChoice, fightLoops } from './fightSong';
import { SoundTracker } from './audioEvents';
import { MusicDirector, weatherFor } from './musicDirector';
import { AnnouncerTracker } from './announcer';
import { BossSoundTracker } from './bossSounds';
import { installUiSounds, type UiSoundId } from './uiSounds';
import type { AudioSnapshot } from './audioTypes';
import { audioErrors, createSoundOffNotice, guardAudio, guardMethods } from './audioGuard';
import { showCrashPanel } from './crashPanel';
import { setupFeedback, type FeedbackFighter, type FeedbackSnapshot } from './feedback';
// Uncaught errors and rejections share the frame loop's counter; the panel opens once the game pauses.
crashGuard.install(window, document);
crashGuard.onFatal(report => showCrashPanel(report));
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game'), ctx = canvas.getContext('2d')!;
/** The footer names the round rule in force: the menu's choice while choosing, the match's own once it starts. */
function updateFooter(timed:boolean){
    const text=`${PLAYABLE_FIGHTERS.length} FIGHTERS · ${STAGES.length} STAGES · ${timed?'BEST OF 3 · 60-SECOND ROUNDS':'UNLIMITED ROUND TIME'}`,footer=$('roster-count');
    if(footer.textContent!==text)footer.textContent=text;
}
updateFooter(false);
const defaults: Record<Action, string> = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', light: 'KeyJ', medium: 'KeyK', heavy: 'KeyL', launcher: 'KeyU', bolt: 'KeyI', grab: 'KeyO', special: 'KeyP', dash: UNBOUND, block: 'ShiftLeft' };
// Controller defaults for both players; see PAD_DEFAULTS for the reasoning.
const padDefaults: Partial<Record<Action, number>> = PAD_DEFAULTS;
const labels: Record<Action, string> = { left: 'Move left', right: 'Move right', up: 'Jump', down: 'Crouch', light: 'Light', medium: 'Medium', heavy: 'Finisher', launcher: 'Launcher', bolt: 'Ranged power', grab: 'Grab', special: 'Team special', block: 'Block', dash: 'Dash (or double-tap ← / →)' };
// Phones: no accidental zoom or scroll, and a canvas no larger than the device can fill smoothly.
installPageGuards();
if (deviceClass() === 'phone') {
    const upright = matchMedia('(orientation: portrait)'), fit = () => setSmallestText(upright.matches ? UPRIGHT_SMALLEST_TEXT : PHONE_SMALLEST_TEXT);
    fit();
    upright.onchange = fit;
}
// Player 1 and player 2 (local versus) each have their own keyboard and gamepad mappings,
// saved with the left-stick dead zone on this browser (src/controlsStorage.ts).
const controlsStore = (() => { try { return window.localStorage; } catch { return null; } })();
const savedControls = loadControls(controlsStore, { keys: { ...defaults }, padKeys: { ...padDefaults }, keys2: { ...P2_KEYS }, padKeys2: { ...padDefaults } });
let keys: Record<Action, string> = savedControls.keys, padKeys = savedControls.padKeys;
let keys2: Record<Action, string> = savedControls.keys2, padKeys2 = savedControls.padKeys2;
let stickDeadzone = savedControls.stickDeadzone;
const graphics = createGraphics(canvas, ctx, controlsStore, undefined, () => showGraphicsLevel());
/** Settings shows the choice, and what Automatic made of it on this device. */
function showGraphicsLevel() {
    // Safari has no canvas filters, so its fighters never flashed when hit; on Low the filter costs too much.
    setAdditiveHitFlash(!('filter' in ctx) || effectsReduced());
    $<HTMLSelectElement>('graphics-level').value = graphics.setting;
    $('graphics-note').textContent = graphics.note;
}
$<HTMLSelectElement>('graphics-level').onchange = () => graphics.choose($<HTMLSelectElement>('graphics-level').value);
showGraphicsLevel();
const depthParams = new URLSearchParams(location.search);
const depthEnabled = depthParams.has('matchDepth');
const depthModifiers: MatchModifier[] = ['none','double-meter','low-gravity','specials-only','sudden-death','reflect-projectiles'];
const depthModifier = depthModifiers.find(m => m === depthParams.get('modifier')) ?? 'none';
const depthRoundStarts: number[] = [];
// Training (hitbox overlay, input and advantage readouts, route recording) is a menu entry; `?training` still turns it on for every practice round.
const trainingFlag = depthParams.has('training'), trainingRecorder = new TrainingRecorder();
const tutorialCoach = new TutorialCoach();
/** What drives the practice dummy this round: the recorder in Training, the coach in the Tutorial, otherwise null. */
let training: TrainingRecorder | TutorialCoach | null = trainingFlag ? trainingRecorder : null;
let matchDepthOptions: { rounds: boolean; modifier: MatchModifier } | null = null;
let state = createState('highsproto'), chosen: FighterId = 'highsproto', mode: Mode = 'cpu', opponent: FighterId | undefined = 'vela', running = false, started = false, remapping: {
    action: Action;
    device: 'key' | 'pad';
    player: 1 | 2;
} | null = null;
/** Which player's mappings the Controls panel is showing. */
let controlsPlayer: 1 | 2 = 1;
let matchCpuSkill=4,matchDifficultyAssist=false;
/** True while the story encounter being played has never been cleared on this save. */
let matchFirstClear=false;
let matchGodMode=false, matchEarnedGodMode=false, testingGodMode=false, matchTesting=false;
let presentation = createRoundPresentation();
let padNeedsRelease=true;
/** Every connected controller, read once per frame: sticky P1/P2 assignment and latch-on-connect. */
const padInput = new PadInput(), menuRepeat = new MenuRepeat();
padInput.deadzone = stickDeadzone;
/** Player 2's controller as of the last poll (local versus). */
let padP2: PadView | null = null;
let hasPadP1 = false;
/** The main pointer is a finger (a phone or tablet): prompts start with the touch controls instead of keys. */
const touchFirst = deviceClass() !== 'desktop';
/** On-screen fight controls: when they show, how large and how solid (Controller settings). */
let touchSettings: TouchSettings = loadTouchSettings(controlsStore);
type InputDevice = 'key' | 'pad' | 'touch';
/** What the player plays with when no key or controller is in use. */
const restingDevice = (): InputDevice => touchFirst && touchSettings.mode !== 'off' ? 'touch' : 'key';
/** The device the player last used; decides which prompts the fight screen shows, and whether the touch controls do. */
let lastDevice: InputDevice = restingDevice();
/** Whose the controllers are in local versus. */
const padOwner = new PadOwner();
/** The screen can be touched, so player 1 may be a finger: a local versus fight then says whose the controllers are. */
const touchScreen = touchFirst || navigator.maxTouchPoints > 0;
let resumeAfterSettings = false, accumulator = 0, lastTime = 0, previousPad: number[] = [], previousPad2: number[] = [], previousStart = false;
let visualFrame = 0;
/** Presentation only: the final hit plays at reduced speed. Fixed steps and replay inputs are unchanged. */
const KO_SLOW_FRAMES = 20, KO_SLOW_RATE = .4;
let koSlow = 0, koSeen = false;
const held = new HeldInputs();
const blockedKeys = new Set<string>();
let queued = 0, queued2 = 0; // presses since the last frame, per playerqueued2=0;
/** Double-tap dash detection per player (src/localInput.ts), fed every simulation frame. */
const doubleTapP1 = new DoubleTapDash(), doubleTapP2 = new DoubleTapDash();
const storyAnimation=createStoryAnimation();
let storyBoss:StoryBoss|null=null;
let storyBossArt:Awaited<ReturnType<typeof loadStoryBossArt>>|null=null;
const bossStarts:{frame:number;form:BossForm}[]=[];
const godModeChanges:{frame:number;enabled:boolean}[]=[];
const sceneSkip=document.createElement('button');
sceneSkip.className='quiet';sceneSkip.textContent='Skip animation';sceneSkip.hidden=true;sceneSkip.id='story-animation-skip';
sceneSkip.onclick=()=>{if(running&&!dialog.open&&!story.isOpen)storyAnimation.skip();};
canvas.parentElement!.append(sceneSkip);
const countdown=createFightCountdown(canvas.parentElement!);
const fightCaption=createFightBark(canvas.parentElement!);
let barkShown='';
// Fingers become the same action bits as keys (stepTo). Whatever drops held keys lets go of the touch controls too.
const touch=createTouchControls($('fight-view'),{onPause:()=>pause(),onTouch:()=>padOwner.finger(),settings:touchSettings});
held.onClear=()=>touch.release();
const dialogueJournal=gameDialogueJournal();
function storyQuote(rivalId: string): string | undefined {
    const fromStory = story.versusLine(rivalId);
    if (fromStory) return fromStory;
    const hub = hubUnlockLine(chosen);
    return hub && dialogueJournal.mark(`hub:${chosen}`) ? `${hub.speaker}: ${hub.text}` : undefined;
}
const versus=createVersusScreen($('fight-view'),()=>{
    // Dismissing a preview must never become an attack, jump or pause in combat.
    for(const code of held)blockedKeys.add(code);
    held.clear();queued=0;queued2=0;padNeedsRelease=true;
    if(!storyAnimation.start('intro'))countdown.show();
    if(running&&!dialog.open&&!story.isOpen)canvas.focus();
},()=>swapPads());
const frames: [
    number,
    number
][] = [];
const storage = (() => { try { return window.localStorage; } catch { return null; } })();
let hubRelics: string[] = readRelicCache(storage);
// ---- Sound (src/audio.ts engine, src/musicDirector.ts director, docs/audio/SOUND_ARCHITECTURE.md). ----
// Audio is never authoritative: the engine object is wrapped so no call into it can throw into a frame, an input
// handler or a network callback (src/audioGuard.ts), and nothing in gameplay awaits it.
const audio = guardMethods(createAudio(storage), 'audio'), sounds = new SoundTracker();
/** The music director (src/musicDirector.ts) picks track, bed, layers, ambience and stingers from one snapshot a frame. */
const director = new MusicDirector(), announcer = new AnnouncerTracker(), bossSounds = new BossSoundTracker();
// Michael's "retain" callout plays on the voice bus (it ducks the music and follows the sliders and mute). It always
// counts as handled, so characterVoice's plain <audio> fallback never plays around the mixer (muted, or not unlocked).
setRetainPlayer(() => { audio.playId('vo_retain'); return true; });
/** Pause-menu fight song. Session only: it is not saved, and it never enters the sim or a replay. */
const fightSongs = createFightSongChoice();
let lastMenuSound = 0;
/** Online only the K.O. both inputs confirmed counts (onEvent); a predicted one a rollback removes is never heard. */
let confirmedKoInfo: AudioSnapshot['ko'] = null;
// Browsers start Web Audio only inside a user gesture. iOS needs touchend; some browsers count only click. These stay
// registered for the whole session (a later gesture resumes an interrupted context). A controller button is handled in pollPad.
for (const type of ['pointerdown', 'keydown', 'touchend', 'click'] as const) window.addEventListener(type, () => { audio.unlock(); }, { capture: true, passive: true });
/** The generic menu cues. Separate events this close together (the browser's own focus, then the click that caused it) are one press. */
const UI_CHAIN_MS = 16;
/** A menu cue has played in the code now running (`cuedNow`), or since the click now being handled began (`cuedClick`). */
let cuedNow = false, cuedClick = false;
/**
 * Every menu cue is noted here. What the same action goes on to do (draw the overlay, then focus Resume) belongs to
 * that cue however long it takes, so the generic sounds stay quiet until the code that played it has returned: the
 * browser runs the microtask then, also after a throw. The player's next key, click or button press sounds again.
 */
function noteMenuCue() {
    lastMenuSound = performance.now(); cuedNow = cuedClick = true;
    queueMicrotask(() => { cuedNow = false; });
}
const MENU_SOUND_IDS = { menuMove: 'ui_select', menuConfirm: 'ui_confirm', menuBack: 'ui_back' } as const;
function menuSound(name: 'menuMove' | 'menuConfirm' | 'menuBack') {
    if (feedbackHold) return;
    // Each catalog id carries its legacy name, so a missing file still clicks and audioStatus().lastSound keeps the name.
    noteMenuCue(); audio.playId(MENU_SOUND_IDS[name], { volume: .8, legacy: name });
}
/** A specific UI cue from main itself (pause, online, results). It stands in for the generic click of the same turn. */
function uiCue(id: UiSoundId) {
    if (feedbackHold) return;
    noteMenuCue(); audio.playId(id);
}
// Menu files ask for their own cues through uiSound() (src/uiSounds.ts). Noting the cue here keeps the
// generic focus / click below quiet for that press; chainedUi() is not checked, so paired cues both play.
installUiSounds(audio, () => { if (feedbackHold) return false; noteMenuCue(); return true; });
const chainedUi = () => cuedNow || performance.now() - lastMenuSound < UI_CHAIN_MS;
let pointerArmed = false, focusedByPointer: EventTarget | null = null;
document.addEventListener('pointerdown', () => { pointerArmed = true; focusedByPointer = null; }, true);
document.addEventListener('focusin', e => {
    if (!(e.target instanceof HTMLElement) || !e.target.matches('button,select,input') || chainedUi()) return;
    if (pointerArmed) focusedByPointer = e.target;
    menuSound('menuMove');
});
// The button's own handler has returned by the time the listener below hears the click. A click made by code that has already cued is part of that cue.
document.addEventListener('click', () => { if (!cuedNow) cuedClick = false; }, true);
document.addEventListener('click', e => {
    const button = e.target instanceof Element ? e.target.closest('button') : null;
    const fromPress = pointerArmed && button !== null && button === focusedByPointer;
    pointerArmed = false;
    if (!button || fromPress || cuedClick || chainedUi()) return;
    menuSound('menuConfirm');
});
document.addEventListener('change', e => {
    const target = e.target;
    const ui = target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && (target.type === 'checkbox' || target.type === 'radio'));
    if (!ui || chainedUi()) return;
    menuSound('menuMove');
});
document.addEventListener('sproto-menu-ui', () => { if (!chainedUi()) menuSound('menuBack'); });
/** The story encounter a match belongs to, read once per match state: a gauntlet's bouts share one boss id. */
let audioEncounter: { state: CombatState; id: string | null } | null = null;
/** A story boss chain (fighter bout, then its forms) or a story guardian, with an id that is stable across bouts and retries. */
function audioBoss(): AudioSnapshot['boss'] {
    if (!started || selection.isOpen || online) return null;
    const rival = state.fighters[1].id;
    const chain = !!storyAnimation.bossForm || !!storyBoss;
    if (!chain && !(story.isActive && STORY_BOSSES.includes(rival))) return null;
    if (audioEncounter?.state !== state) audioEncounter = { state, id: story.isActive ? story.snapshot().encounter?.id ?? null : null };
    // The id string is rebuilt only when the kind, the encounter or the rival changes (the director and announcer keep the string, not the object).
    const kind = chain ? 'chain' : 'guardian', encounter = audioEncounter.id ?? rival;
    if (snapshotBoss.kind !== kind || snapshotBossOf !== encounter) { snapshotBossOf = encounter; snapshotBoss.kind = kind; snapshotBoss.id = `${kind}:${encounter}`; }
    snapshotBoss.form = chain ? storyBoss?.form ?? null : null;
    snapshotBoss.formStartedAt = chain ? storyBoss?.startFrame ?? null : null;
    snapshotBoss.transforming = chain && (storyAnimation.blackingOut || storyAnimation.active === 'boss' || storyAnimation.active === 'mecha');
    return snapshotBoss;
}
// The snapshot is rebuilt in place every frame. The director (src/musicDirector.ts) and the announcer keep no
// reference to it, its cue, match, arrays or boss: they copy the values they need. The announcer does keep the `ko`
// object, so a K.O. is a new object whenever its values change and is never mutated (localKo).
const snapshotCue: MusicCueInput = { feedbackHold: false, selectionOpen: false, storyOpen: false, fightOver: false, bed: 'synth', carryFight: false };
const snapshotMatch: NonNullable<AudioSnapshot['match']> = { rounds: false, round: 0, wins: [0, 0], draws: 0, complete: false, remaining: null };
const snapshotBoss: NonNullable<AudioSnapshot['boss']> = { id: '', kind: 'guardian', form: null, formStartedAt: null, transforming: false };
const snapshot: AudioSnapshot = {
    now: 0, cue: snapshotCue, started: false, paused: false, versusOpen: false, countdown: null, phase: null, mode: 'cpu', listener: 0,
    zone: null, weather: null, match: null, hp: [0, 0], maxHp: [1000, 1000], ko: null, boss: null,
};
let localKo: AudioSnapshot['ko'] = null, snapshotBossOf: string | null = null;
/** Everything the music director and the announcer hear this frame (docs/audio/SOUND_ARCHITECTURE.md §3.1). */
function audioSnapshot(): AudioSnapshot {
    const inMatch = started && !selection.isOpen, depth = state.matchDepth, [p1, p2] = state.fighters;
    const stageBed = fightBedForZone(stageZone(currentStage));
    const zone = inMatch && isRecordedBed(stageBed) ? stageBed : null;
    const tutorial = training === tutorialCoach && mode === 'dummy';
    const s = snapshot;
    s.now = performance.now() / 1000;
    s.started = started; s.paused = started && !running && !resultShowing(); s.versusOpen = versus.isOpen;
    s.countdown = inMatch ? countdown.word : null;
    s.phase = started ? presentation.phase : null;
    s.mode = online ? 'online' : story.isActive ? 'story' : tutorial ? 'tutorial' : mode;
    s.listener = online ? (online.start?.seat === 1 ? 1 : 0) : mode === 'versus' ? null : 0;
    // The story location's title (the subtitle in story), otherwise the stage name, picks the weather overlay.
    s.zone = zone;
    s.weather = zone ? weatherFor((story.isActive ? $('stage-subtitle').textContent : $('stage-title').textContent) ?? '', zone) : null;
    if (depth) {
        const m = snapshotMatch;
        m.rounds = depth.rounds; m.round = depth.round; m.wins[0] = depth.wins[0]; m.wins[1] = depth.wins[1];
        m.draws = (depth.roundRecorded ? depth.round : depth.round - 1) - depth.wins[0] - depth.wins[1];
        m.complete = depth.complete; m.remaining = depth.remaining / TICK_RATE;
        s.match = m;
        s.maxHp[0] = depth.startHp[0]; s.maxHp[1] = depth.startHp[1];
    } else {
        s.match = null;
        s.maxHp[0] = 1000; s.maxHp[1] = 1000;
    }
    s.hp[0] = p1.hp; s.hp[1] = p2.hp;
    if (online) s.ko = confirmedKoInfo;
    else if (state.winner === null) s.ko = null;
    else {
        const winner = state.winner as 0 | 1 | 2, byTime = state.notice === 'TIME';
        if (localKo?.winner !== winner || localKo.byTime !== byTime) localKo = { winner, byTime, confirmed: true };
        s.ko = localKo;
    }
    s.boss = audioBoss();
    return s;
}
const COLLECT_KO = { ko: true }, COLLECT_NO_KO = { ko: false };
/** Whether the combat trackers have heard a match since they were last reset (they reset once on leaving, not every menu frame). */
let audioTrackersLive = false;
/** Once per rendered frame: pick the music and voice whatever the fight just did. Never throws (guardAudio). */
function updateAudio() { guardAudio(directAudio, 'updateAudio'); }
function directAudio() {
    // The feedback window freezes a local match: the music stops with it and returns when it closes.
    // A finished fight fades out; the story map and the menus keep their own tracks.
    // Between story fights in the same stage and zone (retry, next bout, next rival) the song keeps going.
    // A pause-menu pick rides that same area. A different stage or zone drops it, and the loop is not restarted while it holds.
    const carry = story.musicCarry, cue = snapshotCue;
    cue.feedbackHold = feedbackHold; cue.selectionOpen = selection.isOpen; cue.storyOpen = story.isOpen;
    cue.fightOver = started && presentation.phase === 'result' && !storyAnimation.active;
    cue.bed = online ? fightBedForZone(stageZone(currentStage)) : fightSongs.bedFor(currentStage);
    cue.carryFight = !online && started && !!carry && fightSongs.sameArea(currentStage, carry);
    const snapshot = audioSnapshot();
    // The directive's track and bed are fightMusicCue's own, so story carry and the pause-menu song hold as before.
    audio.direct(director.update(snapshot));
    if (!started || selection.isOpen) {
        if (audioTrackersLive) { sounds.reset(); announcer.reset(); bossSounds.reset(); audioTrackersLive = false; }
        return;
    }
    audioTrackersLive = true;
    // Meter sounds play at full level for the listening seat (both in local versus). Online the K.O. impact
    // comes from the confirmed event instead (onEvent), never from a predicted frame.
    audio.playEvents(sounds.collectEvents(state, snapshot.listener, online ? COLLECT_NO_KO : COLLECT_KO));
    // Story boss forms: telegraphs, volleys, hits and the player's shots (ground jumps and landings come from collectEvents).
    audio.playEvents(bossSounds.collect(state, storyBoss));
    // Countdown calls, K.O., time, results and the boss warning. "FIGHT!" replaces the old round-start chirp.
    audio.playEvents(announcer.collect(snapshot));
}
// Settings: master / effects / music sliders and Mute, all saved by the engine. A slider moved while muted leaves
// mute on (setVolume changes only the keys it is given).
guardAudio(() => {
    const saved = audio.volume();
    for (const key of ['master', 'sfx', 'music'] as const) {
        const slider = document.getElementById(`volume-${key}`) as HTMLInputElement | null;
        if (!slider) continue;
        slider.value = String(Math.round(saved[key] * 100));
        let lastSliderSound = 0;
        slider.oninput = () => {
            audio.setVolume({ [key]: Number(slider.value) / 100 });
            // The music slider is the music. Other sliders click, but not on every pointer sample.
            if (key === 'music') return;
            const now = performance.now();
            if (now - lastSliderSound < 120) return;
            lastSliderSound = now;
            menuSound('menuMove');
        };
    }
    const mute = document.getElementById('volume-muted') as HTMLInputElement | null;
    if (mute) {
        mute.checked = !!saved.muted;
        // The document's change listener then clicks: silent when muting, the confirmation when unmuting.
        mute.onchange = () => { audio.setVolume({ muted: mute.checked }); };
    }
}, 'settings');
let hub: HubLink | null = null;
/** The current online duel, from queue to result; null in every local mode. */
let online: OnlineMatch | null = null;
/** Keeps an online match ticking while the tab is hidden (browsers pause requestAnimationFrame). */
let hiddenClock: Worker | null = null;
const canPlayFighter=(id:FighterId)=>isFighterAvailable(id,storyProgress.isUnlocked(id),hubRelics);
const lockedFighter=(id:FighterId)=>fighterLockReason(id,storyProgress.isUnlocked(id),hubRelics);
/** Browsing the roster loads only each pick's standing pose. The full bodies start
 * loading once a pick has settled for a moment, so they are usually ready by Start;
 * picks the player has already moved past are never loaded. */
const PICK_SETTLE_MS=300;
/** The player asked the browser to save data: nothing is fetched on a guess, only when Start Fight is pressed. */
const savesData=readDeviceHints().saveData;
/** Touch devices and players saving data do not download the default rival before anyone chose it. */
const loadsLate=savesData||deviceClass()!=='desktop';
// An iPhone reloads a page that holds too much decoded art: keep the match and little else.
if(lowMemory()){setPoseAtlasCache(POSE_ATLAS_CACHE_SMALL);setStageImageCache(STAGE_IMAGE_CACHE_SMALL);setStoryImageCache(STORY_IMAGE_CACHE_SMALL,true);}
let pickPrefetch:ReturnType<typeof setTimeout>|undefined,pickGeneration=0;
async function prepareSelectionArt(ids:FighterId[]):Promise<void>{
    const generation=++pickGeneration;
    clearTimeout(pickPrefetch);
    await ensurePosePreviews(ids);
    // An earlier pick's preview can finish after a later pick started: only the latest arms the prefetch.
    if(generation!==pickGeneration||savesData)return;
    pickPrefetch=setTimeout(()=>{audio.prepareFighters(ids);void ensurePoseAtlases(ids).catch(error=>console.warn('Fighter art prefetch failed; Start will retry.',error));},PICK_SETTLE_MS);
}
const partnerPicker=createPartnerPicker(canPlayFighter);
const selection = createSelectionMenu({
    start:setup=>{void chooseFightPartner(setup);},
    prepare:prepareSelectionArt,canPlay:canPlayFighter,locked:lockedFighter,
});
/** Above 0 while a chosen fight loads behind the fighter select, which stays open until it starts. */
let fightsLoading=0;
async function chooseFightPartner(setup:SelectionSetup){
    noteMissingControls(setup.mode);
    if(setup.mode==='online-friend'){onlineMenu.openFriends();return;}
    if(setup.mode==='online-ranked'){ranked.open();return;}
    if(setup.mode==='online'||setup.mode==='online-wager'){await launchSelection(setup);return;}
    // Start Fight settled who fights and where: load it while the player chooses a partner.
    const pair=[setup.fighter,setup.opponent];audio.prepareFighters(pair);
    void Promise.all([ensurePoseAtlases(pair),loadStageArt([setup.stage])]).catch(()=>undefined);
    const partner=await partnerPicker.choose(setup.fighter,setup.partner);
    if(!partner)return;
    // A story fight still loading gives way to this one.
    story.leaveStory();
    fightsLoading++;
    try{await launchSelection({...setup,partner});}finally{fightsLoading--;}
}
let toastTimer=0;
let keyboardSeen=false;
/** What a touch-only device is missing for this fight, said once it is chosen: the touch controls play player 1 only. */
function noteMissingControls(fightMode:MenuMode){
 if(keyboardSeen||!matchMedia('(any-pointer: coarse)').matches||matchMedia('(any-pointer: fine)').matches)return;
 const pads=Array.from(navigator.getGamepads?.()||[]).filter(Boolean).length;
 if(touchSettings.mode==='off'&&!pads)hubToast('Touch controls are off',' Turn them on in Controller settings, or connect a keyboard or controller.');
 else if(fightMode==='versus'&&!pads)hubToast('Player 2 needs a controller',' The touch controls play player 1. Connect a controller or a keyboard for player 2.');
}
let controllerAudioHinted=false;
/**
 * Browsers start Web Audio only after a key press, click or tap: a controller button is not one, so a player who
 * uses only a controller would hear nothing and not know why. Say so once, if sound is still off shortly after.
 */
function hintControllerAudio(){
 if(controllerAudioHinted)return;controllerAudioHinted=true;
 window.setTimeout(()=>guardAudio(()=>{if(audio.status().context!=='running')hubToast('Sound is off',touchFirst?' The browser starts sound only after a tap. Tap the screen once to turn it on.':' Browsers start sound only after a key press or a click. Press any key or click once to turn it on.');},'controllerHint'),800);
}
/** Whether any controller button or direction was held last frame: the unlock is tried on each new press, not every frame. */
let padAudioHeld=false;
/** A controller press, on its first frame: try to start sound (a browser may refuse; then say how once). */
function padAudioEdge(active:boolean){
 const pressed=active&&!padAudioHeld;padAudioHeld=active;
 if(pressed&&!audio.unlock())hintControllerAudio();
}
/** iOS can leave sound stopped when the page returns from the background: say so once for that return. */
const soundOffNotice=createSoundOffNotice({
 context:()=>audio.status().context,isHidden:()=>document.hidden,
 show:()=>hubToast('Sound is off',' The browser paused sound while the game was in the background. Tap, click or press any key to turn it back on.'),
});
function hubToast(title:string,sub:string){
 const toast=$('hub-toast');toast.replaceChildren();
 const heading=document.createElement('b');heading.textContent=title;
 toast.append(heading,document.createTextNode(sub));toast.hidden=false;
 clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>{toast.hidden=true;},6000);
}
/**
 * True from the hub's START until its outcome: the hub has started the match (and holds both wager stakes), so
 * leaving forfeits it. That includes loading and the versus card, before the first frame is played.
 */
function onlineUnsettled(){return online?.phase==='starting'||online?.phase==='playing';}
/** Leaving a live online match forfeits it: the browser asks first, as the fighter select always has. */
function confirmLeaveOnline(){
 if(!onlineUnsettled())return true;
 const sure=window.confirm('Leave this online match? Leaving forfeits it.');
 if(sure)leaveWarning.stop();
 return sure;
}
/** Every menu's hub option: the hub session's own exit, or the hub page when the game was opened on its own. */
function goToHub(){
 if(!confirmLeaveOnline())return;
 saveBeforeLeaving();
 if(hub)hub.exitHub();else window.location.assign(hubExitUrl());
}
for(const id of ['return-hub','overlay-hub','settings-hub','journey-hub','partner-hub'])$(id).onclick=goToHub;
/** Every menu's Sign in, there while no account is signed in: to the hub's sign-in and back to this address. */
function signInToHub(){
 if(!hub||!confirmLeaveOnline())return;
 saveBeforeLeaving();
 hub.signIn();
}
const SIGN_IN_BUTTONS=['sign-in','overlay-sign-in','settings-sign-in','journey-sign-in','partner-sign-in'];
for(const id of SIGN_IN_BUTTONS)$(id).onclick=signInToHub;
/** The header says whose account is playing; the menus offer Sign in when none is, or when its hub session is over. */
function showAccount(link:HubLink){
 for(const id of SIGN_IN_BUTTONS){$(id).hidden=link.signedIn;$(id).textContent=link.signInText;}
 $('hub-label').classList.toggle('linked',link.connected&&!link.endedText);
 $('hub-label').textContent=link.endedText?'● HUB SESSION ENDED':link.connected?(link.account?.guest?'● HUB GUEST / BAR ARCADE':link.account?.name?`● SIGNED IN / ${link.account.name}`:'● HUB LINKED / BAR ARCADE'):link.error?'● HUB OFFLINE / 1V1':'● OFFLINE / 1V1';
}
const accountDialog=$<HTMLDialogElement>('account-dialog');
const accountPrompts=createAccountPrompts({signIn:signInToHub,notify:(title,sub)=>hubToast(title,' '+sub)});
/** The hub asks and says things between fights only: on the fighter select while no fight loads behind it, or on a finished round's result. */
function accountPromptMoment():PromptMoment{
 // Whether the player came with a party is decided first.
 if(party.arriving||partnerPicker.isOpen||feedback.isOpen()||fightsLoading||story.isLaunching)return null;
 // Story mode goes from fight to fight in its own dialog: its results and its map are the menus there, unless a paused round waits behind it.
 if(document.querySelector('dialog[open]:not(#journey-dialog)')||story.isOpen&&!story.isResting)return null;
 if(story.isOpen)return started&&!resultShowing()?null:'result';
 if(selection.isOpen)return 'select';
 return !running&&resultShowing()&&!onlineUnsettled()&&!$('overlay').hidden?'result':null;
}
/** What this account wears at its name, drawn for its own player only. Looks: the simulation never sees it. */
let localNameplate:Nameplate|null=null;
const sharedItems=createSharedItems(()=>{localNameplate=sharedItems.nameplate();$('items').hidden=!sharedItems.available;itemsDialog.draw();});
const itemsDialog=createItemsDialog($<HTMLDialogElement>('items-dialog'),sharedItems,()=>menuSound('menuBack'));
$('items').onclick=()=>itemsDialog.open();
/** The hub's dialog on top of the menus: its question or notice, or the items. */
function openHubDialog(){return document.querySelector<HTMLDialogElement>('#account-dialog[open],#items-dialog[open],#record-dialog[open],#friend-dialog[open],#ranked-dialog[open]');}
function offerAccountPrompt(){
 const prompt=accountPrompts.take(accountPromptMoment());
 if(prompt)showAccountPrompt(accountDialog,prompt,()=>menuSound('menuBack'));
}
const hubLink=connectHub();
void hubLink.then(link=>{
 hub=link;
 // Story progress belongs to the hub account playing this visit, and to this browser otherwise.
 // Once the account's own progress is in, ask whether this browser's belongs to it too.
 if(link.connected&&link.playerId)void storyProgress.attach(link.sdk,link.playerId).then(()=>accountPrompts.importFrom(()=>storyProgress.importOffer()));else storyProgress.release();
 if(link.connected){
  hubRelics=link.relics;writeRelicCache(storage,hubRelics);selection.refreshLocks();
 }else if(link.error)console.warn('Hub connection unavailable:',link.error);
 showAccount(link);
 sharedItems.attach(link);
 link.onSessionEnd(text=>{
  // The hub still takes saves after most endings: whether the last one arrived decides what the notice may claim.
  accountPrompts.sessionEnded(text,link.savesStopped?undefined:storyProgress.flush().then(()=>storyProgress.snapshot().cloud==='synced'));
  showAccount(link);story.refreshStatus();
 });
});
// ---- In-game feedback: N twice, or the pause menu's button (src/feedback.ts) ----
/** True while the feedback window has frozen a local match. No pause overlay is shown for it. */
let feedbackHold = false;
/**
 * Freeze for the feedback window. A running local match stops through the loop's own `running`
 * flag, without the pause overlay; a match that is already paused, finished or behind a menu is
 * left exactly as it is. Online matches cannot pause: `false` tells the window so.
 */
function pauseForFeedback(): false | { resume: boolean } {
    // Keys held as the window opens never reach keyup here (the window takes the keyboard).
    held.clear(); blockedKeys.clear(); queued = 0; queued2 = 0;
    if (online) return false;
    const resume = running;
    feedbackHold = true;
    if (running) { running = false; versus.suspend(true); countdown.suspend(true); }
    return { resume };
}
function resumeFromFeedback(token: unknown) {
    feedbackHold = false;
    held.clear(); blockedKeys.clear(); queued = 0; queued2 = 0; padNeedsRelease = true;
    previousPad = []; previousPad2 = []; previousStart = true;
    if (!(token as { resume?: boolean } | null)?.resume) return;
    // Only a match this window stopped is restarted, and only if nothing else took over meanwhile.
    if (running || !started || online || selection.isOpen || !$('overlay').hidden || crashGuard.paused) return;
    running = true; accumulator = 0;
    versus.suspend(false); countdown.suspend(false);
    if (document.activeElement === document.body || document.activeElement === null) canvas.focus();
    // The tab lost focus while the window was up: hand over to the normal pause instead of fighting unseen.
    if (document.hidden || !document.hasFocus()) pause();
}
function feedbackFighter(index: number): FeedbackFighter {
    const f = state.fighters[index];
    return { character: f.id, partner: f.partner, x: f.x, y: f.y, health: Math.round(f.hp), meter: f.pips, combo: f.combo, bestCombo: f.best, move: f.move?.id ?? null };
}
function feedbackSnapshot(): FeedbackSnapshot {
    const seat = online?.start?.seat ?? 0, journey = story.snapshot(), net = online?.phase === 'playing' ? online.status() : null;
    const paused = !running && started && !online && !(presentation.phase === 'result' && !storyAnimation.active);
    return {
        screen: selection.isOpen ? 'menu' : 'fight', mode,
        story: story.isActive && journey.encounter ? { stage: journey.encounter.stage, encounter: journey.encounter.index + 1, bout: journey.wave + 1 } : null,
        online: online ? { seat, wager: !!online.start?.wager, friends: online.friends, ranked: online.ranked, phase: online.phase, ...(net ? { link: net.link, pingMs: net.pingMs === null ? null : Math.round(net.pingMs), rollback: net.rollback } : {}) } : null,
        stage: selection.isOpen ? selection.getSetup().stage : currentStage,
        stageName: $('stage-title').textContent ?? '',
        frame: state.frame,
        player: feedbackFighter(seat), opponent: feedbackFighter(1 - seat),
        round: state.matchDepth?.round ?? null, wins: state.matchDepth ? [...state.matchDepth.wins] : null,
        winner: state.winner, phase: storyAnimation.active ? `scene:${storyAnimation.active}` : presentation.phase,
        // Taken before the window freezes anything, so this is the state the player was looking at.
        running, paused,
        cpuSkill: mode === 'cpu' && !online ? matchCpuSkill : null, assisted: matchDifficultyAssist,
        godMode: !!state.godMode, boss: storyBoss?.form ?? null, modifier: state.matchDepth?.modifier ?? null,
    };
}
const feedback = setupFeedback({
    sdk: hubLink.then(link => (link.connected ? link.sdk : null)),
    canvas,
    pause: pauseForFeedback,
    resume: resumeFromFeedback,
    snapshot: feedbackSnapshot,
    // The Controls remapper is waiting for a key: let it see N and refuse it.
    enabled: () => !(dialog.open && remapping?.device === 'key'),
});
$('overlay-feedback').onclick = () => feedback.open();
/**
 * Breadcrumbs for feedback notes, read off the page's own state once per rendered frame, so the
 * match flow and the simulation carry no feedback calls. The SDK keeps the last 24.
 */
const crumbs = { menu: true, match: '', frame: 0, round: 0, winner: null as number | null, phase: '', boss: '', paused: false };
function trackFeedbackEvents() {
    const inMatch = started && !selection.isOpen;
    if (selection.isOpen !== crumbs.menu) { crumbs.menu = selection.isOpen; if (crumbs.menu) { crumbs.match = ''; feedback.breadcrumb('fighter_select', { fighter: selection.getSetup().fighter }); } }
    if (!inMatch) return;
    const seat = online?.start?.seat ?? 0, kind = online ? (online.start?.wager ? 'online-wager' : online.friends ? 'online-friend' : online.ranked ? 'online-ranked' : 'online') : story.isActive ? 'story' : mode === 'cpu' ? 'arcade' : mode;
    const match = [kind, currentStage, state.fighters[0].id, state.fighters[1].id, seat].join('|'), round = state.matchDepth?.round ?? 1;
    if (match !== crumbs.match) {
        Object.assign(crumbs, { match, frame: state.frame, round, winner: null, phase: '', boss: '', paused: false });
        feedback.breadcrumb('match_start', { mode: kind, stage: currentStage, fighter: state.fighters[seat].id, opponent: state.fighters[1 - seat].id, ...(online ? { seat } : kind === 'arcade' || kind === 'story' ? { cpuSkill: matchCpuSkill } : {}) });
    } else if (state.frame < crumbs.frame || round !== crumbs.round) {
        // A restart or rematch begins a new state at frame 0; a match-depth round keeps counting.
        Object.assign(crumbs, { round, winner: null, phase: '', boss: '' });
        feedback.breadcrumb('round_start', { round, ...(state.matchDepth ? { wins: state.matchDepth.wins.join('-') } : {}) });
    }
    crumbs.frame = state.frame;
    const boss = storyBoss?.form ?? '';
    if (boss !== crumbs.boss) { crumbs.boss = boss; if (boss) feedback.breadcrumb('boss_start', { form: boss, frame: state.frame }); }
    if (state.winner !== crumbs.winner) { crumbs.winner = state.winner; if (state.winner !== null) feedback.breadcrumb('ko', { winner: state.winner, frame: state.frame, health: state.fighters.map(f => Math.round(f.hp)).join('-') }); }
    if (presentation.phase !== crumbs.phase) { crumbs.phase = presentation.phase; if (presentation.phase === 'result') feedback.breadcrumb('round_end', { winner: state.winner, frame: state.frame }); }
    const paused = !running && !feedbackHold && !online && presentation.phase !== 'result';
    if (paused !== crumbs.paused) { crumbs.paused = paused; feedback.breadcrumb(paused ? 'pause' : 'resume', { frame: state.frame }); }
}
/** True once this bout's result has gone to the hub. restart() clears it for the next bout. */
let roundReported=false;
/**
 * Report a finished bout once. A story win is reported at the KO, right after it is saved, so restarting or
 * leaving before the result screen cannot keep the win and lose its Tickets; the result screen calls this again
 * for everything else. A hub visit still connecting is waited for rather than skipped.
 */
function reportRound(){
 if(roundReported||state.winner===null)return;
 roundReported=true;
 const current=story.snapshot(),encounter=current.encounter;
 const beltVictory=encounter?.opponent===BELT_OPPONENT&&current.wave===0;
 // The rival actually beaten this round; a gauntlet reports each of its fighters in turn.
 const rival=encounter?state.fighters?.[1]?.id:undefined;
 const win={winner:state.winner,mode,storyWorld:beltVictory?BELT_WORLD:null,
  storyRival:rival&&encounter!.opponents.includes(rival)?rival:null,chapter:encounter?.chapter,skill:matchCpuSkill,firstClear:matchFirstClear,
  stage:current.active??selection.getSetup().stage,fighter:chosen,assisted:matchGodMode||godModeChanges.some(change=>change.enabled)};
 // Tickets and Relics chime; the other hub notes (a failed report, no Tickets today) are silent.
 void hubLink.then(link=>link.onRoundEnd(win,(title,sub)=>{hubToast(title,sub);if(/^(\+\d|Relic:)/.test(title)&&typeof uiCue==='function')uiCue('ui_reward_chime');}));
}
let currentStage:StageId=STAGES[0].id;
function updateStage(stage:StageId) {
    currentStage=stage;
    // Online matches keep the zone song. A local stage or zone change drops a pause-menu pick.
    if(!online) fightSongs.movedTo(stage);
    setStage(stage);setActiveStoryLocation(null);
    const location=STAGES.find(s=>s.id===stage)!;
    $('stage-title').textContent=location.name.toUpperCase();
    $('stage-subtitle').textContent=stage==='ranch'?' / BONUS STAGE':' / '+location.theme.toUpperCase();
}
/** Bumped by each launch, by an online search and by Main menu: an older launch still loading then gives up instead of starting. */
let leaveGeneration=0;
async function launchSelection(setup:SelectionSetup,isStory=false,difficulty?:{skill:number;assisted:boolean},startWithCountdown=false) {
    // Best of 3 is the menu's Rules choice; `?matchDepth` still forces it for every CPU and local versus round.
    let requestedMatchDepthOptions = (depthEnabled || setup.rules === 'bo3') && !isStory && (setup.mode === 'cpu' || setup.mode === 'versus') ? { rounds: true, modifier: depthModifier } : null;
    if(!isStory&&(setup.mode==='online'||setup.mode==='online-wager')){void queueOnline(setup);return true;}
    // Reconcile wins from another tab or a restored page before the final P1 gate.
    storyProgress.sync();
    if(!canPlayFighter(setup.fighter)){
        $('selection-announcement').textContent=`${ROSTER[setup.fighter]?.name??'This fighter'} is not recruited for P1 yet. ${lockedFighter(setup.fighter)} Or choose an unlocked P1 fighter.`;
        return false;
    }
    const generation=++leaveGeneration;
    const encounter=isStory?STORY_ENCOUNTERS.find(e=>e.opponents.includes(setup.opponent)):undefined;
    // Standard chapter-end encounters carry their chapter's rule and a 60-second clock (see storyChapterRule).
    const chapterRule=encounter?storyChapterRule(setup.opponent,id=>!!storyAnimationPlan(id,true).form):null;
    if(chapterRule)requestedMatchDepthOptions = { rounds: false, modifier: chapterRule };
    const requiredFighters=[setup.fighter,...(encounter?.opponents??[setup.opponent])];
    const selectedPartner=setup.partner;
    if(selectedPartner&&selectedPartner!==ROSTER[setup.fighter].partner&&PLAYABLE_FIGHTERS.includes(selectedPartner as FighterId))requiredFighters.push(selectedPartner as FighterId);
    audio.prepareFighters(requiredFighters);audio.prepareBed(fightSongs.bedFor(setup.stage));
    // Everything the fight needs loads at once. Story scenery replaces the stage's own
    // background, so that is fetched only when there is no scenery or it fails to load.
    $('selection-loading').textContent='Loading selected fighters…';
    let scenery=encounter?storyLocationForEncounter(encounter,STORY_ENCOUNTERS,encounter.opponents.indexOf(setup.opponent)):null;
    const plan=storyAnimationPlan(setup.opponent,isStory);
    const sceneryLoad=scenery?loadStoryLocation(scenery).then(()=>true,error=>{console.warn('Story scenery unavailable; using the original arena.',error);return false;}):Promise.resolve(false);
    const stageLoad=sceneryLoad.then(ok=>ok?undefined:loadStageArt([setup.stage]));
    // Usually already prefetched; otherwise the rest of the bodies load now.
    const fightersLoad=Promise.all([ensurePoseAtlases(requiredFighters,{pin:true}),ensurePowerArt(requiredFighters.map(id=>COMBAT_STYLES[id].projectile.shape))]).then(()=>null,(error:unknown)=>({error}));
    const storyLoad=(async()=>{
        const bossArt=plan.form?await loadStoryBossArt(plan.form):null;
        await storyAnimation.load(plan);
        return bossArt;
    })().then(bossArt=>({bossArt}),(error:unknown)=>({error}));
    const [sceneryLoaded]=await Promise.all([sceneryLoad,stageLoad,fightersLoad,storyLoad]);
    // The player left (Main menu), chose another fight or went online while this loaded: it must not replace
    // what is on screen, nor drop the theme a newer fight prepared (leaving clears its own).
    if(generation!==leaveGeneration||online)return false;
    if(!sceneryLoaded){
        scenery=null;
        if(getStageArtStatus().errors[setup.stage]){
            $('selection-loading').textContent='Selected stage art could not load. Choose another stage or press Start Fight to retry.';
            audio.prepareBed(null);return false;
        }
    }
    const fightersFailed=await fightersLoad;
    if(fightersFailed){selection.setReady(false,'Selected fighter art could not load. Choose again to retry.');console.error(fightersFailed.error);audio.prepareBed(null);return false;}
    const storyArt=await storyLoad;
    if('error' in storyArt){$('selection-loading').textContent='Story animation could not load. Retry this encounter to load it again.';console.error(storyArt.error);audio.prepareBed(null);return false;}
    storyBossArt=storyArt.bossArt;
    matchDepthOptions = requestedMatchDepthOptions;
    matchEarnedGodMode=storyProgress.snapshot().godModeUnlocked&&!!setup.godMode;
    const trainingRound=!isStory&&setup.mode==='training';
    const tutorialRound=!isStory&&setup.mode==='tutorial';
    trainingRecorder.stop();training=tutorialRound?tutorialCoach:trainingFlag||trainingRound?trainingRecorder:null;
    if(tutorialRound)tutorialCoach.begin();
    chosen=setup.fighter;opponent=setup.opponent;mode=isStory?'cpu':trainingRound||tutorialRound?'dummy':setup.mode as Mode;
    matchCpuSkill=difficulty?.skill??setup.cpuSkill??4;matchDifficultyAssist=!!difficulty?.assisted;
    matchFirstClear=!!encounter&&!storyProgress.isCleared(encounter.index);
    if(!isStory){story.leaveStory();freePlayMode=null;}
    updateStage(setup.stage);setActiveStoryLocation(scenery);
    if(scenery)$('stage-subtitle').textContent=' / '+scenery.title.toUpperCase();
    selection.setSetup({...setup,mode:trainingRound?'training':tutorialRound?'tutorial':mode});selection.hide();$('fight-view').hidden=false;
    started=false;beginPads();restart();
    delete state.fighters[0].partner;
    if(selectedPartner&&selectedPartner!==ROSTER[chosen].partner)state.fighters[0].partner=selectedPartner;
    // This fight's own art is in, whatever the overlay's button was waiting for.
    ($('start') as HTMLButtonElement).disabled=false;$('reset').hidden=false;
    // The items can be opened while a story fight loads; the round must not begin behind them. `typeof`: some checks run this alone.
    if(typeof itemsDialog!=='undefined')itemsDialog.close();
    start();
    // start() refuses while Settings or the story map is open over the loading fight: closing it starts the round.
    if(!started){started=true;resumeAfterSettings=dialog.open;resumeAfterJourney=story.isOpen;}
    if(startWithCountdown)versus.skip();
    $('mode-label').textContent=isStory?'STORY / WORLD '+STAGES.find(s=>s.id===setup.stage)!.chapter:mode==='cpu'?'CPU SPARRING':mode==='versus'?'LOCAL VERSUS':mode==='guard'?'GUARD PRACTICE':trainingRound?'TRAINING':tutorialRound?'TUTORIAL':'COMBO PRACTICE';
    if(encounter&&encounter.opponents.length>1){
        const bout=encounter.opponents.indexOf(setup.opponent)+1;
        const gauntletName=encounter.gauntlet==='art'?'ART DUO':encounter.gauntlet==='nick-juicy'?'NICK → JUICY':'FINAL GAUNTLET';
        $('mode-label').textContent+=` / ${gauntletName} / BOUT ${bout} OF ${encounter.opponents.length}${bout>1?' / HEALTH REFILLED':''}`;
    }
    if(mode==='cpu')$('mode-label').textContent+=` / CPU SKILL ${matchCpuSkill.toFixed(1)}${matchDifficultyAssist?' / EASIER RETRY':''}`;
    updateGodModeLabel();
    return true;
}
/** Back to the fighter select (the main menu). `confirmed` when the caller already asked about forfeiting. */
function returnToSelection(confirmed = false) {
    if(online){if(!confirmed&&onlineUnsettled()&&!window.confirm('Leave this online match? Leaving forfeits it.'))return;leaveOnline(online);}
    storyAnimation.clear();storyBoss=null;storyBossArt=null;bossStarts.length=0;
    versus.hide();
    countdown.hide();
    // The menu starts the music state fresh: no stinger queue, boss intros may play again. The theme prepared for the
    // match just left is not needed any more (its zone's ambience and layer clips go with it); the next launch prepares its own.
    if(typeof director!=='undefined')director.reset();
    if(typeof audio!=='undefined')audio.prepareBed(null);
    story.leaveStory();leaveGeneration++;
    running=false;started=false;held.clear();queued=0;queued2=0;accumulator=0;qaSingleStep=false;
    resumeAfterSettings=false;resumeAfterJourney=false;
    // An online wait screen (Connecting, Finding an opponent, Loading) disables the overlay's button. Leaving it must
    // re-enable it, or start() refuses every later local fight and the round freezes on its countdown.
    ($('start') as HTMLButtonElement).disabled=!bootArtReady;
    $('fight-view').hidden=true;$('overlay').hidden=true;
    selection.show();
}
$('back-select').onclick=()=>returnToSelection();$('overlay-select').onclick=()=>returnToSelection();
/** Main menu from any menu: close whatever is open over the game, then go to the fighter select. */
function goToMainMenu(){
    if(!selection.isOpen&&!confirmLeaveOnline())return;
    remapping=null;resumeAfterSettings=false;
    if(dialog.open)dialog.close();
    const journey=$<HTMLDialogElement>('journey-dialog');
    if(journey.open)journey.close();
    if(partnerPicker.isOpen)$('partner-back').click();
    if(!selection.isOpen)returnToSelection(true);
}
for(const id of ['settings-main-menu','journey-main-menu','partner-main-menu'])$(id).onclick=goToMainMenu;
const KEY_SYMBOLS: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`', Minus: '-', Equal: '=', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt', Space: 'Space', Enter: 'Enter' };
function keyName(code: string) { return KEY_SYMBOLS[code] ?? code.replace('Key', '').replace('Digit', '').replace('Numpad', 'Num '); }
/** Key names can come from saved bindings, so they are escaped wherever they go in as HTML. */
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** `restored` is the player whose defaults were just restored. */
function save(restored?: 1 | 2) {
    saveControls(controlsStore, { keys, padKeys, keys2, padKeys2, stickDeadzone }, restored);
}
/** Player 1's control for `action` in the current prompt device (keyboard key, controller button or touch button). */
function controlPrompt(action: Action): string {
    if (lastDevice === 'touch') return touchPrompt(action);
    if (lastDevice === 'key') return keyName(keys[action]);
    if (action === 'left' || action === 'right') return 'Stick / D-pad ' + (action === 'left' ? '←' : '→');
    if (action === 'up' || action === 'down') return action === 'up' ? '↑' : '↓';
    return padButtonName(padKeys[action]);
}
/** How player 1 dashes: a double-tap, plus the optional Dash button when one is mapped. */
function dashPrompt(direction = '← / →'): string {
    const button = lastDevice === 'touch' ? touchPrompt('dash') : lastDevice === 'key' ? (keys.dash === UNBOUND ? '' : keyName(keys.dash)) : (padKeys.dash === undefined ? '' : padButtonName(padKeys.dash));
    return `double-tap ${direction}${button ? ' or ' + button : ''}`;
}
/** Whether R restarts in a boss form: not when the player has put an action on it. */
const bossRetryKey = () => !Object.values(keys).includes('KeyR');
/** The fight screen's prompts, which follow the device the player last used. */
function updatePrompts() {
    const p = controlPrompt;
    $('directional-help').textContent = `${p('up')} + ${p('light')}: Rising strike · ${p('up')} + forward + ${p('medium')}: Diagonal · ${p('down')} + ${p('medium')}/${p('heavy')}: Low / dive · ${p('bolt')}: Horizontal spit (${p('down')}: crouch low / ${p('up')}: jump high) / aim other powers · ${p('block')} or hold away: Block · ${dashPrompt()}: Dash (${dashPrompt('forward')} after a hit: Dash cancel)`;

    $('controls-strip').innerHTML = lastDevice === 'touch' ? '<span class="control"><kbd>Pad</kbd> Move, jump and crouch · double-tap: Dash</span><span class="control"><kbd>Buttons</kbd> Slide a thumb from one to the next to chain</span>' : `<span class="control"><kbd>${lastDevice === 'pad' ? 'Stick / D-pad' : escapeHtml(keyName(keys.left) + ' ' + keyName(keys.right))}</kbd> Move · double-tap: Dash</span>` + (['up', 'down', 'light', 'medium', 'heavy', 'launcher', 'bolt', 'grab', 'special', 'block'] as Action[]).map(a => `<span class="control"><kbd>${lastDevice === 'pad' && (a === 'up' || a === 'down') ? 'Stick ' + p(a) : escapeHtml(p(a))}</kbd>${labels[a]}</span>`).join('') + (lastDevice === 'pad' ? '<span class="control"><kbd>Start</kbd>Pause</span>' : '');
    $('controls-strip').setAttribute('aria-label', lastDevice === 'touch' ? 'Touch controls' : lastDevice === 'pad' ? 'Current controller bindings' : 'Current keyboard bindings');
    $('pause').innerHTML = lastDevice === 'touch' ? 'Pause' : `Pause <kbd>${lastDevice === 'pad' ? 'Start' : 'Esc'}</kbd>`;
}
function updateControls() {
    updatePrompts();
    document.querySelectorAll<HTMLElement>('[data-key]').forEach(el => el.textContent = keyName(keys[el.dataset.key as Action]));
    const playerKeys = controlsPlayer === 1 ? keys : keys2, playerPad = controlsPlayer === 1 ? padKeys : padKeys2;
    for (const p of [1, 2] as const) { const tab = $(`controls-p${p}`); tab.setAttribute('aria-selected', String(controlsPlayer === p)); tab.tabIndex = controlsPlayer === p ? 0 : -1; }
    $('controls-panel').dataset.player = String(controlsPlayer);
    $('controls-player-note').textContent = controllerHelp(controlsPlayer);
    $('defaults').textContent = `Restore player ${controlsPlayer} defaults`;
    const pending = (a: string, device: 'key' | 'pad') => remapping?.player === controlsPlayer && remapping.action === a && remapping.device === device;
    // Rebuilding the rows must not drop keyboard or controller focus from the binding being changed.
    const focused = document.activeElement instanceof HTMLElement && document.activeElement.dataset.map ? document.activeElement : null;
    $('bindings').innerHTML = Object.entries(labels).map(([a, label]) => `<div class="binding-row ${remapping?.player === controlsPlayer && remapping.action === a ? 'pending' : ''}"><span>${label}</span><button class="quiet" data-map="${a}" data-device="key">${pending(a, 'key') ? 'Press a key…' : playerKeys[a as Action] === UNBOUND ? '—' : escapeHtml(keyName(playerKeys[a as Action]))}</button>${PAD_ACTIONS.includes(a as Action) ? `<button class="quiet" data-map="${a}" data-device="pad">${pending(a, 'pad') ? 'Press a button…' : padButtonName(playerPad[a as Action])}</button>` : '<span class="micro">D-pad / left stick</span>'}</div>`).join('');
    document.querySelectorAll<HTMLButtonElement>('[data-map]').forEach(b => b.onclick = () => { remapping = { action: b.dataset.map as Action, device: b.dataset.device as 'key' | 'pad', player: controlsPlayer }; $('binding-status').textContent = b.dataset.device === 'pad' ? 'Start cancels. A button another action uses is swapped.' : 'Escape cancels. A key another action or player uses is swapped.'; updateControls(); });
    if (focused) document.querySelector<HTMLButtonElement>(`[data-map="${focused.dataset.map}"][data-device="${focused.dataset.device}"]`)?.focus();
}
function bind(value: string | number) {
    if (!remapping)
        return;
    const { action, device, player } = remapping;
    if (device === 'key')
        rebindKey([keys, keys2], player - 1, action, String(value));
    else
        rebindPad(player === 1 ? padKeys : padKeys2, action, Number(value));
    remapping = null;
    held.clear();
    queued = 0;queued2=0;
    save();
    updateControls();
    $('binding-status').textContent = 'Saved on this browser.';
}
function showOverlay(title: string, copy: string, button: string, kicker = 'COMBAT LAB / PAUSED', moveList = false, songPicker = false) {
    // Buttons held as the overlay opens (attacks mashed through a KO, the Start that paused) act only after release.
    padInput.holdCurrent(Array.from(navigator.getGamepads?.() || []));
    // Story worlds belongs to local play; the hub, settings and full screen are on every pause and result screen.
    $('overlay-story').hidden = !!online;
    // Restart sits in the pause menu of a local round in progress (the footer's Restart, reachable by controller).
    $('overlay-restart').hidden = !started || !!online || (presentation.phase === 'result' && !storyAnimation.active);
    const moves = document.getElementById('overlay-moves'); if (moves) moves.hidden = true;
    // Only the result of a fight between friends shows it (showOnlineResult).
    const swapFighter = document.getElementById('overlay-fighter'); if (swapFighter) swapFighter.hidden = true;
    if (moveList) showMoveList();
    const songs = document.getElementById('overlay-songs');
    if (songs) {
        songs.hidden = !songPicker || !!online;
        if (!songs.hidden) paintFightSongs();
        else if (songs.contains(document.activeElement)) $('start').focus();
    }
    // A special action (online queue, tutorial replay) belongs to the overlay that set it; callers set theirs after this.
    overlayAction = null;
    running = false; versus.suspend(true);countdown.suspend(true);held.clear(); queued = 0;queued2=0; $('overlay').hidden = false; $('overlay-title').textContent = title; $('overlay-copy').textContent = copy; $('start').textContent = button; $('overlay-kicker').textContent = kicker; $('overlay-hint').textContent = state.matchDepth ? (state.matchDepth.rounds ? 'First to two round wins · 60-second combat clock' : 'Chapter rule · 60-second combat clock') : 'Play your way · No round timer'; if(!selection.isOpen)$('start').focus(); }
/** The pause / result overlay's controls that can be used right now, top to bottom. */
function overlayChoices(): HTMLElement[] {
    const menu = ['start', 'overlay-fighter', 'overlay-pads', 'overlay-restart', 'overlay-select', 'overlay-story', 'overlay-settings', 'overlay-controls', 'overlay-fullscreen', 'overlay-feedback', 'overlay-sign-in', 'overlay-hub'].map(id => $<HTMLButtonElement>(id)).filter(b => b && !b.hidden && !b.disabled);
    const songGroup = document.getElementById('overlay-songs');
    const songButtons = songGroup && !songGroup.hidden ? Array.from(songGroup.querySelectorAll<HTMLButtonElement>('button')).filter(b => !b.hidden && !b.disabled) : [];
    const restartAt = menu.findIndex(button => button.id === 'overlay-restart');
    const choices: HTMLElement[] = restartAt >= 0 ? [...menu.slice(0, restartAt + 1), ...songButtons, ...menu.slice(restartAt + 1)] : [...menu.slice(0, 1), ...songButtons, ...menu.slice(1)];
    // The move list comes last: up and down scroll it (scrollMoveList).
    const moves = document.getElementById('overlay-moves'); if (moves && !moves.hidden) choices.push(moves);
    // The card about the party stands above the first button: up from there leads to it.
    if (document.querySelector?.('#overlay #party-card:not([hidden])')) choices.push($('party-go'), $('party-stay'));
    // While an unsettled online match is up, Main menu, Sign in and the hub would forfeit through a browser confirm; the controller skips them.
    return onlineUnsettled() ? choices.filter(b => !['overlay-select', 'overlay-sign-in', 'overlay-hub'].includes(b.id)) : choices;
}
/** Menu-style focus movement between the overlay's buttons (keyboard arrows / W S, controller D-pad / stick). */
function moveOverlayFocus(direction: MenuDirection) {
    if (scrollMoveList(direction)) return;
    const choices = overlayChoices();
    if (!direction || !choices.length) return;
    const index = choices.indexOf(document.activeElement as HTMLButtonElement), step = direction === 'up' || direction === 'left' ? -1 : 1;
    choices[index < 0 ? 0 : (index + step + choices.length) % choices.length].focus();
}
function start() {
    if (selection.isOpen || story.isOpen || dialog.open || ($('start') as HTMLButtonElement).disabled) return;
    // A finished online match has its own overlay; closing Settings over it must not begin a local round.
    if (online && presentation.phase === 'result') return;
    // A story bout that is over cannot be played on: another round of it would not count.
    if (story.roundOver) { offerStoryFight(); return; }
    // Resuming a paused round (not a new round, a rematch or a result screen).
    const resuming = started && !running && !resultShowing();
    if (presentation.phase === 'result'&&!storyAnimation.active)
        restart();
    started = true;
    running = true;
    // `typeof` so the presentation harness can run start() without the audio module.
    if (resuming && typeof uiCue === 'function') uiCue('ui_pause_close');
    versus.suspend(false);countdown.suspend(false);
    padNeedsRelease = true;
    accumulator = 0;
    held.clear();
    queued = 0;queued2=0;
    // A tap before the pause and one after it are not a double-tap.
    doubleTapP1.reset(); doubleTapP2.reset();
    $('overlay').hidden = true;
    canvas.focus();
}
/** A finished round's screen, or TUTORIAL COMPLETE (the tutorial's round never ends, so its phase stays 'fight'). */
function resultShowing() {
    // `typeof` so the presentation harness can run pause() without the tutorial coach.
    return (presentation.phase === 'result' && !storyAnimation.active) || (typeof tutorialCoach !== 'undefined' && training === tutorialCoach && tutorialCoach.complete);
}
function pause() {
    if (!started || resultShowing() || online)
        return;
    if (running) {
        // Not into a hidden tab: its context is suspended, so the cue would wait and play on return. Before the
        // overlay focuses Resume, so that focus counts as part of this cue and does not add a second click.
        if (typeof uiCue === 'function' && !(typeof document !== 'undefined' && document.hidden)) uiCue('ui_pause_open');
        showOverlay('Take a breath.', 'Your round is paused. Resume when you’re ready.', 'Resume', 'COMBAT LAB / PAUSED', true, true);
    }
    else
        start();
}
/** The pause menu's move list: the player's fighter with the current bindings, then the shared techniques. */
function showMoveList() {
    const panel = document.getElementById('overlay-moves');
    if (!panel || storyBoss) return;
    const fighter = state.fighters[0].id;
    const table = (heading: string, rows: MoveRow[]) => {
        const section = document.createElement('section'), title = document.createElement('h3'), list = document.createElement('dl');
        title.textContent = heading;
        for (const row of rows) {
            const name = document.createElement('dt'), detail = document.createElement('dd'), keys = document.createElement('kbd');
            name.textContent = row.name; keys.textContent = row.input;
            detail.append(keys, document.createTextNode(' ' + row.detail));
            list.append(name, detail);
        }
        section.append(title, list);
        return section;
    };
    panel.replaceChildren(table(`${ROSTER[fighter].name} · MOVES`.toUpperCase(), fighterMoves(fighter, controlPrompt)), table('EVERY FIGHTER', sharedTechniques(controlPrompt)));
    panel.hidden = false;
}
function restart() {
    storyAnimation.reset();storyBoss=null;bossStarts.length=0;godModeChanges.length=0;roundReported=false;
    matchTesting=testingGodMode&&mode!=='versus';// The tutorial keeps the player alive with a full meter: a practice God Mode, recorded like any other for replays.
    matchGodMode=(testingGodMode||matchEarnedGodMode||!!(training&&'invulnerable' in training))&&mode!=='versus';
    const partner=state.fighters[0].id===chosen?state.fighters[0].partner:undefined;
    state = createState(chosen, mode, opponent);
    depthRoundStarts.length = 0;
    if (matchDepthOptions) enableMatchDepth(state, matchDepthOptions);
    if(partner)state.fighters[0].partner=partner;
    if(matchGodMode){state.godMode=true;state.fighters[0].pips=3;}
    presentation = createRoundPresentation();
    koSlow = 0; koSeen = false;
    countdown.hide();
    versus.show(chosen,state.fighters[1].id,typeof storyQuote==='function'?storyQuote(state.fighters[1].id):undefined);
    frames.length = 0;
    qaEvents.length = 0;
    accumulator = 0;
    held.clear();
    queued = 0;queued2=0;
    updateGodModeLabel();
    if (started)
        start();
}
function updateGodModeLabel(){
    const label=$('mode-label'),lesson=!!(training&&'invulnerable' in training);label.textContent=(label.textContent??'').replace(/ \/ GOD MODE(?: TEST)?$/,'')+(state.godMode&&!lesson?(matchTesting?' / GOD MODE TEST':' / GOD MODE'):'');
}
function applyGodMode(target:CombatState,enabled:boolean){
    if(enabled)target.godMode=true;
    else delete target.godMode;
}
function setTestingGodMode(enabled:boolean){
    testingGodMode=enabled;
    if(!started||selection.isOpen||online||mode==='versus'||state.winner!==null)return;
    applyGodMode(state,enabled);
    godModeChanges.push({frame:state.frame,enabled});
    matchTesting=enabled;updateGodModeLabel();
}
let resumeAfterJourney = false, freePlayMode: MenuMode | null = null;
const story = createStoryMode({
    beforeStory:async()=>{
        held.clear();queued=0;queued2=0;padNeedsRelease=true;
        const setup=selection.getSetup();
        const partner=await partnerPicker.choose(setup.fighter,setup.partner);
        if(!partner)return false;
        selection.setSetup({partner});
        // Continue's own handler has returned by now, which let the generic sounds go, but the map is still that press.
        // So it opens here, right after the note; `true` would leave that to a later callback, when the note is over.
        noteMenuCue();story.openMap();
        return false;
    },
    map:mountCampaignMap,
    savesStopped:()=>hub?.savesStopped??null,
    selectedFighter:()=>selection.getSetup().fighter,
    canPlayFighter,
    testing:()=>matchTesting,
    godMode:()=>testingGodMode||(storyProgress.snapshot().godModeUnlocked&&!!selection.getSetup().godMode),
    ready: () => !($('start') as HTMLButtonElement).disabled,
    pause: () => { resumeAfterJourney = running; showOverlay('Choose your next destination.', 'Your current round is paused while you browse worlds and levels.', 'Resume', 'COMBAT LAB / PAUSED', false, true); },
    resume: () => { if (started && story.roundOver) offerStoryFight(); else if (resumeAfterJourney && started && (presentation.phase !== 'result'||storyAnimation.active)) start(); },
    launch: async (stage, isStory, storyOpponent, difficulty, startWithCountdown) => {
        noteMissingControls(isStory?'cpu':selection.getSetup().mode);
        if(isStory)freePlayMode??=selection.getSetup().mode;
        const setup=selection.getSetup();
        if(storyOpponent)setup.opponent=storyOpponent;
        setup.stage=stage;setup.mode=isStory?'cpu':freePlayMode??setup.mode;
        if(!isStory)freePlayMode=null;
        let launched=false;
        try{return launched=await launchSelection(setup,isStory,difficulty,startWithCountdown);}
        // Restart disabled the overlay's button while this loaded.
        finally{if(!launched&&!online)($('start') as HTMLButtonElement).disabled=!bootArtReady;}
    },
},storyProgress);
/** The bout on screen is over and the player left its result: offer the next countable fight in place of Resume. */
function offerStoryFight() {
    const lost = story.roundOver === 'retry';
    showOverlay('This story fight is over.', lost ? 'Retry the encounter, or go back to the main menu.' : 'Your win is saved. Choose the next fight on the story map.', lost ? 'Retry encounter' : 'Story map', 'STORY');
    overlayAction = () => { if (lost) story.retryMatch(); else story.openMap(); };
}
$('start').onclick = () => overlayAction ? overlayAction() : start();
$('pause').onclick = pause;
$('reset').onclick = ()=>{
    // An online match cannot be restarted: a local round here would hide the live one.
    if(online)return;
    storyAnimation.cancel();if(training===tutorialCoach&&tutorialCoach.complete)tutorialCoach.begin();
    if(!story.retryMatch()){restart();return;}
    // The abandoned bout stops while its replacement loads, so a win in it cannot be shown and then not count.
    if(story.isLaunching){showOverlay('Restarting the encounter…','Loading the first opponent.','Loading…','STORY');($('start') as HTMLButtonElement).disabled=true;}
};
$('overlay-restart').onclick = () => $('reset').click();
$('overlay-pads').onclick = swapPads;
const songList = document.getElementById('overlay-song-list');
if (songList) {
    for (const loop of fightLoops()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'quiet';
        button.dataset.fightSong = loop.bed;
        button.textContent = loop.name;
        button.onclick = () => { fightSongs.choose(loop.bed, currentStage); paintFightSongs(); updateAudio(); };
        songList.append(button);
    }
}
/** Mark the song this area is using. The same bed leaves the playing loop alone. */
function paintFightSongs() {
    const bed = online ? fightBedForZone(stageZone(currentStage)) : fightSongs.bedFor(currentStage);
    document.querySelectorAll<HTMLButtonElement>('#overlay-song-list button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.fightSong === bed)));
}
const dialog = $<HTMLDialogElement>('controls-dialog');
$('testing-god-mode').onchange=()=>setTestingGodMode($<HTMLInputElement>('testing-god-mode').checked);
/** The Settings dialog has two pages: Settings (sound, online, testing) and Controller settings. */
type SettingsPage = 'settings' | 'controls';
let settingsPage: SettingsPage = 'settings', controlsBackTo: 'settings' | 'close' = 'close';
function showSettingsPage(page: SettingsPage) {
    settingsPage = page; dialog.dataset.page = page;
    $('settings-title').textContent = page === 'controls' ? 'Controller settings' : 'Settings';
    $('settings-kicker').textContent = page === 'controls' ? 'KEYBOARD AND CONTROLLER' : 'MAKE IT YOURS';
    $('settings-controls').hidden = page === 'controls';
    $('controls-back').hidden = page !== 'controls';
    remapping = null;
    updateControls();
    dialog.scrollTop = 0;
}
/** Open Settings or Controller settings from any menu; a running round pauses until it closes. */
function openSettings(page: SettingsPage) {
    const wasOpen = dialog.open;
    if (!wasOpen) {
        const godMode=$<HTMLInputElement>('testing-god-mode');
        godMode.checked=started&&!selection.isOpen?!!state.godMode:testingGodMode;
        godMode.disabled=!!online||(started&&!selection.isOpen&&mode==='versus');
        resumeAfterSettings = running;
        if (running)
            pause();
        held.clear();
        queued = 0;queued2=0;
        dialog.showModal();
    }
    // Back from Controller settings returns to Settings only when it was opened from there.
    controlsBackTo = wasOpen && settingsPage === 'settings' && page === 'controls' ? 'settings' : 'close';
    showSettingsPage(page);
    // On a small touch screen the focused tab would scroll the touch controls, which come first, out of sight.
    (page === 'controls' ? $(`controls-p${controlsPlayer}`) : $('close-settings')).focus({ preventScroll: touchFirst });
}
$('settings').onclick = () => openSettings('settings');
for (const id of ['controller-settings', 'overlay-controls', 'settings-controls', 'journey-controls', 'partner-controls']) $(id).onclick = () => openSettings('controls');
$('overlay-settings').onclick = () => openSettings('settings');
$('overlay-story').onclick = () => $('story-worlds').click();
/** Back from Controller settings: to Settings when it came from there, otherwise out of the dialog. */
function controlsBack(fromCancel = false) {
    if (controlsBackTo === 'settings') {
        if (fromCancel) menuSound('menuBack');
        showSettingsPage('settings');
        $('settings-controls').focus();
    }
    else closeSettings(fromCancel);
}
$('controls-back').onclick = () => controlsBack();
function closeSettings(fromCancel = false) {
    // The close button already clicks. Escape and the controller's Back arrive as cancel.
    if (fromCancel) menuSound('menuBack');
    remapping = null;
    dialog.close();
    updateControls();
    if (resumeAfterSettings)
        start();
}
$('close-settings').onclick = () => closeSettings();
dialog.addEventListener('cancel', e => {
    e.preventDefault();
    if (remapping) {
        remapping = null;
        updateControls();
    }
    else if (settingsPage === 'controls')
        controlsBack(true);
    else
        closeSettings(true);
});
$('defaults').onclick = () => {
    const sets = [keys, keys2];
    restoreKeyDefaults(sets, controlsPlayer - 1, [defaults, P2_KEYS]);
    [keys, keys2] = sets;
    if (controlsPlayer === 1) padKeys = { ...padDefaults }; else padKeys2 = { ...padDefaults };
    stickDeadzone = LEFT_STICK_DEADZONE; syncDeadzone();
    resolveKeyConflicts(keys, keys2); remapping = null; save(controlsPlayer); updateControls();
};
// ---- Controller settings: left-stick dead zone (both players and the menus) and the fixed keys and buttons (phone.css shows the touch column in place of the keyboard's) ----
const deadzoneSlider = $<HTMLInputElement>('stick-deadzone');
function syncDeadzone() {
    padInput.deadzone = stickDeadzone;
    deadzoneSlider.value = String(Math.round(stickDeadzone * 100));
    $('stick-deadzone-value').textContent = `${Math.round(stickDeadzone * 100)}%`;
}
deadzoneSlider.oninput = () => { stickDeadzone = clampDeadzone(Number(deadzoneSlider.value) / 100); syncDeadzone(); save(); };
syncDeadzone();
$('fixed-controls').replaceChildren(...FIXED_CONTROLS.map(row => {
    const line = document.createElement('div'); line.className = 'binding-row fixed-row';
    for (const text of [row.action, row.keyboard, row.controller, row.touch]) { const cell = document.createElement('span'); cell.textContent = text; line.append(cell); }
    return line;
}));
// ---- Full screen: every menu's toggle (the Fullscreen API needs the click or key press itself) ----
bindFullscreenButtons(['fullscreen-toggle', 'overlay-fullscreen', 'settings-fullscreen', 'journey-fullscreen', 'partner-fullscreen'].map(id => $<HTMLButtonElement>(id)),
    () => hubToast('Full screen needs a click or a key press.', ' Choose Full screen with the mouse, Enter or Space, or press F11.'));

for (const p of [1, 2] as const) $(`controls-p${p}`).onclick = () => { controlsPlayer = p; remapping = null; updateControls(); };
$('controls-tabs').onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); controlsPlayer = controlsPlayer === 1 ? 2 : 1; remapping = null; updateControls(); $(`controls-p${controlsPlayer}`).focus(); } };
window.addEventListener('keydown', e => {
    // `typeof` so the versus harness can run this listener without the hub's dialogs.
    const hubDialog = typeof openHubDialog === 'function' ? openHubDialog() : null;
    if (hubDialog) {
        // Their buttons stand side by side or stacked: every arrow steps through them. navigateDialog offers left and right
        // to the focused control first, as a key that arrives here again, so it is only given up and down.
        const direction = menuKeyDirection(e.code);
        if (direction && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (!stepInGrid(hubDialog, direction)) navigateDialog(hubDialog, direction === 'up' || direction === 'left' ? 'up' : 'down'); }
        return;
    }
    if (dialog.open) {
        if (remapping?.device === 'key') {
            e.preventDefault();
            if (e.code === 'Escape') {
                remapping = null;
                updateControls();
            }
            else if (e.code === FEEDBACK_KEY)
                $('binding-status').textContent = 'N is reserved: press it twice to send feedback. Choose another key.';
            else if (!['Tab', 'Enter'].includes(e.code))
                bind(e.code);
        }
        return;
    }
    if (story.isOpen||(typeof document!=='undefined'&&document.querySelector?.('#partner-picker:not([hidden])'))) return;
    if (selection.isOpen) return;
    if (e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) {
            // Escape is Back on a result screen, as B is on a controller: it returns to the fighter select.
            // Leaving an online match the hub has not settled still needs its confirm, so Escape waits there.
            // Pausing and resuming play their own cues (pause() / start()); everything else is a plain Back.
            if (started && !running && !$('overlay').hidden && (resultShowing() || online)) { menuSound('menuBack'); if (!onlineUnsettled()) returnToSelection(); }
            else if (started && !resultShowing() && !online) pause();
            else menuSound('menuBack');
        }
        return;
    }
    if (!running) {
        if (keepTabInOverlay(e)) return;
        // Paused and result screens: arrows or W/S move between the buttons; Enter or Space presses one.
        const direction = menuKeyDirection(e.code);
        if (direction && !$('overlay').hidden && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); moveOverlayFocus(direction); }
        return;
    }
    if(blockedKeys.has(e.code)){e.preventDefault();return;}
    if(versus.isOpen){
        e.preventDefault();if(e.repeat)return;
        if(e.code==='Enter'){blockedKeys.add(e.code);versus.press();}else versus.focus(menuKeyDirection(e.code));return;
    }
    if(storyBoss){
        // R retries only while it is not one of the player's own controls.
        if(bossRetryKey()&&e.code==='KeyR'&&!e.repeat){e.preventDefault();$('reset').click();return;}
        const action=bossKeyInput(e.code,keys);
        if(action){
            e.preventDefault();
            if(!held.has(e.code))queued|=action;
            held.add(e.code);
        }
        return;
    }
    if (Object.values(keys).includes(e.code)) {
        e.preventDefault();
        if (!held.has(e.code)) {
            for (const a of Object.keys(A) as Action[])
                if (keys[a] === e.code)
                    queued |= A[a];
        }
        held.add(e.code);
    }
    else if (mode === 'versus' && e.code !== UNBOUND && Object.values(keys2).includes(e.code)) {
        e.preventDefault();
        if (!held.has(e.code)) queued2 |= pressedMask(e.code, keys2);
        held.add(e.code);
    }
});
window.addEventListener('keyup', e => {held.delete(e.code);blockedKeys.delete(e.code);});
// Escape while full screen only leaves full screen (and cancels a pending remap): it does not also close
// the menu it was pressed in. A running round still pauses, so the fight never carries on unseen.
window.addEventListener('keydown', e => {
    if (!escapeLeavesFullscreenOnly(e)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    void document.exitFullscreen?.().catch(() => undefined);
    if (remapping) { remapping = null; updateControls(); }
    if (running && started && !online) pause();
}, { capture: true });
// Browsers usually keep the Escape that ends full screen to themselves, so the keydown above may never arrive.
// Leaving full screen while a local round runs pauses it either way (only while running: pause() toggles).
document.addEventListener('fullscreenchange', () => {
    // A phone held upright turns the game sideways, where the browser allows it (Android); iPhones have no full screen.
    if (document.fullscreenElement && deviceClass() === 'phone') void (screen.orientation as { lock?: (to: string) => Promise<void> } | undefined)?.lock?.('landscape')?.catch(() => undefined);
    if (!document.fullscreenElement && running && started && !online) pause();
});
window.addEventListener('blur', () => {
    blockedKeys.clear();
    held.clear();
    queued = 0;queued2=0;
    if (running)
        pause();
});
document.addEventListener('visibilitychange', () => {
    if (document.hidden && running)
        pause();
    if (online) document.hidden ? startHiddenClock() : stopHiddenClock();
    // A hidden tab suspends the audio context (an online match keeps stepping, silently); showing it resumes.
    // The notice reads whether sound was playing before the engine suspends it.
    if (document.hidden) soundOffNotice.hidden();
    audio.setHidden(document.hidden);
    if (!document.hidden) soundOffNotice.returned();
});
// A page restored from the back/forward cache comes back without a visibilitychange in some browsers.
window.addEventListener('pageshow', event => { if (event.persisted) soundOffNotice.returned(); });
if (document.hidden) audio.setHidden(true);
canvas.addEventListener('pointerdown', () => canvas.focus());
function pollPad(): number {
    const pads = Array.from(navigator.getGamepads?.() || []);
    // Outside a match a lone player 2 pad moves up to player 1; inside one, assignments stay put.
    const frame = padInput.poll(pads, !started || selection.isOpen);
    padP2 = frame.p2;hasPadP1 = !!frame.p1;
    padOwner.see(!!frame.p1, !!frame.p2);
    // Player 2's controller never takes the prompts and the touch controls from player 1's finger.
    if (padsSwapped() ? frame.activeP2 : touchPlaysP1() ? frame.activeP1 : frame.active) noteDevice('pad');
    // A controller unplugged mid-round pauses it (player 2's only matters in local versus).
    if (running && started && (frame.lost.includes(1) || (mode === 'versus' && frame.lost.includes(2)))) pause();
    const pad = frame.p1, second = frame.p2;
    // `typeof` so the harnesses can run this function without the hub's dialog.
    const hubDialog=()=>typeof openHubDialog==='function'?openHubDialog():null;
    const wasSelection=selection.isOpen,wasModal=story.isOpen||dialog.open||!!hubDialog(),wasOverlay=!running&&!selection.isOpen;
    const wasPartnerOpen=!!document.querySelector?.('#partner-picker:not([hidden])')&&!dialog.open;
    selection.pollPad(pad);
    if (!pad) {
        // `typeof` so the versus harness can run this function without main's input state.
        if (!online) $('device').textContent = typeof lastDevice !== 'undefined' && lastDevice === 'touch' ? 'TOUCH READY' : 'KEYBOARD READY';
        // No controller is left: the prompts go back to keys or the touch controls.
        if (!second && typeof lastDevice !== 'undefined' && lastDevice === 'pad') noteDevice(restingDevice());
        previousPad = [];
        return 0;
    }
    if (!online) $('device').textContent = frame.count > 1 ? '2 CONTROLLERS CONNECTED' : 'CONTROLLER CONNECTED';
    const buttons = pad.buttons.map(b => b.pressed ? 1 : 0);
    // `typeof` so the versus harness can run this function without the audio module.
    if (typeof audio !== 'undefined') padAudioEdge(buttons.some(Boolean) || !!menuDirection(buttons, pad.axes));
    if(document.querySelector?.('#partner-picker:not([hidden])')&&!dialog.open){
        if(wasPartnerOpen)partnerPicker.pollPad(pad,buttons,previousPad);
        previousPad=buttons;
        previousStart=!!buttons[PAD.start];
        padNeedsRelease=true;
        return 0;
    }
    let boundPadThisFrame=false;
    // Remapping listens to the remapped player's own controller: player 2's is the second one connected, or the first
    // while they are swapped (falling back to the first if there is only one).
    // Start cancels a controller remap.
    const secondButtons = second ? second.buttons.map(b => b.pressed ? 1 : 0) : [];
    if (remapping?.device === 'pad') {
        const fromSecond = !!second && (remapping.player === 2) !== padsSwapped();
        const source = fromSecond ? secondButtons : buttons, before = fromSecond ? previousPad2 : previousPad;
        const index = source.findIndex((b, i) => b && !before[i]);
        if (index === PAD.start) { remapping = null; updateControls(); boundPadThisFrame = true; }
        else if (index >= 0 && canBindPadButton(index)) { bind(index); boundPadThisFrame = true; }
    }
    else if (remapping?.device === 'key' && ((buttons[PAD.b] && !previousPad[PAD.b]) || (buttons[PAD.start] && !previousPad[PAD.start]))) {
        // A key remap started from the controller can be cancelled from it too.
        remapping = null; updateControls(); boundPadThisFrame = true;
    }
    // Either player's Start pauses local versus.
    const secondStart = mode === 'versus' && !!secondButtons[PAD.start] && !previousPad2[PAD.start];
    previousPad2 = secondButtons;
    if(wasModal&&(story.isOpen||dialog.open||hubDialog())&&!remapping&&!boundPadThisFrame){
        // Settings and the hub's dialog can open over Story worlds: the dialog on top takes the controller.
        const activeDialog=dialog.open?dialog:hubDialog()??document.querySelector<HTMLDialogElement>('dialog[open]')!;
        const direction=menuDirection(buttons,pad.axes);
        // The hub's question opens unasked: a direction held for the menu below must not walk on to one of its answers.
        if(menuRepeat.next(direction,performance.now(),activeDialog.id!=='account-dialog'))navigateDialog(activeDialog,direction);
        if(buttons[PAD.b]&&!previousPad[PAD.b])activeDialog.dispatchEvent(new Event('cancel',{cancelable:true}));
        else if(buttons[PAD.a]&&!previousPad[PAD.a]&&document.activeElement instanceof HTMLElement){
            if(document.activeElement.matches('button,input[type=checkbox]'))document.activeElement.click();
        }
    }else if(!wasOverlay)menuRepeat.reset();
    if(wasOverlay&&!wasModal&&!dialog.open&&!story.isOpen&&!document.querySelector?.('#partner-picker:not([hidden])')){
        const direction=menuDirection(buttons,pad.axes);
        if(menuRepeat.next(direction,performance.now()))moveOverlayFocus(direction);
        // B backs out: from a pause it resumes; from a result or online screen it returns to fighter select.
        // Leaving an online match the hub has not settled asks a browser confirm a controller cannot answer, so B waits.
        const tutorialDone=typeof tutorialCoach!=='undefined'&&training===tutorialCoach&&tutorialCoach.complete;
        const paused=started&&!online&&!(presentation.phase==='result'&&!storyAnimation.active)&&!tutorialDone;
        if(buttons[PAD.b]&&!previousPad[PAD.b]){if(paused)start();else if(!onlineUnsettled())returnToSelection();}
        else if((buttons[PAD.start]&&!previousPad[PAD.start])||secondStart){
            // Start presses the overlay's own button. An overlay with its own action (online notice, tutorial replay)
            // runs that action: start() there would hide an "Online match unavailable" notice over a fight that never begins.
            // `typeof` so the selection harness can run this function without main's module state.
            const action=typeof overlayAction!=='undefined'?overlayAction:null;
            if(!action)start();
            else if(!online||online.phase==='failed')action();
        }
        else if(buttons[PAD.a]&&!previousPad[PAD.a]){const active=document.activeElement as HTMLButtonElement,choices=overlayChoices();if(choices.includes(active))active.click();else (choices[0]??$('start')).focus();}
    }
    if(wasSelection||wasModal||wasOverlay||selection.isOpen||story.isOpen||dialog.open){padNeedsRelease=true;previousStart=!!buttons[PAD.start];previousPad=buttons;return 0;}
    // Only the left stick moves a fighter: a resting right stick or an axis-reported trigger (non-standard mappings rest at -1) must not hold the gate shut.
    if(padNeedsRelease){previousStart=!!buttons[PAD.start];previousPad=buttons;if(!buttons.some(Boolean)&&Math.abs(pad.axes[0]??0)<.3&&Math.abs(pad.axes[1]??0)<.3)padNeedsRelease=false;return 0;}
    if(versus.isOpen){
        const press=!!buttons[PAD.a]&&!previousPad[PAD.a];
        previousStart=!!buttons[PAD.start];previousPad=buttons;
        if(press)versus.press();else versus.focus(menuDirection(buttons,pad.axes));
        return 0;
    }
    const menu = !!buttons[PAD.start];
    if (((menu && !previousStart) || secondStart) && !dialog.open && !story.isOpen) {
        if (!started || (presentation.phase === 'result'&&!storyAnimation.active))
            start();
        else
            pause();
    }
    previousStart = menu;
    previousPad = buttons;
    return padMask(pad, padsSwapped() ? padKeys2 : padKeys);
}
/**
 * Controller focus inside an open dialog. Up/down step through the tabbable
 * controls (so the campaign map's roving rivals count once); left/right cycle a
 * select, nudge a slider, or act as arrow keys for widgets that handle their
 * own (campaign rivals, player tabs), and otherwise step like up/down.
 */
function navigateDialog(dialog: HTMLDialogElement, direction: MenuDirection) {
    // `typeof` so the selection harness can run this function alone.
    if (typeof stepInGrid === 'function' && stepInGrid(dialog, direction)) return;
    const active = document.activeElement instanceof HTMLElement && dialog.contains(document.activeElement) ? document.activeElement : null;
    const step = direction === 'up' || direction === 'left' ? -1 : 1;
    if (active && (direction === 'left' || direction === 'right')) {
        if (active instanceof HTMLSelectElement) {
            if (!active.options.length) return;
            active.selectedIndex = (active.selectedIndex + step + active.options.length) % active.options.length;
            active.dispatchEvent(new Event('change', { bubbles: true }));
            return;
        }
        if (active instanceof HTMLInputElement && active.type === 'range') {
            if (step > 0) active.stepUp(); else active.stepDown();
            active.dispatchEvent(new Event('input', { bubbles: true }));
            return;
        }
        const handled = !active.dispatchEvent(new KeyboardEvent('keydown', { key: step > 0 ? 'ArrowRight' : 'ArrowLeft', code: step > 0 ? 'ArrowRight' : 'ArrowLeft', bubbles: true, cancelable: true }));
        if (handled) return;
    }
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), input:not(:disabled), li[tabindex="0"]'))
        .filter(el => el.offsetParent !== null && el.tabIndex >= 0);
    if (!controls.length) return;
    const index = active ? controls.indexOf(active) : -1;
    controls[index < 0 ? (step > 0 ? 0 : controls.length - 1) : (index + step + controls.length) % controls.length].focus();
}
/**
 * A match between two people on this device. An online match runs as `versus` too, but every device there is the
 * player's own, also on the notices after it, when no match is on.
 */
const localVersus = () => mode === 'versus' && started && !online && !selection.isOpen;
const touchPlaysP1 = () => localVersus() && lastDevice === 'touch';
/** The first controller drives player 2, and a second one player 1. */
const padsSwapped = () => localVersus() && padOwner.swapped;
/** Switch on-screen prompts between keyboard keys, controller buttons and the touch controls. */
function noteDevice(device: InputDevice) {
    if (device === lastDevice) return;
    lastDevice = device;
    document.body.classList.toggle('touch-ui', device === 'touch');
    updatePrompts();
}
/** A new match setup decides whose a lone controller is: on a phone or tablet player 2's, where player 1 has the touch controls. */
function beginPads() {
    padOwner.begin(touchFirst && touchSettings.mode !== 'off');
    if (mode === 'versus') padsMoved();
}
/** The button on the versus card and in the pause menu. */
function swapPads() {
    padOwner.swap();
    padsMoved();
}
/** A controller that is not player 1's (any more) leaves the screen to what player 1 has instead. */
function padsMoved() {
    if (lastDevice === 'pad' && !(padOwner.swapped ? padP2 : hasPadP1)) noteDevice(restingDevice());
    showPadOwner();
}
document.body.classList.toggle('touch-device', touchFirst);
document.body.classList.toggle('touch-ui', lastDevice === 'touch');
// Player 2's keys leave player 1's touch controls alone, and so does a slip onto player 1's keys while a finger is on a
// control. A held key counts once: its repeats must not undo the tap that brings the controls back.
window.addEventListener('keydown', event => { keyboardSeen = true; if (!event.repeat && (!touchPlaysP1() || (!touch.touched && Object.values(keys).includes(event.code)))) noteDevice('key'); });
// A finger anywhere brings the touch controls and their names back, unless they are switched off.
window.addEventListener('pointerdown', event => { if (event.pointerType === 'touch' && touchSettings.mode !== 'off') noteDevice('touch'); }, { capture: true, passive: true });
/** Whose the connected controllers are, for local versus on a touch screen; empty elsewhere and without a controller. */
function controllerNote(): string {
    if (!localVersus() || !(touchScreen || lastDevice === 'touch') || !(hasPadP1 || padP2)) return '';
    const first = padOwner.swapped ? 2 : 1, second = 3 - first;
    return hasPadP1 && padP2 ? `Controllers: first player ${first}, second player ${second}.` : `Controller: player ${hasPadP1 ? first : second}.`;
}
/** The line above a player's buttons in the controller settings. */
function controllerHelp(player: 1 | 2): string {
    if (padsSwapped()) return player === 1 ? 'Player 1 plays every mode, in this match with the second controller. The first one drives the menus.' : 'Player 2 plays in Local versus with these keys or, in this match, the first controller.';
    return player === 1 ? 'Player 1 plays every mode and drives the menus with the first controller.' : 'Player 2 plays in Local versus with these keys or the second controller connected.';
}
/** Shows it on the versus card and in the pause menu, each with the button that changes it. */
function showPadOwner() {
    const note = controllerNote(), button = $('overlay-pads'), label = `${note} Change`;
    versus.controllers(note);
    if (button.hidden === !!note) button.hidden = !note;
    if (note && button.textContent !== label) button.textContent = label;
}
/**
 * The touch controls show while a finger could use them: only over a round in play, and in Automatic only while touch is
 * the last device used. Their pause button stays for whatever else player 1 uses on a phone or tablet, where nothing else
 * on the screen can pause, and over the versus card and the story's scenes, which Escape can pause too.
 */
function updateTouchControls() {
    const playing = running && started && !selection.isOpen && !dialog.open && !story.isOpen && !partnerPicker.isOpen && !feedbackHold;
    const wanted = touchSettings.mode === 'on' || (touchSettings.mode === 'auto' && lastDevice === 'touch');
    const pauseOnly = !wanted || versus.isOpen || !!storyAnimation.active;
    touch.update({
        visible: playing && (!pauseOnly || ((touchFirst || lastDevice === 'touch') && !online)),
        pauseOnly,
        boss: !!storyBoss,
        specialReady: state.fighters[online?.start?.seat ?? 0].pips === 3,
        own: state.fighters[online?.start?.seat ?? 0],
        canPause: !online,
    });
    document.body.classList.toggle('online-match', !!online && !selection.isOpen);
    showPadOwner();
}
{
    const modeSelect = $<HTMLSelectElement>('touch-mode'), size = $<HTMLSelectElement>('touch-size'), opacity = $<HTMLInputElement>('touch-opacity'), mirrored = $<HTMLInputElement>('touch-mirrored');
    const show = () => { modeSelect.value = touchSettings.mode; size.value = touchSettings.size; opacity.value = String(Math.round(touchSettings.opacity * 100)); mirrored.checked = touchSettings.mirrored; };
    const apply = (next: TouchSettings) => {
        if (touchScreen && next.mode === 'off') padOwner.touchOff();
        touchSettings = next;
        saveTouchSettings(controlsStore, next); touch.setSettings(next); show();
        // Switched off, the prompts must not name buttons that are gone; switched on again, a finger is what changed it.
        if (next.mode === 'off' ? lastDevice === 'touch' : touchFirst && lastDevice === 'key') noteDevice(restingDevice());
        $('controls-player-note').textContent = controllerHelp(controlsPlayer);
    };
    modeSelect.onchange = () => apply({ ...touchSettings, mode: modeSelect.value as TouchSettings['mode'] });
    size.onchange = () => apply({ ...touchSettings, size: size.value as TouchSettings['size'] });
    opacity.oninput = () => apply({ ...touchSettings, opacity: Number(opacity.value) / 100 });
    mirrored.onchange = () => apply({ ...touchSettings, mirrored: mirrored.checked });
    $('touch-defaults').onclick = () => apply({ ...TOUCH_DEFAULTS });
    show();
}
// Optional, visible read-only diagnostics for manual QA; never changes combat state.
/**
 * QA URL switches (`?qa` diagnostics with freeze and single-step, `?autoplay`) exist only in the dev server and tests.
 * A production build ignores them: autoplay would let the CPU play a wagered online match, and freezing the loop is
 * no part of the released game.
 */
const QA_URL_FLAGS = import.meta.env.DEV || import.meta.env.MODE === 'test';
const qaPanel = QA_URL_FLAGS && new URLSearchParams(location.search).has('qa') ? document.createElement('pre') : null;
const trainingPanel = document.createElement('pre'), trainingControls = document.createElement('div');
let trainingPlayButton: HTMLButtonElement | null = null;
{
    const controls = trainingControls; controls.id = 'training-controls';
    for (const [label, action] of [['Record P1 route', () => trainingRecorder.record()], ['Stop', () => trainingRecorder.stop()], ['Loop on standing dummy', () => { if(mode==='dummy')trainingRecorder.play(); }]] as const) {
        const button = document.createElement('button'); button.textContent = label; button.onclick = action; if(label==='Loop on standing dummy')trainingPlayButton=button; controls.append(button);
    }
    trainingPanel.id = 'training-readout'; trainingPanel.style.cssText = 'white-space:pre-wrap;font:14px monospace;padding:12px';
    controls.hidden = trainingPanel.hidden = true;
    document.querySelector('#app')!.append(controls, trainingPanel);
}
/** Training tools show only in a practice round (standing or guard dummy) outside story and online. */
const trainingActive = () => training === trainingRecorder && !selection.isOpen && !online && !story.isActive && (mode === 'dummy' || mode === 'guard');

// `?perf`: read-only art-loading status for scripts/perf-baseline.mjs.
if (new URLSearchParams(location.search).has('perf')) (window as unknown as {sprotoAtlasStatus:typeof getPoseAtlasLoadStatus}).sprotoAtlasStatus = getPoseAtlasLoadStatus;
let qaFrozen=false,qaSingleStep=false;
let qaStopAtOutro=()=>{};
const qaEvents:string[]=[];
if(qaPanel){
    const bar=document.createElement('div');bar.style.cssText='display:flex;flex-wrap:wrap;gap:8px;padding:12px';
    const freeze=document.createElement('button'),single=document.createElement('button');
    freeze.textContent='Freeze QA frame';single.textContent='Advance QA frame';
    freeze.onclick=()=>{qaFrozen=!qaFrozen;freeze.textContent=qaFrozen?'Resume QA playback':'Freeze QA frame';accumulator=0;};
    single.onclick=()=>{qaFrozen=true;qaSingleStep=true;freeze.textContent='Resume QA playback';};
    const koLabel=document.createElement('label'),koStop=document.createElement('input');koStop.type='checkbox';
    koLabel.append(koStop,document.createTextNode(' Freeze on KO presentation'));
    qaStopAtOutro=()=>{if(koStop.checked){qaFrozen=true;accumulator=0;freeze.textContent='Resume QA playback';}};
    bar.append(freeze,single,koLabel);document.querySelector('#app')!.append(bar);
    qaPanel.id='qa-status';qaPanel.style.cssText='white-space:pre-wrap;color:#dceafa;background:#13202d;padding:16px;font:12px monospace';document.querySelector('#app')!.append(qaPanel);}
function qaRecord(before:string){
    if(!qaPanel)return;
    const f=state.fighters[0],after=[f.move?.id,f.combo,f.pips,f.hp,state.fighters[1].hp,state.throwState?.phase,state.fighters[1].reaction?.phase].join('|');
    if(before!==after){qaEvents.push(`f${state.frame}: ${f.move?.id??'neutral'} ${f.move?.aim??''} hits=${f.combo} pips=${f.pips} hp=${f.hp}/${state.fighters[1].hp} x=${Math.round(f.x)} y=${Math.round(f.y)} input=${f.input} throw=${state.throwState?.direction??'-'}/${state.throwState?.phase??'-'} reaction2=${state.fighters[1].reaction?.kind??'-'}/${state.fighters[1].reaction?.phase??'-'}`);if(qaEvents.length>48)qaEvents.shift();}
}
// A presentation frame never enters the deterministic combat/replay stream.
// ---- Online duels (src/net/onlineMatch.ts; hub match sproto_duel) ----
/** Overlay button action while an online overlay is up (queue, failure, result). */
let overlayAction: (() => void) | null = null;
let tutorialCleared = -1;
const ONLINE_DELAY_KEY = 'sproto-arena-online-delay';
$<HTMLSelectElement>('online-delay').value = String(onlineInputDelay());
$<HTMLSelectElement>('online-delay').onchange = e => { try { localStorage.setItem(ONLINE_DELAY_KEY, (e.target as HTMLSelectElement).value); } catch { /* not saved */ } };
function onlineInputDelay(): number {
    try { const v = Number(localStorage.getItem(ONLINE_DELAY_KEY)); return v >= 1 && v <= 4 ? v : 2; } catch { return 2; }
}
/** Online cues already played for a match: a result overlay can be drawn twice (KO, then the hub's verdict). */
const onlineCues = new WeakMap<OnlineMatch, Set<UiSoundId>>();
function onlineCue(match: OnlineMatch, id: UiSoundId) {
    const played = onlineCues.get(match) ?? new Set<UiSoundId>();
    onlineCues.set(match, played);
    // Drawn again, it is quiet, and so is the focus that the overlay moves.
    if (played.has(id)) { noteMenuCue(); return; }
    played.add(id); uiCue(id);
}
/** For half a second after a screen has changed nothing is pressed: a double tap must not press what comes next. */
const pressGuard = createPressGuard(window);
/** The browser's own question before a live online fight is closed or reloaded. */
const leaveWarning = createLeaveWarning(onlineUnsettled);
/** Play a friend and the player's record, once the hub says that it knows them (src/onlineMenu.ts). */
const onlineMenu = createOnlineMenu({
    setup: () => selection.getSetup(), choose: next => selection.setSetup(next), canPlay: canPlayFighter,
    enter: plan => void queueOnline({ ...selection.getSetup(), mode: 'online-friend' }, undefined, plan),
    ready: pick => online?.ready(pick), leave: () => { if (online) leaveOnline(online); },
    usesPad: () => lastDevice === 'pad', guard: pressGuard, hubToken: () => hub?.sdk.getSession?.()?.token,
});
/** Friends and parties: a trip into one duel, and the card when the party goes on to another game (src/hub/party.ts). */
const party = createParty({
    dialog: onlineMenu.party, visitId: onlineMenu.visitId, pick: onlineMenu.pick, choose: onlineMenu.choose, noTrip: onlineMenu.resumeRoom,
    doing: () => {
        if (onlineUnsettled()) return 'online';
        if (fightsLoading || story.isLaunching || feedback.isOpen()) return 'loading';
        if (online || (started && !resultShowing())) return 'fight';
        return selection.isOpen && !partnerPicker.isOpen && !document.querySelector('dialog[open]') ? 'title' : 'menu';
    },
    pause: () => { if (running) pause(); },
    clear: () => {
        document.querySelectorAll<HTMLDialogElement>('#record-dialog[open],#items-dialog[open]').forEach(open => open.close());
        goToMainMenu();
        return selection.isOpen;
    },
    cardPlace: () => {
        if (partnerPicker.isOpen || feedback.isOpen() || fightsLoading || story.isLaunching || onlineUnsettled() || document.querySelector('dialog[open]:not(#journey-dialog)')) return null;
        if (story.isOpen) return story.isResting ? 'story' : null;
        return selection.isOpen ? 'select' : !running && !$('overlay').hidden ? 'overlay' : null;
    },
    goToHub, hold: () => pressGuard.hold(),
});
void hubLink.then(link => { onlineMenu.connect(); void party.arrive(link); });
/** How long Rematch waits for the other player: friends may talk about it first. */
const REMATCH_WAIT_MS = 30000, FRIEND_REMATCH_WAIT_MS = 120000;
/** Ranked duels, once the hub says that they are on for this player (src/rankedMenu.ts). */
const ranked = createRankedMenu({
    setup: () => selection.getSetup(), choose: next => selection.setSetup(next), search: searchRanked,
    signIn: signInToHub, signInText: () => hub?.signInText ?? 'Sign in',
    usesPad: () => lastDevice === 'pad', guard: pressGuard, hubToken: () => hub?.sdk.getSession?.()?.token,
});
void hubLink.then(() => ranked.connect());
function searchRanked() { if (online) leaveOnline(online); void queueOnline({ ...selection.getSetup(), mode: 'online-ranked' }); }
/** A ranked search or duel that ended without a result: why, and the way on. */
function showRankedTrouble(match: OnlineMatch, reason = '') {
    // Out of the middle of a fight: a press that was meant for it must not press the button.
    if (match.start) pressGuard.hold();
    // This page lost a duel that goes on without it. The hub decides it like any other that is left.
    if ((match.start || match.missedStart) && !match.outcome && reason !== 'desync') { showOnlineOverlay('Connection lost', 'The hub connection dropped before the result arrived. ' + (match.confirmedKo ? 'The hub settles the duel from what both players did.' : 'The hub settles the duel without this page: being away for more than 10 seconds usually counts as a loss.') + ' Ranked in the online menu shows your rating.', 'Back to fighter select', 'RANKED DUEL', returnToSelection); return; }
    const { copy, button, way } = ranked.trouble(reason, match.outcome);
    showOnlineOverlay(match.outcome || match.start ? 'No result' : reason === 'lost_duel' ? 'Connection lost' : 'No ranked duel', copy, button, 'RANKED DUEL', way === 'sign-in' ? signInToHub : way === 'menu' ? returnToSelection : searchRanked);
}
/** Look for an opponent, or for the last one again (`rematchOf`), or go into a friend's `room`. */
async function queueOnline(setup: SelectionSetup, rematchOf?: string, room?: RoomPlan) {
    // A local fight still loading must not land on top of the online match, and Restart is for local rounds.
    leaveGeneration++; story.leaveStory(); $('reset').hidden = true;
    storyAnimation.clear();storyBoss=null;storyBossArt=null;bossStarts.length=0;confirmedKoInfo=null;
    // The last fight's result is over: left in place, it would hide every notice below, and a cancelled search would seem to go on.
    presentation = createRoundPresentation();
    if (online) { await online.leave(); online = null; }
    const wager = setup.mode === 'online-wager', friends = setup.mode === 'online-friend';
    const match = new OnlineMatch({
        noHubText: NO_HUB_TEXT,
        hubToken: hub?.sdk.getSession?.()?.token,
        onPhase: (phase, detail) => {
            if (match !== online) return;
            leaveWarning.update();
            // A room that ends before its fight: the dialog over the fighter select says why.
            if (room && !match.start) { if (phase === 'failed') { leaveOnline(match); onlineMenu.roomEnded(detail, match.outcome?.seat); } return; }
            if (phase === 'queued' && match.ranked) { showOnlineOverlay('Finding a ranked opponent…', 'You get the next player who is waiting. Pick “Main menu” to stop searching.', 'Searching…', 'RANKED DUEL', null); return; }
            if (match.missedStart && phase === 'starting') { showOnlineOverlay('Opponent found!', MISSED_DUEL, 'Waiting…', 'RANKED DUEL', null); return; }
            if (phase === 'queued' && rematchOf) {
                showOnlineOverlay('Rematch requested', `Waiting for your ${friends ? 'friend' : 'opponent'} to choose Rematch too…${friends ? ' That can take up to 2 minutes.' : ''}`, 'Waiting…', 'ONLINE', null);
                setTimeout(() => {
                    if (match !== online || match.phase !== 'queued') return;
                    void match.leave(); online = null;
                    if (friends) showOnlineOverlay('No rematch', 'Your friend didn’t choose Rematch.', 'Play a friend again', 'ONLINE', () => { returnToSelection(); onlineMenu.openFriends(); });
                    else showOnlineOverlay('No rematch', 'Your opponent didn’t choose Rematch.', 'Find another opponent', 'ONLINE', () => void queueOnline(setup));
                }, friends ? FRIEND_REMATCH_WAIT_MS : REMATCH_WAIT_MS);
            }
            else if (phase === 'queued') showOnlineOverlay('Finding an opponent…', [wager ? 'Both players stake 10 Tickets; the winner takes 20. The hub verifies the result before paying.' : 'Looking for another player. Pick “Main menu” to stop searching.', onlineTitleNote(hub)].join(' ').trim(), 'Searching…', 'ONLINE', null);
            if (phase === 'failed') onlineCue(match, 'ui_connection_lost');
            // The hub settles a match it started, so a win may count that this page never hears of.
            if (phase === 'failed' && match.start && !match.outcome) announceTitle(match);
            if (match.ranked && phase === 'failed' && detail !== 'fighter_locked') { showRankedTrouble(match, detail); return; }
            if (phase === 'failed' && detail === 'fighter_locked' && !match.start) showDuelLock(setup.fighter, wager, match.ranked);
            else if (phase === 'failed' && presentation.phase !== 'result') showOnlineOverlay('Online match unavailable', onlineFailureText(detail) + (match.start?.wager && !match.outcome ? ' The hub settles a wagered match it started without you: one that is left counts as a forfeit.' : ''), 'Back to fighter select', 'ONLINE', returnToSelection);
            // After the KO, still waiting for the verdict: "Waiting for the hub" would never change.
            else if (phase === 'failed' && match.start && !match.outcome) showOnlineOverlay('Connection lost', `The hub connection dropped before the result arrived. The hub settles this match from its own simulation${match.start.wager ? ' and pays or refunds the stakes there' : ''}.`, 'Back to fighter select', match.start.wager ? 'ONLINE / 10-TICKET WAGER' : 'ONLINE VERSUS', returnToSelection);
        },
        onStart: start => {
            if (match !== online) return;
            // The room's dialog was open until now, and Ready may be pressed twice.
            if (room) { onlineMenu.roomStarted(); selection.hide(); $('fight-view').hidden = false; }
            void beginOnline(match, start.fighters as [FighterId, FighterId], start.stage, !!start.wager);
        },
        onEvent: event => {
            if (match !== online) return;
            // A K.O. both inputs confirm: the announcer and the music director hear it through the snapshot.
            if (event.kind === 'ko') { confirmedKoInfo = { winner: event.winner, byTime: event.byTime, confirmed: true }; audio.playId('sfx_ko_impact', { legacy: 'ko' }); return; }
            if (event.kind !== 'move') return;
            const f = state.fighters[event.slot];
            if (f?.id === 'michael' && (event.move === 'bolt' || event.move === 'special')) playRetainCallout();
        },
        onOutcome: outcome => {
            if (match !== online) return;
            announceTitle(match); party.fightOver();
            // A forfeit, or a refund for a match nobody finished (timeout, both_left), comes without a KO: end the round
            // now. A verified KO or draw waits for this side's own outro, which the same inputs are about to reach.
            if (presentation.phase !== 'result' && outcome.status !== 'cancelled' && outcome.reason !== 'verified' && outcome.reason !== 'draw') { showOnlineResult(); return; }
            if (presentation.phase === 'result') showOnlineResult();
        },
        // Only the words change: the screen, its button and the focus stay as they are.
        onRating: () => { if (match === online && match.outcome) $('overlay-copy').textContent = ranked.result(match.outcome, match.start?.seat ?? null).copy; },
    }, onlineInputDelay());
    online = match; match.friends = friends; match.ranked = setup.mode === 'online-ranked';
    if (room) { await match.enterRoom(room); return; }
    selection.hide(); $('fight-view').hidden = false;
    showOnlineOverlay('Connecting to the hub…', '', 'Connecting…', 'ONLINE', null);
    if (match.ranked) { await match.queueRanked({ fighter: setup.fighter, stage: setup.stage, gate: ranked.gate }); return; }
    await match.queue({ wager, fighter: setup.fighter, stage: setup.stage, rematchOf });
}
/** The match is over, or its connection is: name the title the hub's server may have given for it. A ranked duel gives none. */
function announceTitle(match: OnlineMatch) {
    if (hub && match.start && !match.ranked) void announceOnlineWin(hub, match.outcome, match.start.seat, hubToast);
}
function leaveOnline(match: OnlineMatch) {
    // Between the K.O. and the hub's verdict: this page will not hear it any more, and a win counts all the same.
    if (match.confirmedKo && !match.outcome) announceTitle(match);
    if (match.start && !match.outcome) onlineMenu.fightLeft();
    party.fightOver();
    void match.leave(); online = null; stopHiddenClock(); leaveWarning.update();
}
/** The hub refused a fighter its player has not unlocked. Say whose and what to do; the button leads to the fighter select, where the advice stays readable. */
function showDuelLock(fighter: FighterId, wager: boolean, isRanked: boolean) {
    const notice = duelLockNotice(fighter, hubRelics, wager), mine = notice.whose === 'mine';
    showOnlineOverlay(notice.title, notice.copy, mine ? 'Choose another fighter' : 'Back to fighter select', wager ? 'ONLINE / 10-TICKET WAGER' : isRanked ? 'RANKED DUEL' : 'ONLINE', () => {
        returnToSelection();
        if (mine) $('choose-player').click();
        $('selection-announcement').textContent = notice.copy;
    });
}
function onlineFailureText(reason?: string) {
    const known: Record<string, string> = {
        insufficient_tickets: 'One player has fewer than 10 Tickets. Story bosses pay Tickets.',
        pair_limit: 'You two have played 5 wagered matches today. Try another opponent or play unwagered.',
        daily_wager_cap: 'Daily wager winnings limit reached. Unwagered online play is still open.',
        sim_mismatch: 'Online play is updating. Try again in a few minutes.',
        join_timeout: 'The other player didn’t join in time.',
        match_over: 'The match was already over when this page joined it.',
        wager_guest: 'Wagers need a signed-in hub account on both sides. Unwagered online play is open to guests.',
        stakes_disabled: 'Wagered matches are switched off on the hub right now. Unwagered online play is still open.',
        hold_failed: 'The hub could not hold the stakes, so the match did not start. No Tickets were taken.',
        server_shutdown: 'The hub restarted before the match finished. Any stakes held for it are refunded.',
        server_error: 'The hub hit an error and ended the match. Any stakes held for it are refunded.',
        desync: 'The two screens fell out of sync, so the hub cancelled the match. Any stakes held for it are refunded.',
        input_mismatch: 'The hub’s record of the inputs differs from what one screen showed, so the match was cancelled. Any stakes held for it are refunded.',
        flood: 'The hub stopped the match: one connection sent far too many messages.',
    };
    return known[reason ?? ''] ?? roomText(reason) ?? reason ?? 'Could not reach the hub.';
}
function showOnlineOverlay(title: string, copy: string, button: string, kicker: string, action: (() => void) | null) {
    // Before the overlay gives the button the focus: one that cannot be pressed does not take it.
    ($('start') as HTMLButtonElement).disabled = !action;
    showOverlay(title, copy, button, kicker);
    overlayAction = action;
}
/** The longest a loaded player waits for the opponent's READY. Below the hub's 10 s input-stall forfeit. */
const ONLINE_READY_TIMEOUT_MS = 6000;
/** The shortest the versus card shows before an online round starts. */
const ONLINE_VERSUS_MS = 2500;
/** The same for a rated duel, whose card has numbers to read. A duel without a rating keeps the short one: there the hub waits 10 s for a page that loads slowly, not 30 s. */
const RATED_VERSUS_MS = 4500;
async function beginOnline(match: OnlineMatch, fighters: [FighterId, FighterId], stageId: string, wager: boolean) {
    const stage = (STAGES.some(s => s.id === stageId) ? stageId : 'ranch') as StageId;
    const terms = match.ranked ? readTerms(match.start?.ranked) : null, worth = match.ranked ? termsText(terms) : undefined;
    showOnlineOverlay('Opponent found!', [worth, 'Loading fighters…'].filter(Boolean).join(' '), 'Loading…', match.ranked ? 'RANKED DUEL' : 'ONLINE', null);
    onlineCue(match, 'ui_match_found');
    // Starts on the hub's START, while WebRTC is still gathering candidates.
    audio.prepareFighters(fighters); audio.prepareBed(fightBedForZone(stageZone(stage)));
    await Promise.all([
        loadStageArt([stage]),ensurePoseAtlases(fighters,{pin:true}).catch(()=>undefined),
        ensurePowerArt(fighters.map(id=>COMBAT_STYLES[id].projectile.shape)).catch(()=>undefined),
    ]);
    // The duel can end while the art loads. Its result is on the screen by then, and stays there.
    if (match !== online || !match.session || match.phase !== 'starting') return;
    chosen = fighters[0]; opponent = fighters[1]; mode = 'versus';
    matchTesting = false; matchGodMode = false; confirmedKoInfo = null;
    updateStage(stage);
    state = match.session.state;
    matchDepthOptions = null; depthRoundStarts.length = 0;
    presentation = createRoundPresentation();
    countdown.hide();
    versus.show(chosen, opponent, worth, match.ranked);
    frames.length = 0; qaEvents.length = 0; accumulator = 0; held.clear(); queued = 0; queued2 = 0;
    overlayAction = null; ($('start') as HTMLButtonElement).disabled = false;
    $('mode-label').textContent = match.ranked ? 'RANKED DUEL' : wager ? 'ONLINE / 10-TICKET WAGER' : 'ONLINE VERSUS';
    started = true; running = true;
    versus.suspend(false); countdown.suspend(false);
    $('overlay').hidden = true;
    canvas.focus();
    // Both players start together: once both have loaded (READY barrier, or the timeout for an
    // opponent that never says so) and the card has shown for a moment, skip it instead of waiting for Enter.
    const shown = performance.now();
    match.markReady();
    void match.peerReadyWithin(ONLINE_READY_TIMEOUT_MS).then(() => {
        setTimeout(() => { if (match === online && versus.isOpen) versus.skip(); }, Math.max(0, (terms?.rated ? RATED_VERSUS_MS : ONLINE_VERSUS_MS) - (performance.now() - shown)));
    });
    if (document.hidden) startHiddenClock();
}
/** One online fight frame: the rollback session owns the state; the outro waits for a KO both inputs confirm. */
/** QA: `?autoplay` lets the built-in CPU play the local side of an online match (soak and end-to-end tests). */
const qaAutoplay = QA_URL_FLAGS && new URLSearchParams(location.search).has('autoplay');
function advanceOnlineFrame(input: number) {
    if (!online) return;
    if (qaAutoplay && online.start) input = cpuInput(state, online.start.seat);
    online.play();
    online.tick(input);
    if (online.confirmedKo && state.winner !== null && presentation.phase === 'fight') {
        const losers = state.fighters.filter((_, i) => state.winner === 2 || i !== state.winner);
        const fromFloor = losers.every(f => f.reaction?.kind === 'knockdown' && f.reaction.phase === 'down');
        beginRoundOutro(presentation, state.winner as 0 | 1 | 2, fromFloor);
        held.clear(); queued = 0; queued2 = 0;
    }
}
function onlineOutcomeText(outcome: DuelOutcome, seat: number) {
    if (outcome.status === 'cancelled') return onlineFailureText(outcome.reason);
    const won = outcome.winnerSeat === seat;
    if (outcome.status === 'refunded') return outcome.reason === 'time_up' ? `Time up with even health: no winner.${outcome.wager ? ' Stakes refunded.' : ''}` : outcome.wager ? `Stakes refunded (${outcome.reason.replace(/_/g, ' ')}).` : 'No winner recorded.';
    // The stake the hub settled, not a constant here (the hub's STAKE is 10 today).
    const stake = typeof outcome.stake === 'number' && Number.isFinite(outcome.stake) && outcome.stake > 0 ? outcome.stake : null;
    const tickets = !outcome.wager ? '' : stake === null ? ' The hub settled the wager.' : won ? ` +${stake} Tickets (${stake * 2}-Ticket pot).` : ` −${stake} Tickets.`;
    const how = outcome.reason === 'forfeit' ? (won ? 'Your opponent forfeited.' : 'You forfeited.')
        : outcome.reason === 'time_up' ? 'Time up: the hub decided on remaining health.' : 'The hub verified the result.';
    return how + tickets;
}
function showOnlineResult() {
    const match = online;
    // Without a START there is a result only for a ranked duel that began while the connection was broken.
    if (!match || !match.start && !(match.ranked && match.outcome)) return;
    const seat = match.start?.seat ?? null, outcome = match.outcome;
    const winnerSeat = outcome?.status === 'settled' ? outcome.winnerSeat : state.winner;
    running = false; started = false;
    // A forfeit or a cancelled match is a dropped connection; a played-out result counts up.
    onlineCue(match, outcome?.status === 'cancelled' || outcome?.reason === 'forfeit' ? 'ui_connection_lost' : 'ui_result_tally');
    if (match.ranked) {
        const { title, copy } = outcome?.status === 'cancelled' ? { title: 'No result', copy: ranked.trouble(outcome.reason, outcome).copy }
            : outcome ? ranked.result(outcome, seat) : { title: winnerSeat === 2 ? 'Double knockout.' : winnerSeat === seat ? 'You win.' : 'You lose.', copy: 'Waiting for the hub to confirm the result…' };
        showOnlineOverlay(title, copy, 'Next opponent', 'RANKED DUEL', outcome ? searchRanked : null);
        pressGuard.hold();
        onlineMenu.fightEnded(false);
        return;
    }
    // Going on before the hub's verdict would leave the match, and that forfeits it: the button waits.
    const title = winnerSeat === 2 ? 'Double knockout.' : winnerSeat === seat ? 'You win.' : winnerSeat === null || winnerSeat === undefined ? 'Match over.' : 'You lose.';
    showOnlineOverlay(title, outcome ? onlineOutcomeText(outcome, seat!) : 'Waiting for the hub to confirm the result…', 'Rematch', match.start!.wager ? 'ONLINE / 10-TICKET WAGER' : 'ONLINE VERSUS', outcome && (() => {
        leaveOnline(match);
        void queueOnline({ ...selection.getSetup(), mode: match.start?.wager ? 'online-wager' : match.friends ? 'online-friend' : 'online' }, match.matchId ?? undefined);
    }));
    // Also when it is drawn again with the verdict: only then can the button be pressed.
    pressGuard.hold();
    onlineMenu.fightEnded(match.friends);
}
let onlineStatusAt = 0;
function updateOnlineStatus() {
    const now = performance.now();
    if (!online || now - onlineStatusAt < 500) return;
    onlineStatusAt = now;
    const s = online.status();
    $('device').textContent = online.phase === 'playing'
        ? `${s.link === 'direct' ? 'DIRECT' : 'RELAYED'} · ${s.pingMs === null ? '…' : Math.round(s.pingMs) + ' MS'} · ROLLBACK ${s.rollback}${s.reconnecting ? ' · RECONNECTING' : s.stalled ? ' · WAITING' : ''}`
        : 'ONLINE';
}
function startHiddenClock() {
    if (hiddenClock || typeof Worker === 'undefined') return;
    const source = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16);'], { type: 'text/javascript' }));
    hiddenClock = new Worker(source);
    // Hidden-tab steps run under the crash guard too: a throw is counted, never left uncaught.
    hiddenClock.onmessage = () => { if (document.hidden && online) crashGuard.runFrame(() => frameJudged(stepTo(performance.now()))); };
}
function stopHiddenClock() { hiddenClock?.terminate(); hiddenClock = null; }

/** Player 2's bindings minus any key player 1 has remapped onto (player 1 wins). */
function withoutP1Keys(bindings: Readonly<Record<Action, string>>): Record<Action, string> {
    const p1 = new Set(Object.values(keys));
    return Object.fromEntries(Object.entries(bindings).map(([a, code]) => [a, p1.has(code) ? '' : code])) as Record<Action, string>;
}
/** Advance one frame. `p2Input` is player 2's input in local versus; otherwise the CPU plays slot 2. */
function advanceRoundFrame(input: number, p2Input?: number) {
    if(versus.advance())return;
    function enterBoss(form:BossForm){
        storyBoss=startStoryBoss(state,form);
        bossStarts.push({frame:state.frame,form});
        held.clear();queued=0;queued2=0;padNeedsRelease=true;
        Object.assign(presentation,{phase:'fight',frame:0,winner:null,fromFloor:false});
    }
    if(storyAnimation.blackingOut){
        if(storyAnimation.advanceBlackout()){
            if(storyAnimation.bossForm==='vmu')enterBoss('vmu');
            else storyAnimation.start('boss');
        }
        return;
    }
    storyAnimation.advanceBossReveal();
    const scene=storyAnimation.active;
    if(scene){
        if(storyAnimation.advance())return;
        held.clear();queued=0;queued2=0;padNeedsRelease=true;
        if(scene==='intro'){
            advanceRoundPresentation(presentation,true);countdown.show();return;
        }
        if(scene==='boss'||scene==='mecha'){
            enterBoss(scene==='mecha'?'mecha':storyAnimation.bossForm!);
            return;
        }
        reportRound();story.onRoundEnd(state.winner!);return;
    }
    if(countdown.advance()){
        // Entrances remain visible during the countdown; combat and replay wait.
        advanceRoundPresentation(presentation);
        return;
    }
    if (presentation.phase === 'intro') {
        advanceRoundPresentation(presentation, input !== 0);
        if ((presentation as RoundPresentation).phase !== 'fight') return;
        // A skip preserves this exact input for the first combat step.
    }
    if (online && presentation.phase !== 'fight') online.linger();
    if (presentation.phase === 'outro') {
        advanceRoundPresentation(presentation);
        if ((presentation as RoundPresentation).phase !== 'result') return;
        if (online) { showOnlineResult(); return; }
        if (nextMatchRound(state)) {
            depthRoundStarts.push(state.frame);
            presentation = createRoundPresentation();
            countdown.hide(); versus.show(state.fighters[0].id, state.fighters[1].id, typeof storyQuote==='function'?storyQuote(state.fighters[1].id):undefined);
            // As at the first card: what is still held from the last round has to be let go before it counts here.
            for (const code of held) blockedKeys.add(code);
            held.clear(); queued = 0; queued2 = 0; padNeedsRelease = true;
            return;
        }
        if(state.winner===0&&((!storyBoss&&storyAnimation.start('boss'))||storyAnimation.start('outro')))return;
        reportRound();
        if (story.onRoundEnd(state.winner!)) return;
        if (mode === 'versus') {
            const rounds = state.matchDepth?.rounds ? state.matchDepth.wins : null;
            const victor = rounds ? (rounds[0] === rounds[1] ? 2 : rounds[0] > rounds[1] ? 0 : 1) : state.winner!;
            if (typeof uiCue === 'function') uiCue('ui_result_tally');
            showOverlay(victor === 2 ? (rounds ? 'MATCH DRAWN' : 'DOUBLE K.O.') : `PLAYER ${victor + 1} WINS`, `${rounds ? `Rounds ${rounds[0]}–${rounds[1]}. ` : ''}Best combos: P1 ${state.fighters[0].best} hits, P2 ${state.fighters[1].best} hits.`, 'Rematch', rounds ? 'LOCAL VERSUS / BEST OF 3' : 'LOCAL VERSUS');
            return;
        }
        // Best of 3 reports the match, not its last round: who took more rounds, and the score.
        const series = state.matchDepth?.rounds ? state.matchDepth.wins : null;
        const result = series ? (series[0] === series[1] ? 2 : series[0] > series[1] ? 0 : 1) : state.winner;
        const won = result === 0, drawn = result === 2;
        const score = series ? `Rounds ${series[0]}–${series[1]}. ` : '';
        const aside = typeof dialogueJournal === 'undefined' || typeof menuLine !== 'function' ? null : (mode === 'dummy' || mode === 'guard') && dialogueJournal.mark('practice') ? menuLine('practice') : mode === 'cpu' && won && dialogueJournal.mark('cpu') ? menuLine('cpu') : null;
        if (typeof uiCue === 'function') uiCue('ui_result_tally');
        showOverlay(drawn ? (series ? 'MATCH DRAWN' : 'DOUBLE K.O.') : won ? 'YOU WIN' : 'YOU LOSE', `${score}${drawn ? 'Nobody left standing.' : won ? 'You found your flow.' : 'Run it back.'} Best combo: ${state.fighters[0].best} hits. ${won ? 'Keep exploring your routes.' : `Hold away or ${controlPrompt('block')} to block, and punish the recovery.`}${aside ? ' ' + aside.text : ''}`, 'Fight again', series ? 'MATCH COMPLETE / BEST OF 3' : 'ROUND COMPLETE');
        return;
    }
    if (presentation.phase !== 'fight') return;
    if (online) { advanceOnlineFrame(input); return; }
    const pair: [number, number] = [input, storyBoss?0:p2Input ?? cpuInput(state,1,matchCpuSkill)];
    if (training && !story.isActive && !online && (mode === 'dummy' || mode === 'guard')) {
        if(mode==='guard' && training.playing)training.stop();
        pair[1] = training.input(state, pair[0], pair[1]);
    }
    frames.push(pair);
    const qaBefore = qaPanel ? [state.fighters[0].move?.id,state.fighters[0].combo,state.fighters[0].pips,state.fighters[0].hp,state.fighters[1].hp,state.throwState?.phase,state.fighters[1].reaction?.phase].join('|') : '';
    const previousMoves=state.fighters.map(f=>f.move);
    if(storyBoss)stepStoryBoss(state,storyBoss,input);
    else step(state, pair);
    for(const [i,f] of state.fighters.entries())if(f.id==='michael'&&f.move!==previousMoves[i]&&(f.move?.id==='bolt'||f.move?.id==='special'))playRetainCallout();
    qaRecord(qaBefore);
    if (state.winner !== null) {
        const nextPhase=state.winner===0&&storyAnimation.bossForm?
            (!storyBoss?'boss':storyBoss.form==='giant'?'mecha':null):null;
        // Saved at the KO, before any closing scene: a reload or Main menu during the scenes keeps the win.
        if(!nextPhase&&story.finishMatch(state.winner)&&state.winner===0)reportRound();
        const losers = state.fighters.filter((_, i) => state.winner === 2 || i !== state.winner);
        const fromFloor = losers.every(f => f.reaction?.kind === 'knockdown' && f.reaction.phase === 'down');
        beginRoundOutro(presentation, state.winner as 0 | 1 | 2, fromFloor);
        if(state.winner===0){
            if(nextPhase==='boss'){storyAnimation.startBossBlackout();if(typeof audio!=='undefined')audio.playId('sfx_boss_blackout');}
            else if(nextPhase&&storyAnimation.start(nextPhase))
                presentation.phase='result';
            else if(!nextPhase&&(storyAnimation.replaceDefeat||storyBoss)){
                const playOutro=()=>{if(storyAnimation.start('outro'))presentation.phase='result';};
                if(!story.beforeBossOutro(storyBoss?.form,playOutro))playOutro();
            }
        }
        qaStopAtOutro();
        held.clear(); queued = 0;queued2=0;
    }
}
/** Advance the simulation by the real time since the last call. Shared by the frame loop and the hidden-tab clock. */
/**
 * Runs the fixed steps that are due and returns how many ran, or null when combat is idle (paused,
 * a menu or dialog open, QA frozen), so the crash guard can tell "no step was due" from "idle".
 */
function stepTo(now: number): number | null {
    const elapsed = Math.min((now - lastTime) / 1000, .1);
    lastTime = now;
    // Keep KO icon rotation alive on the result screen without advancing combat.
    visualFrame += qaFrozen ? (qaSingleStep ? 1 : 0) : elapsed * 60;
    // While the feedback window holds a local match, the controller must not resume or steer it.
    const pad = feedbackHold ? 0 : pollPad();
    if (running && !selection.isOpen && (online || (!dialog.open && !story.isOpen && !partnerPicker.isOpen)) && (!qaFrozen||qaSingleStep)) {
        accumulator = qaSingleStep?1/60:accumulator+elapsed*(koSlow>0&&!online?KO_SLOW_RATE:1);
        qaSingleStep=false;
        let steps = 0;
        while (accumulator >= 1 / 60) {
            // Boss forms reuse the fight buttons and keys for their own actions (see bossFightInput).
            // Taken once per step, so a tap shorter than a frame still counts. `typeof` so a harness can run this without the touch controls.
            const fingers = typeof touch === 'undefined' ? 0 : touch.take();
            const swapped = padsSwapped(), second = mode === 'versus' ? padMask(padP2, swapped ? padKeys : padKeys2) : 0;
            const pressed = (swapped ? second : pad) | fingers;
            let input = (storyBoss ? bossFightInput(pressed) : pressed) | queued;
            let p2 = mode === 'versus' ? (swapped ? pad : second) | queued2 | keyboardMask(held, withoutP1Keys(keys2)) : undefined;
            queued = 0;queued2=0;
            if(storyBoss){
                for(const code of held)input|=bossKeyInput(code,keys);
            }else{
                for(const a of Object.keys(A) as Action[])
                    if(held.has(keys[a]))input|=A[a];
            }
            // A double-tap of left or right dashes; boss forms read the same Dash bit.
            input = doubleTapP1.apply(input);
            if (p2 !== undefined) p2 = doubleTapP2.apply(p2);
            accumulator -= 1 / 60;
            advanceRoundFrame(input, p2);
            steps++;
            // The final hit plays slowly for a moment; a new round (everyone standing again) re-arms it.
            const downed = !storyBoss && state.fighters.some(f => f.hp <= 0);
            if (koSlow > 0) koSlow--;
            if (downed && !koSeen) koSlow = KO_SLOW_FRAMES;
            koSeen = downed;
            if (!running || (presentation.phase === 'result'&&!storyAnimation.active)) break;
        }
        return steps;
    }
    // The result can show before the hub has this side's last inputs: keep both streams flowing until its verdict (E10).
    if (online && presentation.phase === 'result' && !online.outcome) {
        accumulator += elapsed;
        while (accumulator >= 1 / 60) { accumulator -= 1 / 60; online.linger(); }
    }
    return null;
}
/**
 * Whether the crash guard counts a frame as good: only when a step ran cleanly or combat is idle.
 * At 120/144 Hz many frames run no step; counting those as good would let a step that throws
 * every time it runs reset the streak forever and never show the panel.
 */
function frameJudged(steps: number | null): boolean { return steps === null || steps > 0; }
/** One rendered frame. The loop below runs it through the crash guard (crash.ts). */
function frameTick(now: number): boolean {
    const steps = stepTo(now);
    updateAudio();
    if (story.isActive && presentation.phase === 'fight' && !storyAnimation.active && !storyBoss && state.frame >= 45) {
        const snap = story.snapshot();
        const barkKey = snap.encounter ? `${snap.encounter.id}:${snap.wave}` : '';
        if (barkKey && barkShown !== barkKey) {
            barkShown = barkKey;
            fightCaption.show(fightBark(snap.encounter!.id, snap.wave, snap.encounter!.stage, state.fighters[0].id), barkKey);
        }
    } else if (!story.isActive && barkShown) {
        barkShown = '';
        fightCaption.reset();
    }
    if(selection.isOpen){const picked=selection.getSetup();updateFooter(picked.rules==='bo3'&&(picked.mode==='cpu'||picked.mode==='versus'));}
    else updateFooter(!!state.matchDepth);
    trackFeedbackEvents();
    offerAccountPrompt();
    party.frame();
    sceneSkip.hidden=!storyAnimation.active;sceneSkip.disabled=!running||dialog.open||story.isOpen;
    const bossAge=storyBoss?state.frame-storyBoss.startFrame:0;
    const recovery=storyBoss&&storyBoss.entryHp<1000&&state.winner===null&&bossAge<54
        ?{from:storyBoss.entryHp,progress:Math.min(1,bossAge/42)}:undefined;
    const bossScene=storyAnimation.active==='boss'||storyAnimation.active==='mecha';
    // Show the player at the boss spawn before the cinematic; the regular round replay stays intact.
    const displayState:CombatState=bossScene?{
        ...state,fighters:[storyBossPlayerPose(state.fighters[0]),state.fighters[1]],
        effects:[],projectiles:[],freeze:0,throwState:null,
    }:state;
    const displayPresentation=bossScene?undefined:presentation;
    // Everything below is drawn in 1280 x 720 coordinates, whatever size the graphics level gives the canvas.
    graphics.frame(now, selection.isOpen ? 'menu' : running && presentation.phase === 'fight' && !versus.isOpen ? 'fight' : null);
    if(!selection.isOpen&&storyAnimation.blackingOut){
        ctx.fillStyle='#000';
        ctx.fillRect(0,0,VIEW_WIDTH,VIEW_HEIGHT);
    }else if(!selection.isOpen) render(ctx,displayState,displayPresentation,visualFrame,
        (c,x,y,facing)=>{
            const boss=storyBoss,art=storyBossArt;
            if(!storyAnimation.active&&boss&&art){
                return drawMovingStoryBoss(c,state,boss,()=>drawStoryBossPose(c,state,boss,art)
                    ||storyAnimation.draw(c,x,y,facing,boss.form));
            }
            return storyAnimation.draw(c,x,y,facing,boss?.form);
        },
        // On a controller the fixed boss keys (X shield, C beam, V ball) would name the wrong buttons: X fires the beam there.
        // The touch buttons are labelled Shield, Beam and Ball themselves.
        storyBoss&&storyBossArt?(c)=>drawStoryBossAttacks(c,state,storyBoss!,storyBossArt!,lastDevice==='pad'?{shield:padButtonName(padKeys.heavy),beam:padButtonName(padKeys.light),ball:padButtonName(padKeys.medium)}:lastDevice==='touch'?{shield:'',beam:'',ball:''}:undefined):undefined,
        storyBoss?storyBossTitle(storyBoss.form):undefined,storyAnimation.portalPull(),recovery,
        nameplateAt(localNameplate,online?.start));
    if(!selection.isOpen&&storyAnimation.bossRevealOpacity>0){
        const opacity=storyAnimation.bossRevealOpacity;
        const x=VIEW_WIDTH/2,y=VIEW_HEIGHT*.62;
        const reveal=ctx.createRadialGradient(x,y,0,x,y,Math.hypot(x,y));
        reveal.addColorStop(0,`rgba(0,0,0,${opacity**1.65})`);
        reveal.addColorStop(.58,`rgba(0,0,0,${opacity})`);
        reveal.addColorStop(1,`rgba(0,0,0,${opacity**.65})`);
        ctx.save();ctx.fillStyle=reveal;
        ctx.fillRect(0,0,VIEW_WIDTH,VIEW_HEIGHT);
        ctx.restore();
    }
    const showTraining = trainingActive();
    trainingControls.hidden = trainingPanel.hidden = !showTraining;
    if (showTraining) drawTrainingGeometry(ctx, state);
    if (training === tutorialCoach && started && !selection.isOpen && !online && !story.isActive) {
        const lesson = tutorialCoach.view(controlPrompt);
        drawTutorial(ctx, lesson, largeText());
        if (lesson.cleared === 1 && tutorialCleared !== lesson.index) { tutorialCleared = lesson.index; audio.play('charge'); }
        if (lesson.cleared === 0) tutorialCleared = -1;
        if (lesson.complete && running) {
            showOverlay('TUTORIAL COMPLETE', 'Block, chain into a finisher, throw and tech, dash cancel, jump cancel, quick rise and Team Special: that is the whole toolkit. The pause menu lists every move.', 'Run it again', 'TUTORIAL');
            audio.play('win');
            overlayAction = () => { overlayAction = null; tutorialCoach.begin(); restart(); start(); };
        }
    }
    updateTouchControls();
    if (online) updateOnlineStatus();
    if(trainingPlayButton)trainingPlayButton.disabled = mode!=='dummy' || story.isActive || !!online;
    if (showTraining) trainingPanel.textContent = 'TRAINING · looping requires Standing dummy\nGreen: hurtbox · red: active hitbox · blue: projectile · gray: strike invulnerability\n' + trainingReadout(state) + `\nRecording ${trainingRecorder.recording ? 'ON' : 'off'} · ${trainingRecorder.frames.length} frames · playback ${trainingRecorder.playing ? 'ON' : 'off'}`;
    if(qaPanel)qaPanel.textContent=`MANUAL QA · frame ${state.frame} · ${qaFrozen?'QA frozen':running?'running':'paused'}\n`+state.fighters.map((f,i)=>`P${i+1} ${f.id}: x=${f.x.toFixed(1)} y=${f.y.toFixed(1)} vx=${f.vx.toFixed(2)} vy=${f.vy.toFixed(2)} ${f.move?.id??'neutral'} t=${f.move?.t??0} input=${f.input} hp=${f.hp} combo=${f.combo} best=${f.best} pips=${f.pips} reaction=${f.reaction?.kind??'-'}/${f.reaction?.phase??'-'}:${f.reaction?.t??0}`).join('\n')+'\nPresentation: '+JSON.stringify(presentation)+'\nReplay frames: '+frames.length+'\nThrow: '+JSON.stringify(state.throwState)+'\nProjectiles: '+state.projectiles.map(p=>`${p.shape} x=${p.x.toFixed(1)} y=${p.y.toFixed(1)} vx=${p.vx.toFixed(2)} vy=${p.vy.toFixed(2)}`).join('; ')+'\n'+qaEvents.join('\n');
    const padName = (a: Action) => padButtonName(padKeys[a]);
    $('coach').textContent = storyBoss ? (lastDevice === 'touch' ? 'Auto-fire · the pad moves · ↑ or Jump double-jumps · Dash or double-tap ← / → dashes · Shield stops shots · Pause has Restart' : lastDevice === 'pad' ? `Auto-fire · stick / D-pad move · ↑ or ${padName('launcher')} double-jump · double-tap ← / → dash · ${padName('light')} beam · ${padName('medium')} ball · ${padName('heavy')} or ${padName('block')} shield · Start pauses (Restart is in the menu)` : `Auto-fire · A/D or arrows move · W or ↑ double-jump · double-tap ← / → dash · ${keyName(keys.light)} or C beam · ${keyName(keys.medium)} or V ball · ${keyName(keys.heavy)}, ${keyName(keys.block)} or X shield${bossRetryKey() ? ' · R retry' : ''}`) : mode === 'versus' && lastDevice === 'touch' ? `The touch controls play P1. ${controllerNote() || 'A controller or a keyboard plays P2.'}` : mode === 'versus' && lastDevice === 'pad' ? `${controllerNote() || 'Controller 1 plays P1, controller 2 plays P2'} · ${padName('light')} ${padName('medium')} ${padName('heavy')} attack · ${padName('block')} block · double-tap to dash · either Start pauses. Remap both in Settings.` : mode === 'versus' ? `P1: ${keyName(keys.left)}/${keyName(keys.right)} move, ${keyName(keys.light)} ${keyName(keys.medium)} ${keyName(keys.heavy)} attack, ${keyName(keys.block)} block · P2: ${keyName(keys2.left)}/${keyName(keys2.right)} move, ${keyName(keys2.light)} ${keyName(keys2.medium)} ${keyName(keys2.heavy)} attack, ${keyName(keys2.block)} block · double-tap a direction to dash. ${controllerNote() || 'A second controller plays P2.'} Remap both in Settings.` : state.fighters[0].pips === 3 ? `Relay ready — press ${controlPrompt('special')} for your Team Special.` : mode === 'guard' ? 'Throws beat guard. Crouch bolts. Air attacks beat low guard.' : 'Light → Medium → Finisher earns one charge.';
    return frameJudged(steps);
}
/** Always reschedules, even when a frame throws; a throw ends that frame's fixed steps.
 * After a few failing frames in a row the game pauses and shows "Something broke". */
const tick = createFrameLoop(frameTick);
updateControls();
$('start').setAttribute('disabled','');
$('start').textContent='Loading fighter sprites…';
// The menu is ready once the default picks' standing poses are in (one small image each);
// Start Fight loads the full bodies itself. Resume plays the demo bodies, so it waits for them.
let bootArtFailed=false,bootArtReady=false;
const bootPicks:FighterId[]=['highsproto','vela'];
const bootDone=()=>{bootArtReady=true;if(!online){$('start').removeAttribute('disabled');$('start').textContent='Resume';}selection.setReady(true);audio.preload();},bootBroke=(error:unknown)=>{bootArtFailed=true;const message='Fighter art could not load. Restart the local server and reload.';$('overlay-copy').textContent=message;selection.setReady(false,message);crashGuard.report(error,'boot');};
if(loadsLate){
    // The menu needs the standing poses only, and Start Fight loads both fighters itself. Once the menu is up, the default
    // player's own bodies follow (story fights use them too) unless another pick came first.
    ensurePosePreviews(bootPicks).catch(error=>{console.warn('Standing previews unavailable; waiting for the full bodies.',error);return ensurePoseAtlases(bootPicks);})
        .then(()=>{bootDone();if(!savesData&&!pickGeneration)pickPrefetch=setTimeout(()=>{void ensurePoseAtlases([bootPicks[0]]).catch(()=>undefined);},PICK_SETTLE_MS);}).catch(bootBroke);
}else{
    ensurePosePreviews(bootPicks).then(()=>{if(!bootArtFailed)selection.setReady(true);}).catch(error=>console.warn('Standing previews unavailable; waiting for the full bodies.',error));
    ensurePoseAtlases(bootPicks,{pin:true}).then(bootDone).catch(bootBroke);
}
document.fonts.load('600 16px "Pixelify Sans"').then(()=>selection.refresh());
// The zone rail shows one preview per zone; the open zone's own stages load with the menu (selectionMenu.ts).
loadStagePreviews(STAGE_ZONES.map(zone=>zone.id)).then(()=>selection.refresh()).catch(error=>console.warn('Stage preview uses local fallback.',error));
requestAnimationFrame(tick);
// Read-only snapshots and replay export for development. No debug meter injection.
Object.assign(window, { neonRelay: { snapshot: (): CombatState => structuredClone(state), presentationSnapshot: () => structuredClone(presentation), audioStatus: audio.status, audioErrors, storySnapshot: story.snapshot, storyAnimationSnapshot:storyAnimation.snapshot, replay: () => ({ version: 2, fighter: chosen, mode, opponent, cpuSkill:matchCpuSkill, difficultyAssisted:matchDifficultyAssist, ...(state.fighters[0].partner?{partner:state.fighters[0].partner}:{}), godMode:matchGodMode, ...(matchDepthOptions?{matchDepth:{...matchDepthOptions,roundStarts:[...depthRoundStarts]}}:{}), ...(bossStarts.length?{bossStarts:bossStarts.map(entry=>({...entry}))}:{}), ...(godModeChanges.length?{godModeChanges:godModeChanges.map(entry=>({...entry}))}:{}), frames: frames.map(f => [...f]) }), verifyReplay: () => {
            const replay = createState(chosen, mode, opponent);
            if(matchDepthOptions)enableMatchDepth(replay,matchDepthOptions);
            if(state.fighters[0].partner)replay.fighters[0].partner=state.fighters[0].partner;
            if(matchGodMode){replay.godMode=true;replay.fighters[0].pips=3;}
            let boss:StoryBoss|null=null,next=0,toggle=0;
            const applyChanges=()=>{
                while(replay.frame===godModeChanges[toggle]?.frame)
                    applyGodMode(replay,godModeChanges[toggle++].enabled);
            };
            for(const frame of frames){
                if(depthRoundStarts.includes(replay.frame))nextMatchRound(replay);
                if(replay.frame===bossStarts[next]?.frame)boss=startStoryBoss(replay,bossStarts[next++].form);
                applyChanges();
                if(boss)stepStoryBoss(replay,boss,frame[0]);
                else step(replay,frame);
            }
            if(replay.frame===bossStarts[next]?.frame)boss=startStoryBoss(replay,bossStarts[next].form);
            applyChanges();
            if(depthRoundStarts.includes(replay.frame))nextMatchRound(replay);
            return JSON.stringify(replay)===JSON.stringify(state)&&JSON.stringify(boss)===JSON.stringify(storyBoss);
        } } });
