// UI cues (WP4 of docs/audio/SOUND_ARCHITECTURE.md §4.6). A menu file calls `uiSound(id)`, which dispatches one
// DOM event; `installUiSounds` (called once by main.ts) is the only listener and the only audio reference.
// This file has no imports on purpose: the menu files stay free of audio code, and the node smoke harnesses that
// compile them (story-flow, selection-menu, versus) do not pull in the audio graph. tests/ui-sounds.test.ts keeps
// UI_SOUND_IDS inside SOUND_IDS and checks that `installUiSounds` accepts an `AudioEngineV2`.

export const UI_SOUND_EVENT = 'sproto-ui-sound';

/** Every id a menu may dispatch. All are on the `ui` bus except UI_SOUND_EXCEPTIONS. */
export const UI_SOUND_IDS = [
    'ui_cursor', 'ui_confirm', 'ui_back', 'ui_lock_in', 'ui_random_roll', 'ui_pause_open', 'ui_pause_close',
    'ui_match_found', 'ui_connection_lost', 'ui_result_tally', 'ui_map_node_select', 'ui_chapter_unlock',
    'ui_cutscene_swoosh', 'ui_dialog_blip', 'ui_versus_slam', 'ui_countdown_tick', 'ui_reward_chime',
    'mus_stinger_chapter_clear',
] as const;
export type UiSoundId = typeof UI_SOUND_IDS[number];
/** Ids on another bus that still go through the UI channel (§4.6): the chapter-clear stinger from storyMode. */
export const UI_SOUND_EXCEPTIONS: readonly UiSoundId[] = ['mus_stinger_chapter_clear'];

/** The legacy click a cue falls back to (and that `audioStatus().lastSound` reports today). */
export type UiLegacySound = 'menuMove' | 'menuConfirm' | 'menuBack';
/** Same fields as `Omit<SoundEvent, 'id'>` that a menu needs. `delay` is in seconds. */
export interface UiSoundOptions { pan?: number; volume?: number; delay?: number; rate?: number; legacy?: UiLegacySound }
export interface UiSoundDetail extends UiSoundOptions { id: UiSoundId }

export const isUiSoundId = (value: unknown): value is UiSoundId =>
    typeof value === 'string' && (UI_SOUND_IDS as readonly string[]).includes(value);

/**
 * Ask for a UI cue. Synchronous: dispatched inside a button's `onclick` or before a `focus()` call, it runs before
 * main.ts's generic click / focusin listeners, so those see a chained press and stay quiet. Without a DOM (node
 * harnesses) or before `installUiSounds`, it does nothing.
 */
export function uiSound(id: UiSoundId, options?: UiSoundOptions): void {
    if (typeof document === 'undefined' || typeof document.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
    try {
        document.dispatchEvent(new CustomEvent<UiSoundDetail>(UI_SOUND_EVENT, { detail: { ...options, id } }));
    } catch { /* a UI cue never breaks the menu that asked for it */ }
}

/** Keep only well-formed numeric options (finite; volume ≥ 0, rate > 0, delay ≥ 0) and a known legacy name. */
function cleanOptions(detail: Partial<UiSoundDetail>): UiSoundOptions {
    const out: UiSoundOptions = {};
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    if (num(detail.pan)) out.pan = Math.max(-1, Math.min(1, detail.pan));
    if (num(detail.volume) && detail.volume >= 0) out.volume = Math.min(1.5, detail.volume);
    if (num(detail.delay) && detail.delay >= 0) out.delay = detail.delay;
    if (num(detail.rate) && detail.rate > 0) out.rate = detail.rate;
    if (detail.legacy === 'menuMove' || detail.legacy === 'menuConfirm' || detail.legacy === 'menuBack') out.legacy = detail.legacy;
    return out;
}

/** Structural subset of `Pick<AudioEngineV2, 'playId'>`, so this file needs no import from the audio modules. */
export interface UiSoundSink { playId(id: UiSoundId, options?: UiSoundOptions): void }

/**
 * Route `uiSound` events to `audio.playId`. `gate()` runs per event and returns false to drop it (feedback hold,
 * audio locked, …). main.ts should also stamp its UI chain time in the gate so the generic click that follows a
 * specific cue in the same turn is skipped. Returns the uninstall function.
 */
export function installUiSounds(audio: UiSoundSink, gate: () => boolean): () => void {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return () => {};
    const listener = (event: Event) => {
        try {
            const detail = (event as CustomEvent<Partial<UiSoundDetail>>).detail;
            if (!detail || typeof detail !== 'object' || !isUiSoundId(detail.id) || !gate()) return;
            audio.playId(detail.id, cleanOptions(detail));
        } catch { /* audio never throws into the menu */ }
    };
    document.addEventListener(UI_SOUND_EVENT, listener);
    return () => document.removeEventListener(UI_SOUND_EVENT, listener);
}
