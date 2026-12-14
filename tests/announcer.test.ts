import { describe, expect, it } from 'vitest';
import { AnnouncerTracker, KO_CALL_DELAY, PERFECT_DELAY, RESULT_DELAY, roundCall } from '../src/announcer';
import { SOUND_IDS, type AudioSnapshot, type SoundEvent } from '../src/audioTypes';

const ids = new Set<string>(SOUND_IDS);
const base = (over: Partial<AudioSnapshot> = {}): AudioSnapshot => ({
    now: 0,
    cue: { feedbackHold: false, selectionOpen: false, storyOpen: false, fightOver: false, bed: 'trenches', carryFight: false } as AudioSnapshot['cue'],
    started: true, paused: false, versusOpen: false, countdown: null, phase: 'fight', mode: 'cpu', listener: 0,
    zone: 'trenches', weather: null, match: null, hp: [1000, 1000], maxHp: [1000, 1000], ko: null, boss: null,
    ...over,
});
/** Feed snapshots in order and return the ids heard at each step. */
function play(steps: Partial<AudioSnapshot>[], tracker = new AnnouncerTracker()): SoundEvent[][] {
    return steps.map(step => {
        const events = tracker.collect(base(step));
        for (const e of events) expect(ids.has(e.id), e.id).toBe(true);
        return events;
    });
}
const names = (events: SoundEvent[]) => events.map(e => e.id);
const countdown = (match: AudioSnapshot['match'] = null): Partial<AudioSnapshot>[] =>
    [null, '3', '3', '2', '1', 'FIGHT!', 'FIGHT!', null].map(word => ({ countdown: word as AudioSnapshot['countdown'], phase: 'intro', match }));
const bestOf3 = (round: number, wins: [number, number], complete = false) => ({ rounds: true, round, wins, draws: 0, complete, remaining: 3600 });

describe('announcer: countdown', () => {
    it('counts a single-round fight 3, 2, 1, FIGHT! once each, with a tick under each number', () => {
        const heard = play(countdown()).map(names);
        expect(heard).toEqual([[], ['ui_countdown_tick', 'vo_count_3'], [], ['ui_countdown_tick', 'vo_count_2'], ['ui_countdown_tick', 'vo_count_1'], ['vo_fight'], [], []]);
    });
    it('FIGHT! falls back to the old round-start sound', () => {
        const fight = play(countdown()).flat().find(e => e.id === 'vo_fight')!;
        expect(fight.legacy).toBe('roundStart');
    });
    it('calls the round in a best-of-3 in place of "three", and the final round at 1-1 or round 3', () => {
        expect(roundCall(null)).toBeNull();
        expect(roundCall({ ...bestOf3(1, [0, 0]), rounds: false })).toBeNull();
        expect(roundCall(bestOf3(1, [0, 0]))).toBe('vo_round_1');
        expect(roundCall(bestOf3(2, [1, 0]))).toBe('vo_round_2');
        expect(roundCall(bestOf3(3, [1, 1]))).toBe('vo_final_round');
        expect(roundCall(bestOf3(3, [1, 0]))).toBe('vo_final_round'); // round 3 after a draw
        const heard = play(countdown(bestOf3(2, [0, 1]))).flat().map(e => e.id);
        expect(heard).toEqual(['ui_countdown_tick', 'vo_round_2', 'ui_countdown_tick', 'vo_count_2', 'ui_countdown_tick', 'vo_count_1', 'vo_fight']);
        expect(heard).not.toContain('vo_count_3');
    });
    it('a paused countdown holding its word does not repeat it', () => {
        const heard = play([{ countdown: '2' }, { countdown: '2', paused: true }, { countdown: '2' }]).map(names);
        expect(heard).toEqual([['ui_countdown_tick', 'vo_count_2'], [], []]);
    });
});

