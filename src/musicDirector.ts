// Music director (WP2 of docs/audio/SOUND_ARCHITECTURE.md §3). Pure: no Web Audio, no DOM, no wall clock.
// `update(snapshot)` runs once per rendered frame and returns what the engine should play. `track` and `bed`
// are always copied from `fightMusicCue(s.cue)`, so story music carry and every fight-song case hold by construction.
//
// Duck semantics the engine (WP1 `direct()`) is expected to follow:
// - `sceneDuckDb` is the sustained level of `duckScene` for the current state and modifiers.
// - Each `ducks` entry is a one-shot envelope on its node: ramp to `db` over `attack`, hold `hold` seconds, then
//   go back to the node's sustained level over `release` seconds (`'bar'`: wait for the next bar, then 0.3 s).
//   A positive `db` on `ambience` is a swell (the crowd on a KO).
// - `ambienceDuckDb` is the sustained level of the ambience duck (−10 dB while paused).
// Music stingers never overlap: each one's `delay` already waits for the stinger before it to end.
import { fightMusicCue, type FightBed, type MusicTrack, type RecordedBed } from './audio';
import type {
    AmbienceId, AudioSnapshot, BedClock, DuckRequest, LayerId, MusicDirective, MusicState, Scope, SoundEvent, SoundId, Weather, ZoneId,
} from './audioTypes';
import type { BossForm } from './storyBoss';

// ---------------------------------------------------------------------------------------------------------------
// Bar clock (§3.3). Also used by the engine to start layers on a bar.

export const BED_BPM: Record<RecordedBed, number> = { trenches: 128, city: 125, yacht: 125, castle: 125, verse: 125, bar: 125, ranch: 125, hatchery: 125 };
/** The boss layer is written at 125 BPM; the engine plays it at `bedBpm / BOSS_LAYER_BPM`. */
export const BOSS_LAYER_BPM = 125;
/** Layers are 8 bars long and phase-locked to the bed's 8-bar grid. */
export const LAYER_BARS = 8;

export function barPosition(c: BedClock, now: number): { bar: number; pos: number; index: number } {
    const bar = 60 / c.bpm * c.beatsPerBar, len = c.loopEnd - c.loopStart;
    const pos = (((now - c.startedAt) % len) + len) % len;     // seconds into the musical loop
    return { bar, pos, index: Math.floor(pos / bar + 1e-6) };   // index 0 = loop downbeat
}

export function nextLayerStart(c: BedClock, now: number, lookahead = 0.05): { at: number; offset: number } {
    const { bar, pos, index } = barPosition(c, now);
    let next = index + 1, at = now + (next * bar - pos);
    if (at - now < lookahead) { next++; at += bar; }
    return { at, offset: (next % LAYER_BARS) * bar };
}

// ---------------------------------------------------------------------------------------------------------------
// Zone helpers. `RecordedBed` names (city, castle) differ from `stageZone()` ids (circuit, throne) only in the scope.

const BED_ZONE: Record<RecordedBed, ZoneId> = { trenches: 'trenches', city: 'circuit', yacht: 'yacht', castle: 'throne', bar: 'bar', verse: 'verse', hatchery: 'hatchery', ranch: 'ranch' };
export const zoneScope = (zone: RecordedBed): Scope => `zone:${BED_ZONE[zone]}`;
export const zoneLayer = (zone: RecordedBed): LayerId => `mus_layer_${zone}`;
export const zoneAmbience = (zone: RecordedBed): AmbienceId => `amb_${zone}`;
export const zoneCrowd = (zone: RecordedBed): AmbienceId => `amb_crowd_${zone}`;
export const zoneVictory = (zone: RecordedBed): SoundId => `mus_stinger_victory_${zone}`;

/**
 * Weather overlay for a story location title (or, outside story, the stage name), limited by zone (SOUND_MAP Ambience).
 * Checked in this order: storm, snow/wind (not in the Hatchery or Verse), night insects (Ranch, Yacht, Bar only), rain.
 */
