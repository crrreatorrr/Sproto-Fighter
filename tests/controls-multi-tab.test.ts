import { describe, expect, it } from 'vitest';
import { A, type Action } from '../src/core';
import { AUDIO_SETTINGS_KEY, createAudio, readVolume } from '../src/audio';
import { CONTROLS_KEY, loadControls, saveControls } from '../src/controlsStorage';
import { LEFT_STICK_DEADZONE, PAD } from '../src/gamepad';
import { FEEDBACK_KEY, P2_KEYS, PAD_ACTIONS, PAD_DEFAULTS, UNBOUND, padMask, rebindKey, rebindPad, restoreKeyDefaults } from '../src/localInput';

const KEYS: Record<Action, string> = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', light: 'KeyJ', medium: 'KeyK', heavy: 'KeyL', launcher: 'KeyU', bolt: 'KeyI', grab: 'KeyO', special: 'KeyP', dash: UNBOUND, block: 'ShiftLeft' };
const defaults = () => ({ keys: { ...KEYS }, padKeys: { ...PAD_DEFAULTS }, keys2: { ...P2_KEYS }, padKeys2: { ...PAD_DEFAULTS } });
/** One browser's storage; every tab gets its own Storage object over the same data. */
function browser(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { data, tab: () => ({ getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } }) };
}
const saved = (controls: unknown) => browser({ [CONTROLS_KEY]: JSON.stringify(controls) }).tab();
const twice = (set: Partial<Record<Action, string | number>>) => {
  const values = Object.values(set).filter(v => v !== undefined && v !== UNBOUND);
  return values.length - new Set(values).size;
};

describe('unbound controller buttons (SIM-06)', () => {
  it.each(PAD_ACTIONS.filter(a => a !== 'dash'))('Dash bound to the %s button stays the only action on it after a reload', action => {
    const store = browser().tab(), controls = loadControls(store, defaults()), button = PAD_DEFAULTS[action]!;
    for (const map of [controls.padKeys, controls.padKeys2]) rebindPad(map, 'dash', button);
    saveControls(store, controls);
    const loaded = loadControls(store, defaults());
    for (const map of [loaded.padKeys, loaded.padKeys2]) {
      expect(map[action]).toBeUndefined();
      expect(map.dash).toBe(button);
      expect(padMask({ axes: [], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === button })) }, map)).toBe(A.dash);
    }
    expect(loaded).toEqual(controls);
  });

  it('repairs a save the old version wrote, where the unbound action is simply missing', () => {
    const { light: _dropped, ...padKeys } = { ...PAD_DEFAULTS, dash: PAD.x };
    const loaded = loadControls(saved({ controlsVersion: 5, keys: KEYS, padKeys }), defaults());
    expect(loaded.padKeys).toEqual({ ...PAD_DEFAULTS, light: undefined, dash: PAD.x });
  });
});

describe('one key or button on two actions in a save (SIM-13)', () => {
  it('a saved binding beats a filled-in default', () => {
    const loaded = loadControls(saved({ controlsVersion: 5, keys: { light: FEEDBACK_KEY, medium: 'KeyJ' } }), defaults());
    expect([loaded.keys.medium, loaded.keys.light]).toEqual(['KeyJ', UNBOUND]);
  });
  it('between two saved bindings the first action in the list wins; the other takes its default when free, else none', () => {
    const loaded = loadControls(saved({ controlsVersion: 5, keys: { light: 'KeyQ', medium: 'KeyQ', heavy: 'KeyO', grab: 'KeyO' }, keys2: { light: 'KeyM', medium: 'KeyM' }, padKeys: { light: PAD.y, medium: PAD.y, heavy: PAD.lb, grab: PAD.lb } }), defaults());
    expect([loaded.keys.light, loaded.keys.medium, loaded.keys.heavy, loaded.keys.grab]).toEqual(['KeyQ', 'KeyK', 'KeyO', UNBOUND]);
    expect([loaded.keys2.light, loaded.keys2.medium]).toEqual(['KeyM', 'Period']);
    expect([loaded.padKeys.light, loaded.padKeys.medium, loaded.padKeys.heavy, loaded.padKeys.grab]).toEqual([PAD.y, undefined, PAD.lb, undefined]);
  });
  it('refuses buttons that can never be bound', () => {
    const loaded = loadControls(saved({ controlsVersion: 5, padKeys: { light: -3, medium: PAD.start, heavy: PAD.up, grab: 1.5, bolt: 17 } }), defaults());
    expect(loaded.padKeys).toEqual({ ...PAD_DEFAULTS, bolt: 17 });
  });
  it('leaves a save without duplicates exactly as it was', () => {
    const keys = { ...KEYS, light: 'KeyK', medium: 'KeyJ', dash: 'KeyQ' }, padKeys = { ...PAD_DEFAULTS, light: PAD.rb, bolt: PAD.x };
    const loaded = loadControls(saved({ controlsVersion: 5, keys, padKeys, keys2: P2_KEYS, padKeys2: PAD_DEFAULTS }), defaults());
    expect(loaded).toMatchObject({ keys, padKeys, keys2: P2_KEYS, padKeys2: PAD_DEFAULTS });
  });
});

