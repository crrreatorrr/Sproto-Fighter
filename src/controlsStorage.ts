import type { Action } from './core';
import { LEFT_STICK_DEADZONE, canBindPadButton, clampDeadzone } from './gamepad';
import { FEEDBACK_KEY, PAD_ACTIONS, UNBOUND, rebindKey, rebindPad, resolveDuplicates, resolveKeyConflicts } from './localInput';

/**
 * Controller settings as saved on this browser: both players' keyboard and controller
 * mappings plus the left-stick dead zone. Input layer only: the simulation never sees a key
 * code or a button index, only the action bits these produce.
 */
export interface ControlsSnapshot {
    keys: Record<Action, string>;
    padKeys: Partial<Record<Action, number>>;
    keys2: Record<Action, string>;
    padKeys2: Partial<Record<Action, number>>;
    stickDeadzone: number;
}
export type ControlsDefaults = Omit<ControlsSnapshot, 'stickDeadzone'>;

/** Saved under the project's old working name until a past release; read once, then saved under the new key. */
export const CONTROLS_KEY = 'sproto-arena-controls', LEGACY_CONTROLS_KEY = 'neon-relay-controls';
export const CONTROLS_VERSION = 5;

/**
 * Version 5 turned the Dash button into the Block button (dash became a double-tap of a
 * direction). A mapping saved before that keeps its button or key, now as Block, and Dash's
 * optional button starts unbound. Mutates `set`, one player's saved keys or pad buttons.
 */