export function weatherFor(title: string, zone: RecordedBed | null): Weather | null {
    if (/storm|squall/i.test(title)) return 'storm';
    if (/snow|frost|winter/i.test(title) && zone !== 'hatchery' && zone !== 'verse') return 'snow_wind';
    if (/moonlit|moon|lantern|starlit|moonflower/i.test(title) && (zone === 'ranch' || zone === 'yacht' || zone === 'bar')) return 'night_insects';
    if (/\brain\b|monsoon|spillway/i.test(title)) return 'rain';
    return null;
}

// ---------------------------------------------------------------------------------------------------------------
// Tuning (seconds, fractions of max health, dB).

/** Below this share of health the listener's fighter gets the low-pass and heartbeat... */
export const LOW_HEALTH_AT = 0.25;
/** ...and keeps them until it is back at or above this share (hysteresis). */
export const LOW_HEALTH_EXIT = 0.30;
export const LOW_HEALTH_LOWPASS_HZ = 1200;
export const PAUSE_LOWPASS_HZ = 1800;
export const PAUSE_DUCK_DB = -6;
/** Single-round fights turn intense below this share of health for either fighter, or under INTENSE_SECONDS on the clock. */
export const INTENSE_HP = 0.35;
export const INTENSE_SECONDS = 15;
/** A guardian boss switches to the boss layer when the rival drops below this share of health. */
export const GUARDIAN_P2_AT = 0.40;
/** Forms whose defeat ends the chain (`boss_defeated`). Giant transforms into Mecha instead. */
export const LAST_BOSS_FORMS: readonly BossForm[] = ['vmu', 'mecha', 'art', 'dragon', 'juicy'];

/** Round wins that take a best-of-3 match. */
export const MATCH_WINS = 2;
/** Stinger lengths (manifest `duration_seconds`). Stingers never overlap: a later one waits for the one playing. */
export const STINGER_SECONDS: Readonly<Partial<Record<SoundId, number>>> = {
    mus_stinger_versus: 4, mus_stinger_story_encounter: 4, mus_stinger_final_round: 3, mus_stinger_time_up: 3,
    mus_stinger_perfect: 3, mus_stinger_round_win: 3, mus_stinger_victory: 5, mus_stinger_defeat: 5,
    mus_stinger_boss_intro: 5, mus_stinger_boss_defeated: 7, mus_stinger_chapter_clear: 7,
};
export const stingerSeconds = (id: SoundId) => STINGER_SECONDS[id] ?? (id.startsWith('mus_stinger_victory_') ? 5 : 0);
/** The boss-intro dip holds this long before the fight can release it on a bar (§3.2). */
export const BOSS_INTRO_SECONDS = 2.4;
export const PAUSE_AMBIENCE_DUCK_DB = -10;
export const STINGER_DUCK_DB = -8;
export const BOSS_DUCK_DB = -18;
export const SECOND_TRANSFORM_DUCK_DB = -12;

/** KO timeline (§6), offsets from the KO frame. */
export const KO_TIMELINE = {
    nearSilenceDb: -30, nearSilenceAttack: 0.025, nearSilenceHold: 0.30, nearSilenceRelease: 0.4,
    /** The bed under the outro after the near-silence. */
    outroDuckDb: -12,
    boom: 0.22, vmuBoom: 0.30,
    crowdRoar: 0.9, crowdSwellDb: 4, crowdSwellAttack: 0.15, crowdSwellHold: 2, crowdSwellRelease: 1,
    roundWin: 1.3, perfect: 1.3, bossDefeated: 1.2,
} as const;
/** A result that is already showing when a KO is confirmed (online) waits for the near-silence. */
export const RESULT_AFTER_KO = 0.5;
/** A transform riser that starts with a KO waits until the near-silence is over. */
export const RISER_AFTER_KO = 0.6;
/** Guardian phase 2 has no cutscene: the transform hit lands at the end of the riser. */
export const GUARDIAN_HIT_DELAY = 2.4;

// ---------------------------------------------------------------------------------------------------------------

const FIGHTING: ReadonlySet<MusicState> = new Set(['fight', 'final_round', 'boss_p1', 'boss_p2']);
const RESULTS: ReadonlySet<MusicState> = new Set(['victory', 'defeat', 'draw_end']);
/** States with no fight on screen: a versus card or a fight starting from them is a fresh encounter. */
const FRESH: ReadonlySet<MusicState> = new Set(['silent', 'menu', 'story_map']);

