// The gameplay boundary for sound (src/audioGuard.ts): audio code can never throw into a frame, and main.ts's
// actual per-frame audio (updateAudio) keeps running a frame loop when the engine or the director throws.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { AUDIO_ERROR_LIMIT, audioErrors, createSoundOffNotice, guardAudio, guardMethods, resetAudioGuard } from '../src/audioGuard';
import { CrashGuard, createFrameLoop } from '../src/crash';
import { MusicDirector, weatherFor } from '../src/musicDirector';
import { SoundTracker } from '../src/audioEvents';
import { AnnouncerTracker } from '../src/announcer';
import { BossSoundTracker } from '../src/bossSounds';
import { fightBedForZone, isRecordedBed } from '../src/audio';
import { stageZone } from '../src/stageGroups';
import { STORY_BOSSES } from '../src/hub/config';
import { TICK_RATE, createState } from '../src/core';

let logged: string[] = [];
beforeEach(() => { logged = []; resetAudioGuard(label => logged.push(label)); });
afterEach(() => resetAudioGuard());

describe('guardAudio', () => {
    it('returns the work\'s result and swallows a throw', () => {
        expect(guardAudio(() => 7)).toBe(7);
        expect(guardAudio(() => { throw new Error('boom'); }, 'x')).toBeUndefined();
        expect(logged).toEqual(['x']);
    });
    it('logs each distinct error once, however often it repeats', () => {
        for (let i = 0; i < 120; i++) guardAudio(() => { throw new Error('same'); }, 'frame');
        guardAudio(() => { throw new Error('other'); }, 'frame');
        guardAudio(() => { throw new Error('same'); }, 'elsewhere');
        expect(logged).toEqual(['frame', 'frame', 'elsewhere']);
        expect(audioErrors().errors).toEqual(['frame: Error: same', 'frame: Error: other', 'elsewhere: Error: same']);
    });
    it('stops remembering new errors after the limit and counts the rest', () => {
        for (let i = 0; i < AUDIO_ERROR_LIMIT + 5; i++) guardAudio(() => { throw new Error(`e${i}`); });
        expect(logged).toHaveLength(AUDIO_ERROR_LIMIT);
        expect(audioErrors().suppressed).toBe(5);
    });
    it('survives a reporter that throws', () => {
        resetAudioGuard(() => { throw new Error('console gone'); });
        expect(() => guardAudio(() => { throw new Error('boom'); })).not.toThrow();
    });
});

describe('guardMethods', () => {
    it('passes calls, arguments and results through and keeps non-functions', () => {
        const calls: unknown[] = [];
        const engine = { level: 3, play(id: string, n: number) { calls.push([id, n]); return true; } };
        const safe = guardMethods(engine, 'engine');
        expect(safe.play('a', 1)).toBe(true);
        expect(safe.level).toBe(3);
        expect(calls).toEqual([['a', 1]]);
    });
    it('turns a throwing method into undefined and logs it under label.method', () => {
        const safe = guardMethods({ unlock(): boolean { throw new TypeError('no context'); } }, 'audio');
        expect(safe.unlock()).toBeUndefined();
        expect(logged).toEqual(['audio.unlock']);
    });
});

describe('createSoundOffNotice', () => {
    function rig(initial: string) {
        let context = initial, hidden = false, shows = 0;
        const timers: (() => void)[] = [];
        const notice = createSoundOffNotice({
            context: () => context, isHidden: () => hidden, show: () => { shows++; },
            schedule: work => { timers.push(work); return timers.length; }, cancel: () => { timers.length = 0; },
        });
        const flush = () => { while (timers.length) timers.shift()!(); };
        return { notice, flush, set: (c: string) => { context = c; }, hide: (h: boolean) => { hidden = h; }, shows: () => shows };
    }
    it('shows once when sound was playing and the context is still stopped after the page returns (iOS)', () => {
        const r = rig('running');
        r.notice.hidden(); r.set('interrupted');
        r.notice.returned(); r.notice.returned(); // visibilitychange and pageshow on the same return
        r.flush();
        expect(r.shows()).toBe(1);
        r.notice.returned(); r.flush();
        expect(r.shows()).toBe(1);
        // A later trip to the background is a new occurrence.
        r.notice.hidden(); r.notice.returned(); r.flush();
        expect(r.shows()).toBe(1); // it was not playing when hidden this time
        r.set('running'); r.notice.hidden(); r.set('suspended'); r.notice.returned(); r.flush();
        expect(r.shows()).toBe(2);
    });
    it('stays quiet when the engine resumed, when sound was never on, or when the page is hidden again', () => {
        const resumed = rig('running');
        resumed.notice.hidden(); resumed.notice.returned(); resumed.flush();
        expect(resumed.shows()).toBe(0);
        const never = rig('none');
        never.notice.hidden(); never.set('suspended'); never.notice.returned(); never.flush();
        expect(never.shows()).toBe(0);
        const away = rig('running');
        away.notice.hidden(); away.set('suspended'); away.notice.returned(); away.hide(true); away.flush();
        expect(away.shows()).toBe(0);
    });
    it('a throwing status is treated as no context', () => {
        let shows = 0;
        const notice = createSoundOffNotice({ context: () => { throw new Error('status'); }, isHidden: () => false, show: () => { shows++; }, schedule: work => { work(); return 1; } });
        expect(() => { notice.hidden(); notice.returned(); }).not.toThrow();
        expect(shows).toBe(0);
    });
});