function dashBecomesBlock(set: Record<string, unknown> | undefined): void {
    if (!set || typeof set !== 'object' || !('dash' in set) || 'block' in set) return;
    set.block = set.dash;
    delete set.dash;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const copyDefaults = ({ keys, padKeys, keys2, padKeys2 }: ControlsDefaults): ControlsDefaults =>
    ({ keys: { ...keys }, padKeys: { ...padKeys }, keys2: { ...keys2 }, padKeys2: { ...padKeys2 } });
const copyControls = (controls: ControlsSnapshot): ControlsSnapshot => ({ ...copyDefaults(controls), stickDeadzone: controls.stickDeadzone });

/** What this tab last loaded or saved, per storage. A save writes only what changed since, so two open tabs keep each other's edits. */
const sessions = new WeakMap<Store, { defaults: ControlsDefaults; last: ControlsSnapshot }>();

/** Defaults, overlaid with whatever valid mapping the browser saved. Never throws. */
export function loadControls(storage: Store | null, defaults: ControlsDefaults): ControlsSnapshot {
    const controls = readControls(storage, defaults).controls;
    if (storage) sessions.set(storage, { defaults: copyDefaults(defaults), last: copyControls(controls) });
    return controls;
}

/** The saved mapping over the defaults; `found` is false when nothing readable was saved. */
function readControls(storage: Store | null, defaults: ControlsDefaults): { controls: ControlsSnapshot; found: boolean } {
    const { keys, padKeys, keys2, padKeys2 } = copyDefaults(defaults);
    let stickDeadzone = LEFT_STICK_DEADZONE, found = false;
    const actions = Object.keys(defaults.keys) as Action[];
    /** The actions each set was saved with, as opposed to those only filled in from the defaults. */
    const chosen = { keys: new Set<Action>(), padKeys: new Set<Action>(), keys2: new Set<Action>(), padKeys2: new Set<Action>() };
    try {
        const saved = JSON.parse(storage?.getItem(CONTROLS_KEY) ?? storage?.getItem(LEGACY_CONTROLS_KEY) ?? 'null');
        if (saved && typeof saved === 'object') {
            found = true;
            if ((saved.controlsVersion ?? 0) < 5) for (const set of [saved.keys, saved.padKeys, saved.keys2, saved.padKeys2]) dashBecomesBlock(set);
            const readKeys = (into: Record<Action, string>, from: Record<string, unknown> | undefined, mine: Set<Action>) => {
                for (const a of actions) { const code = from?.[a]; if (typeof code === 'string') { into[a] = code; mine.add(a); } }
            };
            // null is a button the player's own rebinding left unbound. Saves from before it was written simply lack
            // the action: its default is filled in, and gives way below if the player put that button on another action.
            const readPad = (into: Partial<Record<Action, number>>, from: Record<string, unknown> | undefined, mine: Set<Action>) => {
                for (const a of PAD_ACTIONS) {
                    const button = from?.[a];
                    if (button === null) { delete into[a]; mine.add(a); }
                    else if (typeof button === 'number' && Number.isInteger(button) && button >= 0 && canBindPadButton(button)) { into[a] = button; mine.add(a); }
                }
            };
            readKeys(keys, saved.keys, chosen.keys);
            readPad(padKeys, saved.padKeys, chosen.padKeys);
            // Version 3 moved jump from Space / Up to W.
            if ((saved.controlsVersion ?? 0) < 3 && ['Space', 'ArrowUp'].includes(keys.up) && !Object.entries(keys).some(([a, k]) => a !== 'up' && k === 'KeyW')) keys.up = 'KeyW';
            readKeys(keys2, saved.keys2, chosen.keys2);
            readPad(padKeys2, saved.padKeys2, chosen.padKeys2);
            if (typeof saved.stickDeadzone === 'number') stickDeadzone = clampDeadzone(saved.stickDeadzone);
        }
    }
    catch { /* Storage may be disabled or hold something unreadable. Defaults still work. */ }
    // N twice opens feedback: a saved mapping can never hold it.
    for (const a of actions) if (keys[a] === FEEDBACK_KEY) { keys[a] = defaults.keys[a]; chosen.keys.delete(a); }
    resolveDuplicates(keys, defaults.keys, chosen.keys, UNBOUND);
    resolveDuplicates(keys2, defaults.keys2, chosen.keys2, UNBOUND);
    resolveDuplicates(padKeys, defaults.padKeys, chosen.padKeys, undefined);
    resolveDuplicates(padKeys2, defaults.padKeys2, chosen.padKeys2, undefined);
    resolveKeyConflicts(keys, keys2);
    return { controls: { keys, padKeys, keys2, padKeys2, stickDeadzone }, found };
}

/**
 * Put this tab's edits (what differs between `last` and `mine`) on top of `stored`, which another tab may have
 * changed. An edit takes its key or button over with the same swap as in the settings, so nothing is held twice.
 * `restored` is the player whose defaults were just restored: all of that player's bindings,
 * and the shared dead zone, count as edited.
 */
function mergeEdits(stored: ControlsSnapshot, last: ControlsSnapshot, mine: ControlsSnapshot, restored?: 1 | 2): ControlsSnapshot {
    const merged = copyControls(stored), sets = [merged.keys, merged.keys2];
    const keyEdits = ([1, 2] as const).flatMap(player => {
        const now = player === 1 ? mine.keys : mine.keys2, before = player === 1 ? last.keys : last.keys2;
        return (Object.keys(now) as Action[]).filter(a => restored === player || now[a] !== before[a]).map(a => ({ player: player - 1, action: a, code: now[a] }));
    });
    for (const { player, action, code } of keyEdits) if (code === UNBOUND) sets[player][action] = UNBOUND;
    for (const { player, action, code } of keyEdits) if (code !== UNBOUND) rebindKey(sets, player, action, code);
    for (const [player, map, now, before] of [[1, merged.padKeys, mine.padKeys, last.padKeys], [2, merged.padKeys2, mine.padKeys2, last.padKeys2]] as const) {
        const edits = PAD_ACTIONS.filter(a => restored === player || now[a] !== before[a]);
        for (const a of edits) if (now[a] === undefined) delete map[a];
        for (const a of edits) if (now[a] !== undefined) rebindPad(map, a, now[a]);
    }
    if (restored || mine.stickDeadzone !== last.stickDeadzone) merged.stickDeadzone = mine.stickDeadzone;
    return merged;
}

/** JSON drops `undefined`, which would bring the default button back on the next load, so an unbound button is written as null. */
const padForSave = (map: Partial<Record<Action, number>>) => Object.fromEntries(PAD_ACTIONS.map(a => [a, map[a] ?? null]));

/**
 * Save the current mappings; false when the browser will not store them. Only what changed in this tab since it
 * last loaded or saved is written over what is stored now. Pass `restored` after restoring a player's defaults.
 */
export function saveControls(storage: Store | null, controls: ControlsSnapshot, restored?: 1 | 2): boolean {
    if (!storage) return false;
    try {
        const session = sessions.get(storage), stored = session && readControls(storage, session.defaults);
        const { keys, padKeys, keys2, padKeys2, stickDeadzone } = session && stored?.found ? mergeEdits(stored.controls, session.last, controls, restored) : controls;
        storage.setItem(CONTROLS_KEY, JSON.stringify({ controlsVersion: CONTROLS_VERSION, keys, padKeys: padForSave(padKeys), keys2, padKeys2: padForSave(padKeys2), stickDeadzone }));
        storage.removeItem(LEGACY_CONTROLS_KEY);
        if (session) session.last = copyControls(controls);
        return true;
    }
    catch { return false; }
}

/**
 * What the keys and buttons that cannot be remapped do, and the finger that does the same. The Controller
 * settings screen lists these under the remappable fight actions, so every key and button the game reads is
 * shown. On a phone the touch column takes the place of the other two (phone.css).
 */
export const FIXED_CONTROLS: readonly { readonly action: string; readonly keyboard: string; readonly controller: string; readonly touch: string }[] = [
    { action: 'Move, jump, crouch', keyboard: 'The keys above (the arrow keys also work in story-boss forms)', controller: 'Left stick or D-pad (not remappable)', touch: 'The direction pad: up jumps, down crouches' },
    { action: 'Dash', keyboard: 'Double-tap left or right (toward the rival dashes in, away dashes back)', controller: 'Double-tap the stick or D-pad left or right', touch: 'Double-tap the direction pad left or right' },
    { action: 'Pause / resume', keyboard: 'Escape', controller: 'Start (either controller in local versus)', touch: 'The pause button at the top of the fight, then Resume' },
    { action: 'Send feedback', keyboard: 'N twice', controller: 'Send feedback in the pause menu', touch: 'Send feedback in the pause menu' },
    { action: 'Menu: move focus', keyboard: 'Arrow keys or W A S D (Tab also works)', controller: 'D-pad or left stick', touch: 'Not needed: tap what you want, drag to scroll' },
    { action: 'Menu: confirm', keyboard: 'Enter or Space', controller: 'A', touch: 'Tap it' },
    { action: 'Menu: back / close', keyboard: 'Escape', controller: 'B', touch: 'Tap Back or Close' },
    { action: 'Fighter select: switch P1 / rival', keyboard: 'P1 and rival tabs', controller: 'X', touch: 'Tap the P1 or rival tab' },
    { action: 'Fighter select: jump to Start Fight', keyboard: 'Tab to Start Fight', controller: 'Start', touch: 'Tap Start Fight' },
    { action: 'Versus preview: continue', keyboard: 'Enter', controller: 'A', touch: 'Tap Continue' },
    { action: 'Story boss: beam / ball / shield / retry', keyboard: 'C / V / X or Shift / R (and the fight keys)', controller: 'Light / Medium / Finisher (Restart in the pause menu)', touch: 'The Light, Medium and Finisher buttons (Restart in the pause menu)' },
    { action: 'Cancel a remap', keyboard: 'Escape', controller: 'Start (B also cancels a key remap)', touch: 'Not used: on-screen buttons keep their actions' },
];