describe('announcer: K.O., time and result', () => {
    it('calls the K.O. once, and a perfect when the winner is untouched', () => {
        const heard = play([{}, { ko: { winner: 0, byTime: false, confirmed: false }, hp: [1000, 0] }, { ko: { winner: 0, byTime: false, confirmed: false }, hp: [1000, 0] }]);
        expect(heard[1]).toEqual([{ id: 'vo_ko', delay: KO_CALL_DELAY }, { id: 'vo_perfect', delay: PERFECT_DELAY }]);
        expect(heard[2]).toEqual([]);
        const hurt = play([{ ko: { winner: 1, byTime: false, confirmed: false }, hp: [0, 400] }]);
        expect(names(hurt[0])).toEqual(['vo_ko']);
    });
    it('calls a double K.O.', () => {
        expect(names(play([{ ko: { winner: 2, byTime: false, confirmed: false }, hp: [0, 0] }])[0])).toEqual(['vo_double_ko']);
    });
    it('time with uneven health is buzzer and "Time!"; even health adds "Draw!"', () => {
        expect(names(play([{ ko: { winner: 0, byTime: true, confirmed: false }, hp: [600, 300] }])[0])).toEqual(['sfx_time_buzzer', 'vo_time']);
        const even = play([{ ko: { winner: 2, byTime: true, confirmed: false }, hp: [500, 500] }])[0];
        expect(names(even)).toEqual(['sfx_time_buzzer', 'vo_time', 'vo_draw']);
        expect(even[2].delay).toBeGreaterThan(even[1].delay!);
    });
    it('against the CPU and in story the result is from the listener\'s side', () => {
        const win = play([{ ko: { winner: 0, byTime: false, confirmed: false }, hp: [500, 0], phase: 'outro' }, { ko: { winner: 0, byTime: false, confirmed: false }, hp: [500, 0], phase: 'result' }]);
        expect(win[1]).toEqual([{ id: 'vo_you_win', delay: RESULT_DELAY }]);
        const lose = play([{ mode: 'story', ko: { winner: 1, byTime: false, confirmed: false }, hp: [0, 500], phase: 'outro' }, { mode: 'story', ko: { winner: 1, byTime: false, confirmed: false }, hp: [0, 500], phase: 'result' }]);
        expect(names(lose[1])).toEqual(['vo_you_lose']);
    });
    it('local versus names the winning player', () => {
        const steps = (winner: 0 | 1): Partial<AudioSnapshot>[] => [
            { mode: 'versus', listener: null, ko: { winner, byTime: false, confirmed: false }, hp: winner ? [0, 500] : [500, 0], phase: 'outro' },
            { mode: 'versus', listener: null, ko: { winner, byTime: false, confirmed: false }, hp: winner ? [0, 500] : [500, 0], phase: 'result' },
        ];
        expect(names(play(steps(0))[1])).toEqual(['vo_player_1_wins']);
        expect(names(play(steps(1))[1])).toEqual(['vo_player_2_wins']);
    });
    it('a best-of-3 announces only the match result, by rounds won', () => {
        const tracker = new AnnouncerTracker();
        const round1 = play([{ match: bestOf3(1, [1, 0]), ko: { winner: 0, byTime: false, confirmed: false }, hp: [300, 0], phase: 'outro' }, { match: bestOf3(1, [1, 0]), phase: 'intro' }], tracker);
        expect(round1.flat().map(e => e.id)).toEqual(['vo_ko']);
        const end = play([
            { match: bestOf3(3, [1, 2], true), ko: { winner: 1, byTime: false, confirmed: false }, hp: [0, 200], phase: 'outro' },
            { match: bestOf3(3, [1, 2], true), ko: { winner: 1, byTime: false, confirmed: false }, hp: [0, 200], phase: 'result' },
        ], tracker);
        expect(names(end[1])).toEqual(['vo_you_lose']);
        const drawn = play([{ match: { rounds: true, round: 3, wins: [1, 1], draws: 2, complete: true, remaining: 0 }, ko: { winner: 2, byTime: true, confirmed: false }, hp: [400, 400], phase: 'result' }]);
        expect(names(drawn[0])).toEqual(['sfx_time_buzzer', 'vo_time', 'vo_draw', 'vo_draw']);
    });
    it('a single round drawn on time does not say "Draw!" twice', () => {
        const heard = play([{ ko: { winner: 2, byTime: true, confirmed: false }, hp: [500, 500], phase: 'outro' }, { ko: { winner: 2, byTime: true, confirmed: false }, hp: [500, 500], phase: 'result' }]);
        expect(heard.flat().filter(e => e.id === 'vo_draw')).toHaveLength(1);
    });
    it('practice modes have nothing to announce after the countdown', () => {
        for (const mode of ['dummy', 'guard', 'tutorial'] as const)
            expect(play([{ mode, ko: { winner: 0, byTime: false, confirmed: false }, hp: [1000, 0] }, { mode, ko: { winner: 0, byTime: false, confirmed: false }, phase: 'result' }]).flat()).toEqual([]);
    });
    it('a story boss form that transforms has no result call', () => {
        const boss = { id: 'giant', kind: 'chain' as const, form: 'giant' as const, formStartedAt: 0, transforming: true };
        const heard = play([{ mode: 'story', boss, ko: { winner: 0, byTime: false, confirmed: false }, hp: [1000, 0], phase: 'result' }]);
        expect(names(heard[0])).not.toContain('vo_you_win');
    });
});