// main.ts's actual per-frame audio, compiled from the source like the other main.ts harnesses.
const MAIN_FUNCTIONS = ['audioBoss', 'audioSnapshot', 'updateAudio', 'directAudio'];
const MAIN_STATE = ['audioEncounter', 'snapshotCue', 'snapshotMatch', 'snapshotBoss', 'snapshot', 'localKo', 'COLLECT_KO', 'audioTrackersLive'];
function mainAudio(deps: Record<string, unknown>) {
    const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const parsed = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
    const picked = parsed.statements.filter(node =>
        (ts.isFunctionDeclaration(node) && MAIN_FUNCTIONS.includes(node.name?.text ?? ''))
        || (ts.isVariableStatement(node) && node.declarationList.declarations.some(d => ts.isIdentifier(d.name) && MAIN_STATE.includes(d.name.text))));
    expect(picked.filter(ts.isFunctionDeclaration)).toHaveLength(MAIN_FUNCTIONS.length);
    const code = ts.transpileModule(picked.map(node => node.getText(parsed)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    const names = Object.keys(deps);
    return new Function(...names, `${code}\nreturn { updateAudio, audioSnapshot };`)(...names.map(name => deps[name])) as {
        updateAudio: () => void; audioSnapshot: () => { ko: unknown; hp: number[]; match: unknown };
    };
}
function fixture(overrides: Record<string, unknown> = {}) {
    const state = createState('rivet', 'cpu', 'vela');
    const engine = { direct() { throw new Error('direct broke'); }, playEvents() { throw new Error('playEvents broke'); }, playId() { throw new Error('playId broke'); }, unlock() { throw new Error('unlock broke'); } };
    const deps: Record<string, unknown> = {
        guardAudio, audio: guardMethods(engine, 'audio'),
        director: new MusicDirector(), sounds: new SoundTracker(), announcer: new AnnouncerTracker(), bossSounds: new BossSoundTracker(),
        started: true, running: true, feedbackHold: false, online: null, mode: 'cpu', training: null, tutorialCoach: {}, storyBoss: null,
        state, currentStage: 'trenches', confirmedKoInfo: null, TICK_RATE, STORY_BOSSES,
        selection: { isOpen: false }, versus: { isOpen: false }, countdown: { word: null }, presentation: { phase: 'fight' },
        story: { isActive: false, isOpen: false, musicCarry: null, snapshot: () => ({ encounter: null }) },
        storyAnimation: { bossForm: null, blackingOut: false, active: null },
        fightSongs: { bedFor: () => 'trenches', sameArea: () => false },
        fightBedForZone, stageZone, isRecordedBed, weatherFor, resultShowing: () => false,
        $: () => ({ textContent: 'Trenches' }),
        ...overrides,
    };
    return { state, main: mainAudio(deps) };
}

describe('main.ts updateAudio behind the guard', () => {
    it('a throwing engine does not stop the frame loop or trip the crash guard', () => {
        const { main } = fixture();
        const guard = new CrashGuard({ log: () => {}, surface: null, origin: null });
        let frames = 0, queued: ((now: number) => void) | null = null;
        const tick = createFrameLoop(() => { main.updateAudio(); frames++; return true; }, { guard, raf: cb => { queued = cb; } });
        tick(0);
        for (let i = 1; i < 120 && queued; i++) { const next: (now: number) => void = queued; queued = null; next(i * 16); }
        expect(frames).toBe(120);
        expect(guard.errors).toBe(0);
        expect(guard.paused).toBe(false);
        // Logged once, not 120 times.
        expect(logged).toEqual(['audio.direct', 'audio.playEvents']);
    });
    it('a throwing director or tracker is caught too', () => {
        const broken = { update() { throw new Error('director broke'); }, reset() {} };
        const { main } = fixture({ director: broken, audio: guardMethods({ direct() {}, playEvents() {} }) });
        expect(() => { for (let i = 0; i < 10; i++) main.updateAudio(); }).not.toThrow();
        expect(logged).toEqual(['updateAudio']);
    });
    it('reuses the snapshot each frame and makes a new K.O. object only when the K.O. changes', () => {
        const { main, state } = fixture({ audio: guardMethods({ direct() {}, playEvents() {} }) });
        const first = main.audioSnapshot();
        state.fighters[0].hp = 640;
        const second = main.audioSnapshot();
        expect(second).toBe(first);
        expect(second.hp[0]).toBe(640);
        expect(second.ko).toBeNull();
        state.winner = 0;
        const ko = main.audioSnapshot().ko;
        expect(ko).toEqual({ winner: 0, byTime: false, confirmed: true });
        expect(main.audioSnapshot().ko).toBe(ko);
        state.winner = 1;
        const next = main.audioSnapshot().ko;
        expect(next).not.toBe(ko);
        expect(ko).toEqual({ winner: 0, byTime: false, confirmed: true }); // the announcer's kept K.O. is never mutated
    });
});

describe('main.ts audio boss snapshot', () => {
    it('keeps one boss object and rebuilds its id only when the encounter changes', () => {
        const { main, state } = fixture({
            audio: guardMethods({ direct() {}, playEvents() {} }),
            story: { isActive: true, isOpen: false, musicCarry: null, snapshot: () => ({ encounter: { id: 'enc-1' } }) },
        });
        state.fighters[1].id = STORY_BOSSES[0] as typeof state.fighters[1]['id'];
        const first = main.audioSnapshot().boss as { id: string; kind: string } | null;
        expect(first).toMatchObject({ id: 'guardian:enc-1', kind: 'guardian' });
        const id = first!.id;
        expect(main.audioSnapshot().boss).toBe(first);
        expect(first!.id).toBe(id);
    });
});
