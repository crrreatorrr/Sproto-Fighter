// Music director (WP2 of docs/audio/SOUND_ARCHITECTURE.md §3). Pure: no Web Audio, no DOM, no wall clock.
// `update(snapshot)` runs once per rendered frame and returns what the engine should play. `track` and `bed`
// are always copied from `fightMusicCue(s.cue)`, so story music carry and every fight-song case hold by construction.
//
// Duck semantics the engine (WP1 `direct()`) is expected to follow:
// - `sceneDuckDb` is the sustained level of `duckScene` for the current state and modifiers.
// - Each `ducks` entry is a one-shot envelope on its node: ramp to `db` over `attack`, hold `hold` seconds, then
//   go back to the node's sustained level over `release` seconds (`'bar'`: wait for the next bar, then 0.3 s).
//   A `scene` entry names the level the bed goes to (the engine applies the difference from `sceneDuckDb`).
//   A positive `db` on `ambience` is a swell (the crowd on a KO).
// - `ambienceDuckDb` is the sustained level of the ambience duck (−10 dB while paused).
// Music stingers never overlap: each one's `delay` already waits for the stinger before it to end.
// Every stinger and riser has a duck (STINGER_DUCKS, RISER_DUCK, TRANSFORM_DUCK): either the state's sustained level
// already holds the bed at or below it, or the director sends a one-shot `scene` duck as the stinger starts.
//
// Robustness: update() never throws. Odd snapshots (NaN health, unknown zone/form/winner, a clock that runs
// backwards) are read defensively, and a frame with nothing new returns the previous (frozen) directive.
import { fightMusicCue, type FightBed, type MusicCueInput, type MusicTrack, type RecordedBed } from './audio';
import {
    SOUND_IDS,
    type AmbienceId, type AudioSnapshot, type BedClock, type DuckRequest, type LayerId, type MusicDirective, type MusicState, type Scope,
    type SoundEvent, type SoundId, type Weather, type ZoneId,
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
const isRecordedBed = (value: unknown): value is RecordedBed => typeof value === 'string' && Object.prototype.hasOwnProperty.call(BED_ZONE, value);
const WEATHERS: readonly Weather[] = ['rain', 'storm', 'snow_wind', 'night_insects'];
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
    if (typeof title !== 'string') return null;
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
/** ...and keeps them until it is back above this share (hysteresis; AUDIO_SPEC §9: enter below 25 %, exit above 30 %). */
export const LOW_HEALTH_EXIT = 0.30;
export const LOW_HEALTH_LOWPASS_HZ = 1200;
/** Pause (AUDIO_SPEC §9): music −8 dB under a 900 Hz low-pass, ambience −10 dB. */
export const PAUSE_LOWPASS_HZ = 900;
export const PAUSE_DUCK_DB = -8;
/** Single-round fights turn intense below this share of health for either fighter, or under INTENSE_SECONDS on the clock. */
export const INTENSE_HP = 0.35;
export const INTENSE_SECONDS = 15;
/**
 * "Last hit" tension: in a deciding situation (the K.O. would end the match: a single-round fight, a boss form, or a
 * best-of-3 round the other side wins the match with), a side at or below this share of health is one heavy hit
 * (95 of 1000 before style scaling) from the end. The bed dips LAST_HIT_DUCK_DB and the heartbeat runs at
 * LAST_HIT_HEARTBEAT, for every listener, until the K.O. (then the KO near-silence takes over) or until every
 * deciding side is back at LAST_HIT_EXIT (hysteresis).
 */
export const LAST_HIT_AT = 0.12;
export const LAST_HIT_EXIT = 0.16;
export const LAST_HIT_DUCK_DB = -4;
export const LAST_HIT_HEARTBEAT = 1.25;
/** A guardian boss switches to the boss layer when the rival drops below this share of health. */
export const GUARDIAN_P2_AT = 0.40;
/** Forms whose defeat ends the chain (`boss_defeated`). Giant transforms into Mecha instead. */
export const LAST_BOSS_FORMS: readonly BossForm[] = ['vmu', 'mecha', 'art', 'dragon', 'juicy'];
const BOSS_FORMS: readonly BossForm[] = ['giant', 'mecha', 'dragon', 'juicy', 'art', 'vmu'];
const isBossForm = (value: unknown): value is BossForm => typeof value === 'string' && (BOSS_FORMS as readonly string[]).includes(value);
/** Modes with no K.O. to build to: no last-hit tension. */
const PRACTICE: ReadonlySet<AudioSnapshot['mode']> = new Set(['dummy', 'guard', 'tutorial']);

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

/**
 * KO timeline (§6), offsets from the KO frame. The final-blow near-silence follows AUDIO_SPEC §9: music and ambience
 * to −30 dB in 10 ms, held 220 ms (the boom lands as it lets go; VMU, whose explosion waits until 0.30 s, holds 300 ms),
 * released over 300 ms. The crowd swell starts once the ambience near-silence is fully released (a swell never
 * fights a cut: with keyed deepest-wins ducks it would only apply after it anyway).
 */
export const KO_TIMELINE = {
    nearSilenceDb: -30, nearSilenceAttack: 0.01, nearSilenceHold: 0.22, vmuNearSilenceHold: 0.30, nearSilenceRelease: 0.3,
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
/** Guardians fought in front of a crowd (§5: Captain Green's yacht, Pissing Sproto's bar) get a cheer on a win. */
export const GUARDIAN_CHEER_ZONES: readonly RecordedBed[] = ['yacht', 'bar'];
export const GUARDIAN_CHEER_DELAY = 0.2;

// ---------------------------------------------------------------------------------------------------------------
// Ducks of the stingers and risers (§6). `db` is the level the bed goes to; `attack`, `hold` and `release` in seconds.

/** `hold` runs from the sound's start to the start of the release (a stinger's length; a riser until its hit). */
export interface DuckSpec { readonly db: number; readonly attack: number; readonly hold: number; readonly release: number | 'bar' }
export type StingerId = Extract<SoundId, `mus_stinger_${string}`>;
/** A stinger over a playing bed: −8 dB, 50 ms attack, held for the stinger, 500 ms release. */
export const STINGER_DUCK = { db: STINGER_DUCK_DB, attack: 0.05, release: 0.5 } as const;
const STINGER_IDS = SOUND_IDS.filter((id): id is StingerId => id.startsWith('mus_stinger_'));
/**
 * Every music stinger's duck. Most are STINGER_DUCK held for the stinger's length. Two are held by the state instead:
 * - the boss intro is the `boss_intro` state's −18 dB (and the VMU blackout's transform dip), at least
 *   BOSS_INTRO_SECONDS, released on the bar when the fight starts;
 * - the boss-defeated stinger plays inside `boss_defeated`, which holds the bed at the KO outro level (−12 dB).
 * `mus_stinger_chapter_clear` is played by storyMode over the story map (not by the director), so nothing here
 * ducks it: the spec is what a catalog `duck` entry for it should say.
 */
export const STINGER_DUCKS: Readonly<Record<StingerId, DuckSpec>> = Object.freeze(Object.fromEntries(STINGER_IDS.map(id => [id,
    Object.freeze(id === 'mus_stinger_boss_intro' ? { db: BOSS_DUCK_DB, attack: 0.08, hold: BOSS_INTRO_SECONDS, release: 'bar' as const }
        : id === 'mus_stinger_boss_defeated' ? { db: KO_TIMELINE.outroDuckDb, attack: STINGER_DUCK.attack, hold: stingerSeconds(id), release: STINGER_DUCK.release }
            : { db: STINGER_DUCK.db, attack: STINGER_DUCK.attack, hold: stingerSeconds(id), release: STINGER_DUCK.release }),
])) as Record<StingerId, DuckSpec>);
/** A guardian's phase riser (no cutscene): −12 dB, 80 ms attack, held until the transform hit, released on the bar. */
export const RISER_DUCK: DuckSpec = Object.freeze({ db: SECOND_TRANSFORM_DUCK_DB, attack: 0.08, hold: GUARDIAN_HIT_DELAY, release: 'bar' });
/**
 * A chain transform (riser, cutscene, transform hit): the dip is the sustained level while `boss.transforming`
 * (−18 dB for the first form and the VMU blackout entry, −12 dB for a second transform), then a one-shot at that
 * depth hands it over and releases on the next bar as the form fight starts.
 */
export const TRANSFORM_DUCK = Object.freeze({ first: BOSS_DUCK_DB, second: SECOND_TRANSFORM_DUCK_DB, vmuEntry: BOSS_DUCK_DB, release: 'bar' as const });

// ---------------------------------------------------------------------------------------------------------------

const FIGHTING: ReadonlySet<MusicState> = new Set(['fight', 'final_round', 'boss_p1', 'boss_p2']);
const RESULTS: ReadonlySet<MusicState> = new Set(['victory', 'defeat', 'draw_end']);
/** States with no fight on screen: a versus card or a fight starting from them is a fresh encounter. */
const FRESH: ReadonlySet<MusicState> = new Set(['silent', 'menu', 'story_map']);

/** Shared empty outputs: a frame with nothing to fire allocates nothing. The engine only reads them. */
const NO_CUES = Object.freeze([]) as readonly SoundEvent[] as SoundEvent[];
const NO_DUCKS = Object.freeze([]) as readonly DuckRequest[] as DuckRequest[];
const NO_SCOPES = Object.freeze([]) as readonly Scope[] as Scope[];

/** A one-shot, with its delay rounded to the millisecond. */
const cue = (id: SoundId, delay = 0): SoundEvent => {
    const ms = Math.round(delay * 1000) / 1000;
    return ms > 0 ? { id, delay: ms } : { id };
};

/** Share of health of side `i` in 0..1. Missing, NaN or non-positive maximums read as full health. */
export function hpShare(s: Pick<AudioSnapshot, 'hp' | 'maxHp'>, i: 0 | 1): number {
    const hp = s.hp?.[i], max = s.maxHp?.[i] ?? 1000;
    if (typeof hp !== 'number' || !Number.isFinite(hp) || typeof max !== 'number' || !Number.isFinite(max) || max <= 0) return 1;
    return Math.min(1, Math.max(0, hp / max));
}
const winsOf = (m: AudioSnapshot['match'], i: 0 | 1): number => {
    const w = m?.wins?.[i];
    return typeof w === 'number' && Number.isFinite(w) ? w : 0;
};
const listenerOf = (s: AudioSnapshot): 0 | 1 | null => s.listener === 0 || s.listener === 1 ? s.listener : null;

/** Whether the best-of-3 round is a final round or match point, or a single-round fight is close to its end. */
export function intense(s: AudioSnapshot): boolean {
    const m = s.match;
    // Best-of-3: only a true final round, both sides one win from the match (1–1). Match point alone or a drawn round is not.
    if (m?.rounds) return winsOf(m, 0) === MATCH_WINS - 1 && winsOf(m, 1) === MATCH_WINS - 1;
    const share = Math.min(hpShare(s, 0), hpShare(s, 1));
    const remaining = m?.remaining;
    return share < INTENSE_HP || (typeof remaining === 'number' && remaining < INTENSE_SECONDS);
}

/** Whether a K.O. of side `i` would decide the match (single-round fights and boss forms always do). */
export function koDecides(s: AudioSnapshot, i: 0 | 1): boolean {
    const m = s.match;
    return !m?.rounds || winsOf(m, i === 0 ? 1 : 0) >= MATCH_WINS - 1;
}

/** The director's directive, with the last-hit tension shown (the engine reads only the MusicDirective fields). */
export interface DirectorDirective extends MusicDirective {
    /** 'last_hit' while the deciding blow is one heavy hit away (LAST_HIT_AT); null otherwise. */
    tension: 'last_hit' | null;
}

interface Pending { at: number; spec: DuckSpec }

export class MusicDirector {
    private state: MusicState = 'silent';
    private enteredAt = 0;
    /** The latest clock reading; a clock that runs backwards shifts every stored time by the same amount. */
    private lastNow = 0;
    /** The versus card that is open has been answered (stinger fired); cleared when it closes. */
    private versusAnswered = false;
    private koSeen = false;
    private koAt = 0;
    private koWinner: 0 | 1 | 2 = 2;
    /** The perfect stinger played on this KO (it stands in for the round-win stinger). */
    private koPerfect = false;
    /** When the last queued stinger ends. */
    private stingerUntil = 0;
    /** Stinger and riser ducks waiting for their sound to start. */
    private pending: Pending[] = [];
    /** When the KO crowd swell starts (as the ambience near-silence lets go), or null. */
    private swellAt: number | null = null;
    private lowHealth = false;
    private lastHit = false;
    private transforming = false;
    /** Duck held while the current transform plays, and whether it is the VMU blackout entry. */
    private transformDuck = 0;
    private vmuEntry = false;
    /** Chain bosses whose intro already played (a gauntlet's later bouts get none). Cleared at the menu and story map. */
    private introduced = new Set<string>();
    private scopes: Scope[] = ['boot'];
    /** This frame's one-shots, allocated only when something fires. */
    private cues: SoundEvent[] | null = null;
    private ducks: DuckRequest[] | null = null;
    /** The previous directive, returned again when nothing changed. */
    private last: DirectorDirective | null = null;
    private scratchScopes: Scope[] = [];

    reset(): void {
        this.state = 'silent'; this.enteredAt = 0; this.lastNow = 0;
        this.versusAnswered = false;
        this.koSeen = false; this.koAt = 0; this.koWinner = 2; this.koPerfect = false; this.stingerUntil = 0;
        this.pending.length = 0; this.swellAt = null;
        this.lowHealth = false; this.lastHit = false;
        this.transforming = false; this.transformDuck = 0; this.vmuEntry = false;
        this.introduced.clear();
        this.scopes = ['boot'];
        this.cues = null; this.ducks = null; this.last = null;
    }

    /** The current tension modifier (for status and tests). */
    get tension(): 'last_hit' | null { return this.lastHit ? 'last_hit' : null; }

    update(s: AudioSnapshot): DirectorDirective {
        let track: MusicTrack | null = null, bed: FightBed = 'synth';
        try {
            ({ track, bed } = fightMusicCue(s.cue));
        } catch { /* a malformed cue: silent */ }
        this.cues = null; this.ducks = null;
        try {
            // The feedback window freezes everything. The state machine waits (edges that happen meanwhile fire after it),
            // and the loaded scopes stay so the fight does not reload when it resumes.
            if (s.cue.feedbackHold) return this.hold(track, bed);
            const now = this.clock(s.now);
            this.step(s, now, track);
            const d = this.directive(s, now, track, bed);
            this.scopes = d.scopes;
            return d;
        } catch {
            // Audio never throws into the frame loop. Keep the music the cue asks for; drop this frame's one-shots.
            this.cues = null; this.ducks = null; this.last = null;
            return this.freeze({ ...silentDirective(track, bed), state: this.state, scopes: this.scopes });
        }
    }

    /** Read the snapshot clock. NaN keeps the last time; a clock that runs backwards rebases every stored time. */
    private clock(raw: number): number {
        if (typeof raw !== 'number' || !Number.isFinite(raw)) return this.lastNow;
        if (raw < this.lastNow) {
            const shift = raw - this.lastNow;
            this.enteredAt += shift; this.koAt += shift; this.stingerUntil += shift;
            if (this.swellAt !== null) this.swellAt += shift;
            for (const p of this.pending) p.at += shift;
        }
        this.lastNow = raw;
        return raw;
    }

    private pushCue(event: SoundEvent): void { (this.cues ??= []).push(event); }
    private pushDuck(request: DuckRequest): void { (this.ducks ??= []).push(request); }

    /** Queue a music stinger: it starts at `now + delay`, or when the one playing ends. Its duck waits with it. */
    private sting(id: SoundId, now: number, delay = 0): number {
        const start = Math.max(now + delay, this.stingerUntil);
        this.pushCue(cue(id, start - now));
        this.stingerUntil = start + stingerSeconds(id);
        const spec = (STINGER_DUCKS as Partial<Record<SoundId, DuckSpec>>)[id];
        if (spec) this.pending.push({ at: start, spec });
        return start - now;
    }

    private enter(state: MusicState, now: number): void {
        this.state = state; this.enteredAt = now;
    }

    /** Wins from the listener's point of view; in local versus any decisive result counts. */
    private wins(s: AudioSnapshot, winner: 0 | 1 | 2): boolean {
        if (winner === 2) return false;
        const listener = listenerOf(s);
        return listener === null ? true : winner === listener;
    }

    private step(s: AudioSnapshot, now: number, track: MusicTrack | null): void {
        const raw = s.ko && (s.mode !== 'online' || s.ko.confirmed) ? s.ko : null;
        const winner: 0 | 1 | 2 = raw?.winner === 0 || raw?.winner === 1 ? raw.winner : 2;
        const boss = s.boss ?? null;
        const form = isBossForm(boss?.form) ? boss!.form : null;
        const chain = boss?.kind === 'chain';
        const transforming = chain && !!boss!.transforming;
        const rise = transforming && !this.transforming, fall = !transforming && this.transforming;
        this.transforming = transforming;
        const koEdge = !!raw && !this.koSeen;
        this.koSeen = !!raw;
        if (!s.versusOpen) this.versusAnswered = false;

        if (track === 'menu' || track === 'story') {
            const state: MusicState = track === 'menu' ? 'menu' : 'story_map';
            if (this.state !== state) this.enter(state, now);
            this.lowHealth = false; this.lastHit = false; this.versusAnswered = false; this.introduced.clear(); this.vmuEntry = false;
            return;
        }

        // 1. KO (confirmed online).
        if (koEdge && FIGHTING.has(this.state)) {
            const bossDown = chain && form !== null && LAST_BOSS_FORMS.includes(form) && this.wins(s, winner);
            this.koAt = now; this.koWinner = winner; this.lowHealth = false; this.lastHit = false;
            // Perfect: the listener (anyone in local versus) wins at full health. Chain bosses have their own stingers.
            this.koPerfect = !chain && winner !== 2 && this.wins(s, winner) && hpShare(s, winner) >= 1;
            this.enter(bossDown ? 'boss_defeated' : 'ko', now);
            const t = KO_TIMELINE;
            const hold = bossDown && form === 'vmu' ? t.vmuNearSilenceHold : t.nearSilenceHold;
            this.pushDuck({ node: 'scene', db: t.nearSilenceDb, attack: t.nearSilenceAttack, hold, release: t.nearSilenceRelease });
            if (s.zone) {
                this.pushDuck({ node: 'ambience', db: t.nearSilenceDb, attack: t.nearSilenceAttack, hold, release: t.nearSilenceRelease });
                this.swellAt = now + t.nearSilenceAttack + hold + t.nearSilenceRelease;
            }
            if (raw!.byTime) this.sting('mus_stinger_time_up', now);
            else if (bossDown) this.pushCue(cue('sfx_boss_defeat_explosion', form === 'vmu' ? t.vmuBoom : t.boom));
            else this.pushCue(cue('sfx_ko_slowmo_boom', t.boom));
            if (s.zone && !raw!.byTime) this.pushCue(cue('sfx_crowd_roar_ko', t.crowdRoar));
            if (bossDown) this.sting('mus_stinger_boss_defeated', now, t.bossDefeated);
            if (this.koPerfect) this.sting('mus_stinger_perfect', now, t.perfect);
        }

        // 2. Chain transforms: a form reveal after a won bout, a second transform, or the VMU blackout entry.
        if (rise) {
            const vmu = this.state === 'boss_defeated' || !(FIGHTING.has(this.state) || this.state === 'ko');
            this.vmuEntry = vmu;
            if (vmu) {
                this.sting('mus_stinger_boss_intro', now);
                this.pushCue(cue('sfx_boss_intro_roar'));
                this.transformDuck = TRANSFORM_DUCK.vmuEntry;
            } else {
                const delay = this.state === 'ko' ? Math.max(0, this.koAt + RISER_AFTER_KO - now) : 0;
                this.pushCue(cue('sfx_boss_phase_riser', delay));
                this.transformDuck = form ? TRANSFORM_DUCK.second : TRANSFORM_DUCK.first;
            }
            this.lowHealth = false; this.lastHit = false;
            this.enter('boss_p2', now);
        }
        if (fall) {
            if (!this.vmuEntry) this.pushCue(cue('sfx_boss_transform_hit'));
            this.pushDuck({ node: 'scene', db: this.transformDuck, attack: 0, hold: 0, release: TRANSFORM_DUCK.release });
            this.vmuEntry = false; this.transformDuck = 0;
        }
        if (transforming) return;

        // 3. A versus card opens (each bout, each best-of-3 round).
        if (s.started && s.versusOpen && !this.versusAnswered) {
            this.versusAnswered = true; this.lowHealth = false; this.lastHit = false;
            const id = boss ? String(boss.id) : '';
            if (boss && (boss.kind === 'guardian' || !this.introduced.has(id))) {
                this.introduced.add(id);
                this.sting('mus_stinger_boss_intro', now);
                this.pushCue(cue('sfx_boss_intro_roar'));
                this.enter('boss_intro', now);
            } else {
                this.sting(s.mode === 'story' && FRESH.has(this.state) ? 'mus_stinger_story_encounter' : 'mus_stinger_versus', now);
                this.enter('versus', now);
            }
            return;
        }

        const fightStarting = s.started && !s.versusOpen && !raw && (s.phase === 'fight' || s.countdown != null);
        switch (this.state) {
            case 'versus':
                if (fightStarting) this.enterFight(s, now);
                break;
            case 'boss_intro':
                if (now - this.enteredAt >= BOSS_INTRO_SECONDS && !s.versusOpen && (s.phase === 'fight' || s.phase === 'intro' || s.countdown != null)) {
                    this.pushDuck({ node: 'scene', db: BOSS_DUCK_DB, attack: 0, hold: 0, release: 'bar' });
                    this.enterFight(s, now);
                }
                break;
            case 'fight':
                if (intense(s)) { this.sting('mus_stinger_final_round', now); this.enter('final_round', now); }
                break;
            case 'boss_p1': {
                const rival = listenerOf(s) === 1 ? 0 : 1;
                if (boss?.kind === 'guardian' && hpShare(s, rival) < GUARDIAN_P2_AT) {
                    this.pushCue(cue('sfx_boss_phase_riser'));
                    this.pushCue(cue('sfx_boss_transform_hit', GUARDIAN_HIT_DELAY));
                    this.pending.push({ at: now, spec: RISER_DUCK });
                    this.enter('boss_p2', now);
                }
                break;
            }
            case 'boss_defeated':
                // The boss stinger replaces the result stinger. A carried bed comes back once it has played.
                if (s.phase === 'result' && s.cue.carryFight && now - this.koAt >= KO_TIMELINE.bossDefeated && now >= this.stingerUntil) this.enter('carry', now);
                else if (fightStarting) this.enterFight(s, now);
                break;
            case 'ko':
                if (raw && s.phase === 'result' && now - this.koAt >= RESULT_AFTER_KO) this.result(s, now);
                else if (raw && s.match?.rounds && !s.match.complete && now - this.koAt >= KO_TIMELINE.roundWin) {
                    if (this.wins(s, this.koWinner) && !this.koPerfect) this.sting('mus_stinger_round_win', now);
                    this.enter('round_end', now);
                } else if (fightStarting) this.enterFight(s, now);
                break;
            case 'victory':
            case 'defeat':
            case 'draw_end':
                if (fightStarting) this.enterFight(s, now);
                else if (s.cue.carryFight && now >= this.stingerUntil) this.enter('carry', now);
                break;
            case 'silent':
            case 'menu':
            case 'story_map':
            case 'round_end':
            case 'carry':
                if (fightStarting) this.enterFight(s, now);
                break;
            default: // final_round, boss_p2: latched until the KO
        }
    }

    private enterFight(s: AudioSnapshot, now: number): void {
        this.lowHealth = false; this.lastHit = false;
        if (s.boss) { this.enter(isBossForm(s.boss.form) ? 'boss_p2' : 'boss_p1', now); return; }
        if (intense(s)) { this.sting('mus_stinger_final_round', now); this.enter('final_round', now); return; }
        this.enter('fight', now);
    }

    private result(s: AudioSnapshot, now: number): void {
        const m = s.match;
        const w0 = winsOf(m, 0), w1 = winsOf(m, 1);
        const winner: 0 | 1 | 2 = m?.rounds && m.complete ? (w0 > w1 ? 0 : w1 > w0 ? 1 : 2) : this.koWinner;
        if (winner === 2) { this.enter('draw_end', now); return; }
        const zone = isRecordedBed(s.zone) ? s.zone : null;
        if (this.wins(s, winner)) {
            const at = this.sting(zone ? zoneVictory(zone) : 'mus_stinger_victory', now);
            if (s.boss?.kind === 'guardian' && zone && GUARDIAN_CHEER_ZONES.includes(zone)) this.pushCue(cue('sfx_crowd_cheer', at + GUARDIAN_CHEER_DELAY));
            this.enter('victory', now);
        } else {
            this.sting('mus_stinger_defeat', now);
            this.enter('defeat', now);
        }
    }

    private directive(s: AudioSnapshot, now: number, track: MusicTrack | null, bed: FightBed): DirectorDirective {
        const state = this.state;
        const recorded = bed !== 'synth' && track === 'fight' && isRecordedBed(bed) ? bed : null;
        const zone = isRecordedBed(s.zone) ? s.zone : null;
        const fighting = FIGHTING.has(state);
        const listener = listenerOf(s);

        let layer: LayerId | null = null;
        if (recorded && (state === 'final_round' || state === 'boss_p1')) layer = zoneLayer(recorded);
        if (recorded && state === 'boss_p2') layer = 'mus_layer_boss';

        // Low health (listener only, with hysteresis), in fight states.
        let lowpassHz: number | null = null, heartbeat = 0;
        if (fighting && listener !== null) {
            const share = hpShare(s, listener);
            if (share < LOW_HEALTH_AT) this.lowHealth = true;
            else if (share > LOW_HEALTH_EXIT) this.lowHealth = false;
            if (this.lowHealth) {
                lowpassHz = LOW_HEALTH_LOWPASS_HZ;
                heartbeat = Math.min(1.25, Math.max(1, 1 + 0.25 * (1 - share / LOW_HEALTH_AT)));
            }
        } else if (!fighting) this.lowHealth = false;

        // Last hit: the deciding blow is one heavy hit away (either side, with hysteresis), in a real fight.
        if (fighting && !this.transforming && !PRACTICE.has(s.mode)) {
            let low = Infinity;
            if (koDecides(s, 0)) low = Math.min(low, hpShare(s, 0));
            if (koDecides(s, 1)) low = Math.min(low, hpShare(s, 1));
            if (low <= LAST_HIT_AT) this.lastHit = true;
            else if (low >= LAST_HIT_EXIT) this.lastHit = false;
        } else this.lastHit = false;
        if (this.lastHit) heartbeat = LAST_HIT_HEARTBEAT;

        let sceneDuckDb = 0;
        if (state === 'boss_intro') sceneDuckDb = BOSS_DUCK_DB;
        if (state === 'ko' || state === 'boss_defeated') sceneDuckDb = KO_TIMELINE.outroDuckDb;
        // Between best-of-3 rounds the bed waits under the round-win stinger (or the lost round) at the stinger level.
        if (state === 'round_end') sceneDuckDb = STINGER_DUCK_DB;
        if (this.transforming) sceneDuckDb = Math.min(sceneDuckDb, this.transformDuck);
        if (this.lastHit) sceneDuckDb = Math.min(sceneDuckDb, LAST_HIT_DUCK_DB);

        const onScreen = state !== 'silent' && state !== 'menu' && state !== 'story_map';
        const ambienceDuckDb = s.paused && onScreen ? PAUSE_AMBIENCE_DUCK_DB : 0;
        if (s.paused && onScreen) {
            lowpassHz = Math.min(lowpassHz ?? Infinity, PAUSE_LOWPASS_HZ);
            sceneDuckDb = Math.min(sceneDuckDb, PAUSE_DUCK_DB);
        }

        // Stinger and riser ducks whose sound starts now (each a little early, by its attack). Skipped when the
        // sustained level already holds the bed at or below the stinger's, or when no bed plays.
        if (this.pending.length) {
            let keep = 0;
            for (const p of this.pending) {
                const spec = p.spec;
                if (now < p.at - spec.attack) { this.pending[keep++] = p; continue; }
                const hold = Math.max(0, p.at + spec.hold - now - spec.attack);
                if (track !== null && sceneDuckDb > spec.db && hold > 0)
                    this.pushDuck({ node: 'scene', db: spec.db, attack: spec.attack, hold: Math.round(hold * 1000) / 1000, release: spec.release });
            }
            this.pending.length = keep;
        }
        // The KO crowd swell, once the ambience near-silence has been released (a positive ambience duck is a swell).
        if (this.swellAt !== null && now >= this.swellAt) {
            const t = KO_TIMELINE;
            if (zone && (state === 'ko' || state === 'boss_defeated' || state === 'boss_p2' || state === 'round_end'))
                this.pushDuck({ node: 'ambience', db: t.crowdSwellDb, attack: t.crowdSwellAttack, hold: t.crowdSwellHold, release: t.crowdSwellRelease });
            this.swellAt = null;
        }

        // Ambience: the zone bed from the versus card to the result (and on under carry); the crowd from FIGHT! to the result.
        let ambienceBed: AmbienceId | null = null, crowd: AmbienceId | null = null, weather: Weather | null = null;
        const over = state === 'boss_defeated' && s.phase === 'result';
        const ambienceOn = state === 'versus' || state === 'boss_intro' || fighting || state === 'ko' || state === 'round_end' || state === 'carry'
            || (state === 'boss_defeated' && (!over || !!s.cue.carryFight)) || (RESULTS.has(state) && !!s.cue.carryFight);
        if (zone && ambienceOn && !(this.transforming && this.vmuEntry)) {
            const crowdOn = (fighting && s.phase === 'fight') || state === 'ko' || state === 'round_end' || (state === 'boss_defeated' && !over);
            ambienceBed = zoneAmbience(zone);
            crowd = crowdOn ? zoneCrowd(zone) : null;
            weather = s.weather && WEATHERS.includes(s.weather) ? s.weather : null;
        }

        // Scopes, gathered into a reused array; the previous frozen array is returned when they did not change.
        const scopes = this.scratchScopes;
        scopes.length = 0;
        addScope(scopes, 'boot');
        if (track === 'story' || s.mode === 'story') addScope(scopes, 'story');
        if (onScreen) {
            if (zone) addScope(scopes, zoneScope(zone));
            if (recorded) addScope(scopes, zoneScope(recorded));
            if (zone && weather) addScope(scopes, 'weather');
        }
        if (s.boss) {
            addScope(scopes, 'boss');
            for (const scope of bossFormScopes(isBossForm(s.boss.form) ? s.boss.form : null)) addScope(scopes, scope);
        }

        const tension = this.lastHit ? 'last_hit' as const : null;
        const cues = this.cues ?? NO_CUES, ducks = this.ducks ?? NO_DUCKS;
        const last = this.last;
        const sameScopes = !!last && sameList(last.scopes, scopes);
        const prevAmb = last?.ambience ?? null;
        const sameAmbience = ambienceBed === null ? prevAmb === null
            : !!prevAmb && prevAmb.bed === ambienceBed && prevAmb.crowd === crowd && prevAmb.weather === weather;
        if (last && cues === NO_CUES && ducks === NO_DUCKS && last.cues === NO_CUES && last.ducks === NO_DUCKS && sameScopes && sameAmbience
            && last.state === state && last.track === track && last.bed === bed && last.layer === layer && last.lowpassHz === lowpassHz
            && last.heartbeat === heartbeat && last.sceneDuckDb === sceneDuckDb && last.ambienceDuckDb === ambienceDuckDb && last.tension === tension) return last;

        const ambience = ambienceBed === null ? null : sameAmbience ? prevAmb : Object.freeze({ bed: ambienceBed, crowd, weather });
        const d = this.freeze({
            state, track, bed, layer, ambience, lowpassHz, heartbeat, sceneDuckDb, ambienceDuckDb, cues, ducks,
            scopes: sameScopes ? last!.scopes : Object.freeze(scopes.slice()) as Scope[], tension,
        });
        this.last = d;
        return d;
    }

    /** The feedback hold: everything off, the loaded scopes kept. */
    private hold(track: MusicTrack | null, bed: FightBed): DirectorDirective {
        const last = this.last;
        if (last && last.state === 'silent' && last.track === track && last.bed === bed && last.scopes === this.scopes && last.cues === NO_CUES) return last;
        const d = this.freeze({ ...silentDirective(track, bed), scopes: this.scopes });
        this.last = d;
        return d;
    }

    private freeze(d: DirectorDirective): DirectorDirective {
        if (!Object.isFrozen(d.scopes)) d.scopes = Object.freeze(d.scopes.slice()) as Scope[];
        return Object.freeze(d);
    }
}

function addScope(list: Scope[], scope: Scope): void {
    if (!list.includes(scope)) list.push(scope);
}
function sameList<T>(a: readonly T[], b: readonly T[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}

/**
 * Form scopes: the form's own plus the shared form packs in the manifest (mecha servo and stomp, giant steps, dragon
 * roar), and the art form's paint splat (its telegraph flavour, `sfx_proj_splat_impact`). Shared frozen arrays.
 */
const FORM_SCOPES: Readonly<Record<BossForm, readonly Scope[]>> = Object.freeze({
    giant: Object.freeze(['boss:giant', 'boss:mecha'] as Scope[]),
    mecha: Object.freeze(['boss:mecha'] as Scope[]),
    juicy: Object.freeze(['boss:juicy', 'boss:mecha'] as Scope[]),
    vmu: Object.freeze(['boss:vmu', 'boss:mecha'] as Scope[]),
    dragon: Object.freeze(['boss:dragon'] as Scope[]),
    art: Object.freeze(['boss:art', 'boss:giant', 'projectile:splat'] as Scope[]),
});
export function bossFormScopes(form: BossForm | null): readonly Scope[] {
    return form && isBossForm(form) ? FORM_SCOPES[form] : NO_SCOPES;
}

function silentDirective(track: MusicTrack | null, bed: FightBed): DirectorDirective {
    return { state: 'silent', track, bed, layer: null, ambience: null, lowpassHz: null, heartbeat: 0, sceneDuckDb: 0, ambienceDuckDb: 0, cues: NO_CUES, ducks: NO_DUCKS, scopes: NO_SCOPES, tension: null };
}

export type { MusicCueInput };