describe('two open tabs (V5)', () => {
  it('keeps the key, pad and dead zone edits of both tabs', () => {
    const { tab } = browser(), a = tab(), b = tab();
    const inA = loadControls(a, defaults()), inB = loadControls(b, defaults());
    rebindKey([inA.keys, inA.keys2], 0, 'light', 'KeyH'); saveControls(a, inA);
    rebindPad(inB.padKeys, 'bolt', PAD.view); saveControls(b, inB);
    inA.stickDeadzone = .4; saveControls(a, inA);
    rebindKey([inB.keys, inB.keys2], 1, 'heavy', 'KeyM'); saveControls(b, inB);
    const loaded = loadControls(tab(), defaults());
    expect(loaded).toEqual({ ...defaults(), keys: { ...KEYS, light: 'KeyH' }, keys2: { ...P2_KEYS, heavy: 'KeyM' }, padKeys: { ...PAD_DEFAULTS, bolt: PAD.view }, stickDeadzone: .4 });
  });
  it('swaps when both tabs pick the same key, so nothing is held twice or lost', () => {
    const { tab } = browser(), a = tab(), b = tab();
    const inA = loadControls(a, defaults()), inB = loadControls(b, defaults());
    rebindKey([inA.keys, inA.keys2], 0, 'light', 'KeyH'); saveControls(a, inA);
    rebindKey([inB.keys, inB.keys2], 0, 'medium', 'KeyH'); saveControls(b, inB);
    const loaded = loadControls(tab(), defaults());
    expect([loaded.keys.medium, loaded.keys.light]).toEqual(['KeyH', 'KeyK']);
    expect(twice({ ...loaded.keys })).toBe(0);
  });
  it('restoring defaults in one tab also replaces what the other tab changed for that player', () => {
    const { tab } = browser(), a = tab(), b = tab();
    const inA = loadControls(a, defaults()), inB = loadControls(b, defaults());
    rebindKey([inA.keys, inA.keys2], 0, 'light', 'KeyH'); rebindPad(inA.padKeys, 'light', PAD.view); rebindPad(inA.padKeys2, 'light', PAD.view); inA.stickDeadzone = .4; saveControls(a, inA);
    const sets = [inB.keys, inB.keys2]; restoreKeyDefaults(sets, 0, [KEYS, P2_KEYS]);
    saveControls(b, { ...inB, keys: sets[0], keys2: sets[1], padKeys: { ...PAD_DEFAULTS } }, 1);
    const loaded = loadControls(tab(), defaults());
    expect(loaded.keys).toEqual(KEYS);
    expect(loaded.padKeys).toEqual(PAD_DEFAULTS);
    expect(loaded.padKeys2.light).toBe(PAD.view);
    expect(loaded.stickDeadzone).toBe(LEFT_STICK_DEADZONE);
  });
  it('keeps the volumes and mute of both tabs', () => {
    const { data, tab } = browser(), a = createAudio(tab()), b = createAudio(tab());
    a.setVolume({ music: .2 }); b.setVolume({ sfx: .35 }); a.setVolume({ muted: true }); b.setVolume({ master: .5 });
    expect(readVolume(data.get(AUDIO_SETTINGS_KEY))).toEqual({ master: .5, sfx: .35, music: .2, muted: true });
    // Each tab goes on sounding the way its own sliders stand.
    expect(b.volume()).toMatchObject({ master: .5, sfx: .35, muted: false });
  });
});