/** A one-shot, with its delay rounded to the millisecond. */
const cue = (id: SoundId, delay = 0): SoundEvent => {
    const ms = Math.round(delay * 1000) / 1000;
    return ms > 0 ? { id, delay: ms } : { id };
};

/** Whether the best-of-3 round is a final round or match point, or a single-round fight is close to its end. */
export function intense(s: AudioSnapshot): boolean {
    const m = s.match;
    // Best-of-3: only a true final round, both sides one win from the match (1–1). Match point alone or a drawn round is not.
    if (m?.rounds) return m.wins[0] === MATCH_WINS - 1 && m.wins[1] === MATCH_WINS - 1;
    const share = Math.min(s.hp[0] / Math.max(1, s.maxHp[0]), s.hp[1] / Math.max(1, s.maxHp[1]));
    return share < INTENSE_HP || (m !== null && m.remaining !== null && m.remaining < INTENSE_SECONDS);
}

export class MusicDirector {
    private state: MusicState = 'silent';
    private enteredAt = 0;
    /** The versus card that is open has been answered (stinger fired); cleared when it closes. */
    private versusAnswered = false;
    private koSeen = false;
    private koAt = 0;
    private koWinner: 0 | 1 | 2 = 2;
    /** The perfect stinger played on this KO (it stands in for the round-win stinger). */
    private koPerfect = false;
    /** When the last queued stinger ends. */
    private stingerUntil = 0;
    private lowHealth = false;
    private transforming = false;
    /** Duck held while the current transform plays, and whether it is the VMU blackout entry. */
    private transformDuck = 0;
    private vmuEntry = false;
    /** Chain bosses whose intro already played (a gauntlet's later bouts get none). Cleared at the menu and story map. */
    private introduced = new Set<string>();
    private scopes: Scope[] = ['boot'];

    reset(): void {
        this.state = 'silent'; this.enteredAt = 0;
        this.versusAnswered = false;
        this.koSeen = false; this.koAt = 0; this.koWinner = 2; this.koPerfect = false; this.stingerUntil = 0;
        this.lowHealth = false;
        this.transforming = false; this.transformDuck = 0; this.vmuEntry = false;
        this.introduced.clear();
        this.scopes = ['boot'];
    }

    update(s: AudioSnapshot): MusicDirective {
        const { track, bed } = fightMusicCue(s.cue);
        const cues: SoundEvent[] = [], ducks: DuckRequest[] = [];
        // The feedback window freezes everything. The state machine waits (edges that happen meanwhile fire after it),
        // and the loaded scopes stay so the fight does not reload when it resumes.
        if (s.cue.feedbackHold) return { ...silentDirective(track, bed), scopes: [...this.scopes] };
        this.step(s, track, cues, ducks);
        const d = this.directive(s, track, bed, cues, ducks);
        this.scopes = d.scopes;
        return d;
    }

    /** Queue a music stinger: it starts at `now + delay`, or when the one playing ends. */
    private sting(cues: SoundEvent[], id: SoundId, now: number, delay = 0): void {
        const start = Math.max(now + delay, this.stingerUntil);
        cues.push(cue(id, start - now));
        this.stingerUntil = start + stingerSeconds(id);
    }

    private enter(state: MusicState, now: number): void {
        this.state = state; this.enteredAt = now;
    }

    /** Wins from the listener's point of view; in local versus any decisive result counts. */
    private wins(s: AudioSnapshot, winner: 0 | 1 | 2): boolean {
        if (winner === 2) return false;
        return s.listener === null ? true : winner === s.listener;
    }

