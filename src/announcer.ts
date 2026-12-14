/**
 * The announcer (§4.3 of docs/audio/SOUND_ARCHITECTURE.md, ids per the lead's overrides). Pure: it diffs
 * successive `AudioSnapshot`s and returns voice events. It never reads the simulation directly, so online it
 * hears only what the snapshot carries: `ko` counts there only once `ko.confirmed` is set, and a predicted
 * K.O. that a rollback removes is never announced.
 *
 * | Snapshot edge                   | Lines                                                                      |
 * |---------------------------------|----------------------------------------------------------------------------|
 * | countdown '3'                   | best-of-3: `vo_round_1`/`vo_round_2`/`vo_final_round` (replaces "three");   |
 * |                                 | single round: `vo_count_3`. `ui_countdown_tick` under it.                   |
 * | countdown '2', '1'              | `vo_count_2`, `vo_count_1`, each with `ui_countdown_tick`                   |
 * | countdown 'FIGHT!'              | `vo_fight` (legacy `roundStart`)                                            |
 * | ko, by time                     | `sfx_time_buzzer`, `vo_time` +0.10 s, `vo_draw` +1.0 s on a draw           |
 * | ko, by K.O.                     | `vo_ko` / `vo_double_ko` +0.45 s; `vo_perfect` +1.3 s at full health       |
 * | phase → result, match decided   | `vo_you_win`/`vo_you_lose` (listener's side), local versus                  |
 * |                                 | `vo_player_1_wins`/`vo_player_2_wins`, drawn match `vo_draw`; +0.35 s       |
 * | a boss appears (hub guardian at | `vo_boss_warning` +0.6 s, once per boss and form; not while a form          |
 * | its versus, each story form)    | is transforming (it is called when the new form's fight starts)            |
 */
import type { AudioSnapshot, SoundEvent } from './audioTypes';

type Word = AudioSnapshot['countdown'];
type Ko = NonNullable<AudioSnapshot['ko']>;

export const KO_CALL_DELAY = .45, PERFECT_DELAY = 1.3, TIME_CALL_DELAY = .1, DRAW_AFTER_TIME_DELAY = 1, RESULT_DELAY = .35, BOSS_WARNING_DELAY = .6;
/** Modes whose fights have no winner to announce. */
const PRACTICE: readonly AudioSnapshot['mode'][] = ['dummy', 'guard', 'tutorial'];
/** A quiet frame returns this shared frozen array; callers only read it. */
const NO_EVENTS = Object.freeze([]) as readonly SoundEvent[] as SoundEvent[];
const finite = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) ? value : 0;

/** The round call for the countdown's '3', or null for a single-round fight. */
export function roundCall(match: AudioSnapshot['match']): SoundEvent['id'] | null {
    if (!match?.rounds) return null;
    const round = finite(match.round), w0 = finite(match.wins?.[0]), w1 = finite(match.wins?.[1]);
    if (round >= 3 || (w0 === 1 && w1 === 1)) return 'vo_final_round';
    return round === 2 ? 'vo_round_2' : 'vo_round_1';
}

export class AnnouncerTracker {
    private word: Word = null;
    private ko: Ko | null = null;
    /** The K.O. of the round now ending, kept for the result call. */
    private lastKo: Ko | null = null;
    private phase: AudioSnapshot['phase'] = null;
    /** The boss (id and form) last warned about; `bossSeen` is false when none is. */
    private bossSeen = false;
    private bossId: unknown = null;
    private bossForm: unknown = null;
    private out: SoundEvent[] | null = null;

    reset(): void {
        this.word = null; this.ko = null; this.lastKo = null; this.phase = null;
        this.bossSeen = false; this.bossId = null; this.bossForm = null;
    }

    /** One frame of calls. Never throws: a malformed snapshot is skipped (and forgotten). */
    collect(s: AudioSnapshot): SoundEvent[] {
        this.out = null;
        try {
            if (!s || !s.started) { this.reset(); return NO_EVENTS; }
            this.step(s);
        } catch {
            this.reset();
            this.out = null;
        }
        const out = this.out ?? NO_EVENTS;
        this.out = null;
        return out;
    }

