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

/** The round call for the countdown's '3', or null for a single-round fight. */
export function roundCall(match: AudioSnapshot['match']): SoundEvent['id'] | null {
    if (!match?.rounds) return null;
    if (match.round >= 3 || (match.wins[0] === 1 && match.wins[1] === 1)) return 'vo_final_round';
    return match.round === 2 ? 'vo_round_2' : 'vo_round_1';
}

export class AnnouncerTracker {
    private word: Word = null;
    private ko: Ko | null = null;
    /** The K.O. of the round now ending, kept for the result call. */
    private lastKo: Ko | null = null;
    private phase: AudioSnapshot['phase'] = null;
    private boss: string | null = null;

    reset(): void {
        this.word = null; this.ko = null; this.lastKo = null; this.phase = null; this.boss = null;
    }

    collect(s: AudioSnapshot): SoundEvent[] {
        if (!s.started) { this.reset(); return []; }
        const out: SoundEvent[] = [];

        // Countdown words. The countdown is local presentation, so it is safe online too.
        if (s.countdown !== this.word && s.countdown !== null) {
            switch (s.countdown) {
                case '3': {
                    const call = roundCall(s.match);
                    out.push({ id: 'ui_countdown_tick' }, { id: call ?? 'vo_count_3' });
                    break;
                }
                case '2': out.push({ id: 'ui_countdown_tick' }, { id: 'vo_count_2' }); break;
                case '1': out.push({ id: 'ui_countdown_tick' }, { id: 'vo_count_1' }); break;
                case 'FIGHT!': out.push({ id: 'vo_fight', legacy: 'roundStart' }); break;
            }
        }
        this.word = s.countdown;

        // K.O. and time. Online only the confirmed result counts.
        const ko = s.ko && (s.mode !== 'online' || s.ko.confirmed) ? s.ko : null;
        if (ko && !this.ko && !PRACTICE.includes(s.mode)) {
            if (ko.byTime) {
                out.push({ id: 'sfx_time_buzzer' }, { id: 'vo_time', delay: TIME_CALL_DELAY });
                if (ko.winner === 2) out.push({ id: 'vo_draw', delay: DRAW_AFTER_TIME_DELAY });
            } else out.push({ id: ko.winner === 2 ? 'vo_double_ko' : 'vo_ko', delay: KO_CALL_DELAY });
            if (ko.winner !== 2 && s.hp[ko.winner] > 0 && s.hp[ko.winner] >= s.maxHp[ko.winner]) out.push({ id: 'vo_perfect', delay: PERFECT_DELAY });
        }
        if (ko) this.lastKo = ko;
        this.ko = ko;

        // The result, once the match (or a single-round fight) is decided.
        if (s.phase === 'result' && this.phase !== 'result' && !s.boss?.transforming && !PRACTICE.includes(s.mode)) {
            const line = this.resultLine(s);
            if (line) out.push({ id: line, delay: RESULT_DELAY });
        }
        if (s.phase !== 'result' && this.phase === 'result') this.lastKo = null;
        this.phase = s.phase;

        // A boss: a hub guardian (a normal fight) once when it appears, each story form once its fight starts.
        const boss = s.boss && !s.boss.transforming ? `${s.boss.id}|${s.boss.form ?? ''}` : null;
        if (boss && boss !== this.boss) out.push({ id: 'vo_boss_warning', delay: BOSS_WARNING_DELAY });
        if (boss || !s.boss) this.boss = boss;
        return out;
    }

    private resultLine(s: AudioSnapshot): SoundEvent['id'] | null {
        const match = s.match;
        if (match?.rounds && !match.complete) return null;
        const ko = this.lastKo;
        if (s.mode === 'online' && !ko) return null; // confirmed results only
        const winner: 0 | 1 | 2 | null = match?.rounds
            ? match.wins[0] > match.wins[1] ? 0 : match.wins[1] > match.wins[0] ? 1 : 2
            : ko?.winner ?? null;
        if (winner === null) return null;
        // A drawn round decided by the clock already said "Draw!".
        if (winner === 2) return ko?.byTime && ko.winner === 2 && !match?.rounds ? null : 'vo_draw';
        if (s.mode === 'versus') return winner === 0 ? 'vo_player_1_wins' : 'vo_player_2_wins';
        const listener = s.listener ?? 0;
        return winner === listener ? 'vo_you_win' : 'vo_you_lose';
    }
}