    private step(s: AudioSnapshot, track: MusicTrack | null, cues: SoundEvent[], ducks: DuckRequest[]): void {
        const now = s.now;
        const ko = s.ko && (s.mode !== 'online' || s.ko.confirmed) ? s.ko : null;
        const chain = s.boss?.kind === 'chain';
        const transforming = chain && !!s.boss?.transforming;
        const rise = transforming && !this.transforming, fall = !transforming && this.transforming;
        this.transforming = transforming;
        const koEdge = !!ko && !this.koSeen;
        this.koSeen = !!ko;
        if (!s.versusOpen) this.versusAnswered = false;

        if (track === 'menu') {
            if (this.state !== 'menu') this.enter('menu', now);
            this.lowHealth = false; this.versusAnswered = false; this.introduced.clear(); this.vmuEntry = false;
            return;
        }
        if (track === 'story') {
            if (this.state !== 'story_map') this.enter('story_map', now);
            this.lowHealth = false; this.versusAnswered = false; this.introduced.clear(); this.vmuEntry = false;
            return;
        }

        // 1. KO (confirmed online).
        if (koEdge && FIGHTING.has(this.state)) {
            const form = s.boss?.form ?? null;
            const bossDown = chain && form !== null && LAST_BOSS_FORMS.includes(form) && this.wins(s, ko!.winner);
            this.koAt = now; this.koWinner = ko!.winner; this.lowHealth = false;
            // Perfect: the listener (anyone in local versus) wins at full health. Chain bosses have their own stingers.
            const w = ko!.winner;
            this.koPerfect = !chain && w !== 2 && this.wins(s, w) && s.hp[w] >= s.maxHp[w];
            this.enter(bossDown ? 'boss_defeated' : 'ko', now);
            const t = KO_TIMELINE;
            ducks.push({ node: 'scene', db: t.nearSilenceDb, attack: t.nearSilenceAttack, hold: t.nearSilenceHold, release: t.nearSilenceRelease });
            if (s.zone) ducks.push({ node: 'ambience', db: t.crowdSwellDb, attack: t.crowdSwellAttack, hold: t.crowdSwellHold, release: t.crowdSwellRelease });
            if (ko!.byTime) this.sting(cues, 'mus_stinger_time_up', now);
            else if (bossDown) cues.push(cue('sfx_boss_defeat_explosion', form === 'vmu' ? t.vmuBoom : t.boom));
            else cues.push(cue('sfx_ko_slowmo_boom', t.boom));
            if (s.zone && !ko!.byTime) cues.push(cue('sfx_crowd_roar_ko', t.crowdRoar));
            if (bossDown) this.sting(cues, 'mus_stinger_boss_defeated', now, t.bossDefeated);
            if (this.koPerfect) this.sting(cues, 'mus_stinger_perfect', now, t.perfect);
        }

        // 2. Chain transforms: a form reveal after a won bout, a second transform, or the VMU blackout entry.
        if (rise) {
            const vmu = this.state === 'boss_defeated' || !(FIGHTING.has(this.state) || this.state === 'ko');
            this.vmuEntry = vmu;
            if (vmu) {
                this.sting(cues, 'mus_stinger_boss_intro', now);
                cues.push(cue('sfx_boss_intro_roar'));
                this.transformDuck = BOSS_DUCK_DB;
            } else {
                const delay = this.state === 'ko' ? Math.max(0, this.koAt + RISER_AFTER_KO - now) : 0;
                cues.push(cue('sfx_boss_phase_riser', delay));
                this.transformDuck = s.boss?.form ? SECOND_TRANSFORM_DUCK_DB : BOSS_DUCK_DB;
            }
            this.lowHealth = false;
            this.enter('boss_p2', now);
        }
        if (fall) {
            if (!this.vmuEntry) cues.push(cue('sfx_boss_transform_hit'));
            ducks.push({ node: 'scene', db: this.transformDuck, attack: 0, hold: 0, release: 'bar' });
            this.vmuEntry = false; this.transformDuck = 0;
        }
        if (transforming) return;

        // 3. A versus card opens (each bout, each best-of-3 round).
        if (s.started && s.versusOpen && !this.versusAnswered) {
            this.versusAnswered = true; this.lowHealth = false;
            const boss = s.boss;
            if (boss && (boss.kind === 'guardian' || !this.introduced.has(boss.id))) {
                this.introduced.add(boss.id);
                this.sting(cues, 'mus_stinger_boss_intro', now);
                cues.push(cue('sfx_boss_intro_roar'));
                this.enter('boss_intro', now);
            } else {
                this.sting(cues, s.mode === 'story' && FRESH.has(this.state) ? 'mus_stinger_story_encounter' : 'mus_stinger_versus', now);
                this.enter('versus', now);
            }
            return;
        }

        const fightStarting = s.started && !s.versusOpen && !ko && (s.phase === 'fight' || s.countdown !== null);
        switch (this.state) {
            case 'versus':
                if (fightStarting) this.enterFight(s, cues);
                break;
            case 'boss_intro':
                if (now - this.enteredAt >= BOSS_INTRO_SECONDS && !s.versusOpen && (s.phase === 'fight' || s.phase === 'intro' || s.countdown !== null)) {
                    ducks.push({ node: 'scene', db: BOSS_DUCK_DB, attack: 0, hold: 0, release: 'bar' });
                    this.enterFight(s, cues);
                }
                break;
            case 'fight':
                if (intense(s)) { this.sting(cues, 'mus_stinger_final_round', now); this.enter('final_round', now); }
                break;
            case 'boss_p1': {
                const rival = s.listener === 1 ? 0 : 1;
                if (s.boss?.kind === 'guardian' && s.hp[rival] / Math.max(1, s.maxHp[rival]) < GUARDIAN_P2_AT) {
                    cues.push(cue('sfx_boss_phase_riser'), cue('sfx_boss_transform_hit', GUARDIAN_HIT_DELAY));
                    this.enter('boss_p2', now);
                }
                break;
            }
            case 'boss_defeated':
                // The boss stinger replaces the result stinger. A carried bed comes back once it has played.
                if (s.phase === 'result' && s.cue.carryFight && now - this.koAt >= KO_TIMELINE.bossDefeated && now >= this.stingerUntil) this.enter('carry', now);
                else if (fightStarting) this.enterFight(s, cues);
                break;
            case 'ko':
                if (ko && s.phase === 'result' && now - this.koAt >= RESULT_AFTER_KO) this.result(s, cues);
                else if (ko && s.match?.rounds && !s.match.complete && now - this.koAt >= KO_TIMELINE.roundWin) {
                    if (this.wins(s, this.koWinner) && !this.koPerfect) this.sting(cues, 'mus_stinger_round_win', now);
                    this.enter('round_end', now);
                } else if (fightStarting) this.enterFight(s, cues);
                break;
            case 'victory':
            case 'defeat':
            case 'draw_end':
                if (fightStarting) this.enterFight(s, cues);
                else if (s.cue.carryFight && now >= this.stingerUntil) this.enter('carry', now);
                break;
            case 'silent':
            case 'menu':
            case 'story_map':
            case 'round_end':
            case 'carry':
                if (fightStarting) this.enterFight(s, cues);
                break;
            default: // final_round, boss_p2: latched until the KO
        }
    }