describe('announcer: online and bosses', () => {
    it('online it waits for the confirmed K.O., and a predicted one that disappears is never called', () => {
        const predicted = { winner: 1 as const, byTime: false, confirmed: false };
        const heard = play([
            { mode: 'online', listener: 0, ko: predicted, hp: [0, 600] },
            { mode: 'online', listener: 0, ko: null, hp: [300, 600] },
            { mode: 'online', listener: 0, ko: { ...predicted, winner: 0, confirmed: true }, hp: [300, 0], phase: 'outro' },
            { mode: 'online', listener: 0, ko: { ...predicted, winner: 0, confirmed: true }, hp: [300, 0], phase: 'result' },
        ]);
        expect(heard.map(names)).toEqual([[], [], ['vo_ko'], ['vo_you_win']]);
        // Seat 1 hears the same match as a loss.
        const seat1 = play([{ mode: 'online', listener: 1, ko: { winner: 0, byTime: false, confirmed: true }, hp: [300, 0], phase: 'result' }]);
        expect(names(seat1[0])).toEqual(['vo_ko', 'vo_you_lose']);
        // A result screen with no confirmed K.O. says nothing.
        expect(play([{ mode: 'online', ko: { winner: 0, byTime: false, confirmed: false }, phase: 'result' }]).flat()).toEqual([]);
    });
    it('warns once when a hub guardian boss appears', () => {
        const guardian = { id: 'captain', kind: 'guardian' as const, form: null, formStartedAt: null, transforming: false };
        const heard = play([{ versusOpen: true, boss: guardian }, { boss: guardian }, { boss: null }]);
        expect(heard.map(names)).toEqual([['vo_boss_warning'], [], []]);
        expect(heard[0][0].delay).toBe(.6);
    });
    it('warns at each story form, after its transform, and not again for the same form', () => {
        const form = (name: 'giant' | 'mecha', transforming = false) => ({ id: 'morelight', kind: 'chain' as const, form: name, formStartedAt: 0, transforming });
        const heard = play([
            { mode: 'story', boss: form('giant') }, { mode: 'story', boss: form('giant') },
            { mode: 'story', boss: form('giant', true) }, { mode: 'story', boss: form('mecha', true) },
            { mode: 'story', boss: form('mecha') }, { mode: 'story', boss: form('mecha') },
        ]);
        expect(heard.map(names)).toEqual([['vo_boss_warning'], [], [], [], ['vo_boss_warning'], []]);
    });
    it('forgets everything when the fight stops, and reset() starts over', () => {
        const tracker = new AnnouncerTracker();
        play([{ countdown: '1' }], tracker);
        expect(play([{ started: false, countdown: '1' }, { countdown: '1' }], tracker).map(names)).toEqual([[], ['ui_countdown_tick', 'vo_count_1']]);
        tracker.reset();
        expect(names(tracker.collect(base({ countdown: '1' })))).toEqual(['ui_countdown_tick', 'vo_count_1']);
    });
});

describe('announcer: steady state and odd input', () => {
    it('returns one shared frozen empty array on quiet frames', () => {
        const tracker = new AnnouncerTracker();
        const a = tracker.collect(base()), b = tracker.collect(base());
        expect(a).toEqual([]);
        expect(b).toBe(a);
        expect(Object.isFrozen(a)).toBe(true);
        expect(tracker.collect(base({ started: false }))).toBe(a);
    });
    it('never throws on malformed snapshots, and still calls the next real K.O.', () => {
        const tracker = new AnnouncerTracker();
        const odd: Partial<AudioSnapshot>[] = [
            { hp: [NaN, NaN] }, { hp: undefined as never, maxHp: undefined as never, ko: { winner: 0, byTime: false, confirmed: true } },
            { ko: { winner: 9 as 0, byTime: false, confirmed: true } }, { match: { rounds: true } as never, countdown: '3' },
            { match: { rounds: true, wins: null } as never, phase: 'result' }, { boss: { id: undefined as never, kind: 'chain', form: null, formStartedAt: null, transforming: false } },
            { boss: null }, { countdown: 'GO' as never, phase: 'warp' as never }, { listener: 7 as 0, mode: 'online', ko: { winner: 1, byTime: true, confirmed: true }, phase: 'result' },
        ];
        for (const step of odd) {
            expect(() => tracker.collect(base(step))).not.toThrow();
            for (const e of tracker.collect(base(step))) expect(ids.has(e.id), e.id).toBe(true);
        }
        expect(() => tracker.collect(null as never)).not.toThrow();
        expect(roundCall({ rounds: true } as never)).toBe('vo_round_1');
        tracker.reset();
        expect(names(tracker.collect(base({ ko: { winner: 0, byTime: false, confirmed: true }, hp: [500, 0] })))).toEqual(['vo_ko']);
    });
});