    private push(id: SoundEvent['id'], delay?: number, legacy?: SoundEvent['legacy']): void {
        const event: SoundEvent = { id };
        if (delay !== undefined) event.delay = delay;
        if (legacy !== undefined) event.legacy = legacy;
        (this.out ??= []).push(event);
    }

    private step(s: AudioSnapshot): void {
        // Countdown words. The countdown is local presentation, so it is safe online too.
        if (s.countdown !== this.word && s.countdown !== null) {
            switch (s.countdown) {
                case '3': this.push('ui_countdown_tick'); this.push(roundCall(s.match) ?? 'vo_count_3'); break;
                case '2': this.push('ui_countdown_tick'); this.push('vo_count_2'); break;
                case '1': this.push('ui_countdown_tick'); this.push('vo_count_1'); break;
                case 'FIGHT!': this.push('vo_fight', undefined, 'roundStart'); break;
            }
        }
        this.word = s.countdown ?? null;

        // K.O. and time. Online only the confirmed result counts.
        const ko = s.ko && (s.mode !== 'online' || s.ko.confirmed) ? s.ko : null;
        if (ko && !this.ko && !PRACTICE.includes(s.mode)) {
            const winner = ko.winner === 0 || ko.winner === 1 ? ko.winner : 2;
            if (ko.byTime) {
                this.push('sfx_time_buzzer'); this.push('vo_time', TIME_CALL_DELAY);
                if (winner === 2) this.push('vo_draw', DRAW_AFTER_TIME_DELAY);
            } else this.push(winner === 2 ? 'vo_double_ko' : 'vo_ko', KO_CALL_DELAY);
            if (winner !== 2) {
                const hp = s.hp?.[winner], max = s.maxHp?.[winner];
                if (typeof hp === 'number' && typeof max === 'number' && hp > 0 && hp >= max) this.push('vo_perfect', PERFECT_DELAY);
            }
        }
        if (ko) this.lastKo = ko;
        this.ko = ko;

        // The result, once the match (or a single-round fight) is decided.
        if (s.phase === 'result' && this.phase !== 'result' && !s.boss?.transforming && !PRACTICE.includes(s.mode)) {
            const line = this.resultLine(s);
            if (line) this.push(line, RESULT_DELAY);
        }
        if (s.phase !== 'result' && this.phase === 'result') this.lastKo = null;
        this.phase = s.phase ?? null;

        // A boss: a hub guardian (a normal fight) once when it appears, each story form once its fight starts.
        const boss = s.boss;
        if (boss && !boss.transforming) {
            const form = boss.form ?? null;
            if (!this.bossSeen || boss.id !== this.bossId || form !== this.bossForm) this.push('vo_boss_warning', BOSS_WARNING_DELAY);
            this.bossSeen = true; this.bossId = boss.id; this.bossForm = form;
        } else if (!boss) this.bossSeen = false;
    }

    private resultLine(s: AudioSnapshot): SoundEvent['id'] | null {
        const match = s.match;
        if (match?.rounds && !match.complete) return null;
        const ko = this.lastKo;
        if (s.mode === 'online' && !ko) return null; // confirmed results only
        const w0 = finite(match?.wins?.[0]), w1 = finite(match?.wins?.[1]);
        const koWinner = ko ? (ko.winner === 0 || ko.winner === 1 ? ko.winner : 2) : null;
        const winner: 0 | 1 | 2 | null = match?.rounds ? w0 > w1 ? 0 : w1 > w0 ? 1 : 2 : koWinner;
        if (winner === null) return null;
        // A drawn round decided by the clock already said "Draw!".
        if (winner === 2) return ko?.byTime && koWinner === 2 && !match?.rounds ? null : 'vo_draw';
        if (s.mode === 'versus') return winner === 0 ? 'vo_player_1_wins' : 'vo_player_2_wins';
        const listener = s.listener === 1 ? 1 : 0;
        return winner === listener ? 'vo_you_win' : 'vo_you_lose';
    }
}