    private enterFight(s: AudioSnapshot, cues: SoundEvent[]): void {
        this.lowHealth = false;
        if (s.boss) { this.enter(s.boss.form ? 'boss_p2' : 'boss_p1', s.now); return; }
        if (intense(s)) { this.sting(cues, 'mus_stinger_final_round', s.now); this.enter('final_round', s.now); return; }
        this.enter('fight', s.now);
    }

    private result(s: AudioSnapshot, cues: SoundEvent[]): void {
        const m = s.match;
        const winner: 0 | 1 | 2 = m?.rounds && m.complete ? (m.wins[0] > m.wins[1] ? 0 : m.wins[1] > m.wins[0] ? 1 : 2) : this.koWinner;
        if (winner === 2) { this.enter('draw_end', s.now); return; }
        if (this.wins(s, winner)) {
            this.sting(cues, s.zone ? zoneVictory(s.zone) : 'mus_stinger_victory', s.now);
            this.enter('victory', s.now);
        } else {
            this.sting(cues, 'mus_stinger_defeat', s.now);
            this.enter('defeat', s.now);
        }
    }

    private directive(s: AudioSnapshot, track: MusicTrack | null, bed: FightBed, cues: SoundEvent[], ducks: DuckRequest[]): MusicDirective {
        const state = this.state, now = s.now;
        const recorded = bed !== 'synth' && track === 'fight' ? bed : null;
        const fighting = FIGHTING.has(state);

        let layer: LayerId | null = null;
        if (recorded && (state === 'final_round' || state === 'boss_p1')) layer = zoneLayer(recorded);
        if (recorded && state === 'boss_p2') layer = 'mus_layer_boss';

        // Low health (listener only, with hysteresis), in fight states.
        let lowpassHz: number | null = null, heartbeat = 0;
        if (fighting && s.listener !== null) {
            const share = s.hp[s.listener] / Math.max(1, s.maxHp[s.listener]);
            if (share < LOW_HEALTH_AT) this.lowHealth = true;
            else if (share >= LOW_HEALTH_EXIT) this.lowHealth = false;
            if (this.lowHealth) {
                lowpassHz = LOW_HEALTH_LOWPASS_HZ;
                heartbeat = Math.min(1.25, Math.max(1, 1 + 0.25 * (1 - share / LOW_HEALTH_AT)));
            }
        } else if (!fighting) this.lowHealth = false;

        let sceneDuckDb = 0;
        // A stinger over a playing bed dips it until the queued stingers end.
        if (state === 'versus' && now < this.stingerUntil) sceneDuckDb = STINGER_DUCK_DB;
        if (state === 'boss_intro') sceneDuckDb = BOSS_DUCK_DB;
        if (state === 'ko' || state === 'boss_defeated') sceneDuckDb = KO_TIMELINE.outroDuckDb;
        if (state === 'round_end') sceneDuckDb = STINGER_DUCK_DB;
        if (RESULTS.has(state) && s.cue.carryFight && now < this.stingerUntil) sceneDuckDb = STINGER_DUCK_DB;
        if (this.transforming) sceneDuckDb = Math.min(sceneDuckDb, this.transformDuck);

        const onScreen = state !== 'silent' && state !== 'menu' && state !== 'story_map';
        const ambienceDuckDb = s.paused && onScreen ? PAUSE_AMBIENCE_DUCK_DB : 0;
        if (s.paused && onScreen) {
            lowpassHz = Math.min(lowpassHz ?? Infinity, PAUSE_LOWPASS_HZ);
            sceneDuckDb = Math.min(sceneDuckDb, PAUSE_DUCK_DB);
        }

        // Ambience: the zone bed from the versus card to the result (and on under carry); the crowd from FIGHT! to the result.
        let ambience: MusicDirective['ambience'] = null;
        const over = state === 'boss_defeated' && s.phase === 'result';
        const ambienceOn = state === 'versus' || state === 'boss_intro' || fighting || state === 'ko' || state === 'round_end' || state === 'carry'
            || (state === 'boss_defeated' && (!over || !!s.cue.carryFight)) || (RESULTS.has(state) && !!s.cue.carryFight);
        if (s.zone && ambienceOn && !(this.transforming && this.vmuEntry)) {
            const crowdOn = (fighting && s.phase === 'fight') || state === 'ko' || state === 'round_end' || (state === 'boss_defeated' && !over);
            ambience = { bed: zoneAmbience(s.zone), crowd: crowdOn ? zoneCrowd(s.zone) : null, weather: s.weather };
        }

        const scopes = new Set<Scope>(['boot']);
        if (track === 'story' || s.mode === 'story') scopes.add('story');
        if (onScreen) {
            if (s.zone) scopes.add(zoneScope(s.zone));
            if (recorded) scopes.add(zoneScope(recorded));
            if (s.zone && s.weather) scopes.add('weather');
        }
        if (s.boss) {
            scopes.add('boss');
            for (const form of bossFormScopes(s.boss.form)) scopes.add(form);
        }

        return { state, track, bed, layer, ambience, lowpassHz, heartbeat, sceneDuckDb, ambienceDuckDb, cues, ducks, scopes: [...scopes] };
    }
}

/** Form scopes: the form's own plus the shared form packs in the manifest (mecha servo, giant steps, dragon roar). */
export function bossFormScopes(form: BossForm | null): Scope[] {
    if (!form) return [];
    const extra: Record<BossForm, BossForm[]> = { giant: ['giant', 'mecha'], mecha: ['mecha'], juicy: ['mecha'], vmu: ['mecha'], dragon: ['dragon'], art: ['giant'] };
    return [...new Set<BossForm>([form, ...extra[form]])].map(f => `boss:${f}` as Scope);
}

function silentDirective(track: MusicTrack | null, bed: FightBed): MusicDirective {
    return { state: 'silent', track, bed, layer: null, ambience: null, lowpassHz: null, heartbeat: 0, sceneDuckDb: 0, ambienceDuckDb: 0, cues: [], ducks: [], scopes: [] };
}
