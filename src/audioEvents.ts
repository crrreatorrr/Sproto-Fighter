/**
 * Which sounds a frame of combat should make. Pure: it reads the state the renderer already
 * reads (effects, hit stop, moves, projectiles, throws, the winner) and returns sound names.
 * It never writes to the state, and the simulation never reads anything from here.
 *
 * Two outputs come from one diff pass per frame: `collect()` returns the frozen legacy `SoundCue[]`
 * (pinned by tests/audio-events.test.ts), `collectEvents()` the catalog `SoundEvent[]` of §4.1 of
 * docs/audio/SOUND_ARCHITECTURE.md. Each event carries a `legacy` SoundName where one fits, so the
 * game still sounds as before when a new file is missing.
 */
import { COMBAT_STYLES, FLOOR, PARTNER_ATTACKS, WIDTH, fighterPartner, fighterWall, getMove, type CombatState, type Effect, type Fighter, type MoveId } from './core';
import type { SoundEvent, SoundId } from './audioTypes';
import { projectileFireId, projectileImpactId, specialActivateId, specialImpactId } from './specialFamily';

export const SOUND_NAMES = [
    'hitLight', 'hitMedium', 'hitHeavy', 'hitSpecial',
    'block', 'justDefend', 'throw', 'tech',
    'whooshLight', 'whooshMedium', 'whooshHeavy',
    'shot', 'shotImpact',
    'ko', 'roundStart', 'win', 'lose',
    'menuMove', 'menuConfirm', 'menuBack',
    'dash', 'charge', 'teamSpecial',
] as const;
export type SoundName = typeof SOUND_NAMES[number];
export interface SoundCue { name: SoundName; /** -1 is the left wall, 1 the right. */ pan: number; volume?: number; /** Seconds to wait before it sounds. */ delay?: number; /** Set on a team special so the recording follows that fighter. */ fighterId?: string }

/** The colour the simulation gives a just-defend guard spark. */
const JUST_DEFEND = '#fff3ad';
/** Stereo position from an arena x. Kept inside +/-0.8 so nothing is hard-panned; NaN is centred. */
export const panFor = (x: number): number => x !== x ? 0 : Math.max(-.8, Math.min(.8, (x / WIDTH) * 2 - 1));

/** Hit stop is 4, 6, 9 or 12 frames by strength, so it names the hit sound. */
export function hitSound(freeze: number): SoundName {
    return freeze >= 12 ? 'hitSpecial' : freeze >= 9 ? 'hitHeavy' : freeze >= 6 ? 'hitMedium' : 'hitLight';
}
/** Every effect kind the simulation emits maps to a sound; `null` means the kind is silent on purpose. */
export function effectSound(effect: Pick<Effect, 'kind' | 'color'>, freeze: number, projectileGone = false): SoundName | null {
    switch (effect.kind) {
        case 'hit': return projectileGone && freeze < 6 ? 'shotImpact' : hitSound(freeze);
        case 'special': return 'hitSpecial';
        case 'block': return effect.color === JUST_DEFEND ? 'justDefend' : 'block';
        case 'charge': return 'charge';
        case 'dash': return 'dash';
        case 'pumpkin': return 'shotImpact';
        case 'catScratch': return null; // The confirmed hit already supplies the impact sound.
    }
}
/**
 * The swing of a move as it starts. The recorded file already contains the impact,
 * so a later hit does not play it again. Projectiles and throws have their own sounds.
 */
export function whooshSound(id: MoveId): SoundName | null {
    switch (id) {
        case 'light': case 'low': case 'airLight': return 'whooshLight';
        case 'medium': case 'airMedium': case 'launcher': return 'whooshMedium';
        case 'heavy': case 'sweep': case 'airHeavy': return 'whooshHeavy';
        case 'special': return 'teamSpecial';
        case 'bolt': case 'grab': return null;
    }
}

/** Remembers what the last frame looked like so each event sounds once. */
export class SoundTracker {
    /** Effects already voiced, by kind, place and birth frame. Object identity would not survive a rollback. */
    private effects = new Map<string, number>();
    private moves: ({ id: MoveId; t: number } | null)[] = [null, null];
    private throwing = false;
    private notice = '';
    private winner: number | null = null;
    private down = false;
    private frame = -1;
    /** This fighter's current move already played a clip that includes the impact. */
    private attackCovered = [false, false];
    /** This fighter's shot clip already includes the projectile impact. */
    private shotCovered = [false, false];

    /** Event-stream memory (separate, so the legacy stream stays exactly as it was). */
    private events = new CombatEventTracker();
    private pendingLegacy: SoundCue[] = [];
    private pendingEvents: SoundEvent[] = NO_EVENTS;

    /** Forget everything: a new round or a new match must not replay the old one's sounds. */
    reset(s?: CombatState): void {
        this.resetLegacy(s);
        this.events.reset(s);
        this.pendingLegacy = []; this.pendingEvents = NO_EVENTS;
    }
    private resetLegacy(s?: CombatState): void {
        this.effects.clear();
        this.moves = s ? s.fighters.map(f => f.move ? { id: f.move.id, t: f.move.t } : null) : [null, null];
        this.throwing = !!s?.throwState; this.notice = s && s.noticeLife > 0 ? s.notice : ''; this.winner = s?.winner ?? null;
        this.down = !!s?.fighters.some(f => f.hp <= 0); this.frame = s?.frame ?? -1;
        this.attackCovered = [false, false]; this.shotCovered = [false, false];
        if (s) for (const e of s.effects) this.effects.set(effectKey(e, s.frame), s.frame);
    }

    /** `listener` is the seat that hears "win" or "lose" (0 against the CPU; the local seat online). */
    collect(s: CombatState, listener = 0): SoundCue[] {
        this.advance(s, listener);
        const cues = this.pendingLegacy;
        this.pendingLegacy = [];
        return cues;
    }
    /**
     * The catalog events of this frame (§4.1). Shares the frame's diff pass with `collect()`: each output is
     * handed out once per frame, so a second read of the same frame returns []. `listener` is the seat whose
     * meter sounds play at full level (null: both). Online, pass `{ ko: false }` and play the K.O. impact from
     * the confirmed event instead, so a predicted K.O. that a rollback removes makes no sound.
     * A quiet frame returns one shared frozen empty array; nothing here throws on a malformed state.
     */
    collectEvents(s: CombatState, listener: number | null = 0, options?: CombatEventOptions): SoundEvent[] {
        this.advance(s, listener ?? 0, listener);
        const events = this.pendingEvents;
        this.pendingEvents = NO_EVENTS;
        return options?.ko === false ? withoutKo(events) : events;
    }
    private advance(s: CombatState, listener: number, meterListener: number | null = listener): void {
        if (!usable(s)) return;
        try {
            // A restart or a new round steps the frame backwards: resynchronise without sound.
            if (s.frame < this.frame) {
                this.events.rewind(s, this.frame - s.frame);
                this.resetLegacy(s);
                this.pendingLegacy = []; this.pendingEvents = NO_EVENTS;
                return;
            }
            if (s.frame === this.frame) return;
            this.pendingEvents = this.events.step(s, this.frame < 0 ? Infinity : s.frame - this.frame, meterListener);
            this.pendingLegacy = this.legacyStep(s, listener);
        } catch {
            // Audio never throws into the frame loop: take this state as seen, without sound.
            try { this.reset(s); } catch { this.reset(); }
        }
    }
    private legacyStep(s: CombatState, listener: number): SoundCue[] {
        const cues: SoundCue[] = [];
        this.frame = s.frame;
        s.fighters.forEach((f, i) => {
            const move = f.move, before = this.moves[i];
            if (move) {
                const fresh = !before || before.id !== move.id || move.t < before.t;
                if (fresh) this.attackCovered[i] = false;
                const name = fresh ? whooshSound(move.id) : null;
                // The file is the whole attack, so it plays at full level rather than as a quiet swing under a second hit.
                if (name) {
                    const cue: SoundCue = { name, pan: panFor(f.x), volume: 1 };
                    if (name === 'teamSpecial') cue.fighterId = f.id;
                    cues.push(cue);
                    this.attackCovered[i] = true;
                }
                if (move.id === 'grab' && fresh && !s.throwState) cues.push({ name: 'whooshLight', pan: panFor(f.x), volume: 1 });
                if (move.id === 'bolt') {
                    // The shot leaves when startup ends. The same file contains the landing.
                    const startup = getMove(f, 'bolt').startup;
                    if (move.t >= startup && (fresh || before!.t < startup)) {
                        cues.push({ name: 'shot', pan: panFor(f.x) });
                        this.shotCovered[i] = true;
                    }
                }
            } else this.attackCovered[i] = false;
            this.moves[i] = move ? { id: move.id, t: move.t } : null;
        });
        for (const e of s.effects) {
            const key = effectKey(e, s.frame);
            if (this.effects.has(key)) continue;
            this.effects.set(key, s.frame);
            // An effect first seen late (a rollback rebuilt it) is not voiced again.
            if (e.max - e.life > 3) continue;
            // A throw catch and a throw break both emit a guard spark; they are voiced below.
            if (e.kind === 'block' && (s.throwState || (s.notice === 'THROW BREAK' && s.noticeLife >= 58))) continue;
            // A hit with no melee move behind it came from a projectile (or is a body landing on the floor).
            const victim = Math.abs(s.fighters[0].x - e.x) <= Math.abs(s.fighters[1].x - e.x) ? 0 : 1, strikerIndex = 1 - victim, striker = s.fighters[strikerIndex].move;
            const floorBody = e.kind === 'hit' && e.y >= FLOOR - 20;
            const ranged = e.kind === 'hit' && e.y < FLOOR - 20 && !(striker && striker.id !== 'bolt' && striker.hit);
            const name = floorBody ? 'hitMedium' : effectSound(e, s.freeze, ranged);
            if (!name) continue;
            // A body landing is not the attack that already played. Everything else from that attack is in the clip.
            if (!floorBody && ranged && this.shotCovered[strikerIndex]) continue;
            if (!floorBody && !ranged && this.attackCovered[strikerIndex] && (name === 'hitLight' || name === 'hitMedium' || name === 'hitHeavy' || name === 'hitSpecial')) continue;
            const cue: SoundCue = { name, pan: panFor(e.x) };
            if (name === 'hitSpecial') cue.fighterId = s.fighters[strikerIndex].id;
            cues.push(cue);
        }
        if (this.effects.size > 64) for (const [key, born] of this.effects) if (born < s.frame - 90) this.effects.delete(key);
        const throwing = !!s.throwState;
        if (throwing && !this.throwing) cues.push({ name: 'throw', pan: panFor(s.fighters[s.throwState!.attacker].x) });
        this.throwing = throwing;
        const notice = s.noticeLife > 0 ? s.notice : '';
        if (notice === 'THROW BREAK' && this.notice !== 'THROW BREAK') cues.push({ name: 'tech', pan: 0 });
        this.notice = notice;
        const down = s.fighters.some(f => f.hp <= 0);
        if (down && !this.down) cues.push({ name: 'ko', pan: 0 });
        this.down = down;
        if (s.winner !== null && this.winner === null && s.winner !== 2)
            cues.push({ name: s.winner === listener ? 'win' : 'lose', pan: 0, delay: .45 });
        this.winner = s.winner;
        return cues;
    }
}
const effectKey = (e: Effect, frame: number): string => `${e.kind}|${e.x}|${e.y}|${frame - (e.max - e.life)}`;

// ---------------------------------------------------------------------------------------------
// Catalog events (WP3, §4.1 and §4.4 of docs/audio/SOUND_ARCHITECTURE.md)
// ---------------------------------------------------------------------------------------------

export interface CombatEventOptions {
    /** false: leave the K.O. impact and the K.O.'d body's landing crash to the caller (online, confirmed state). */
    ko?: boolean;
}
/** A move, throw or projectile first seen this many frames after it began is a rollback rebuild: silent. */
export const MOVE_AGE_LIMIT = 4;
/** An effect older than this when first seen is not voiced (the legacy stream uses the same limit). */
export const EFFECT_AGE_LIMIT = 3;
/** The observed frame jumped (a rollback catch-up or a stalled tab): movement cues are skipped. */
export const MOVEMENT_GAP_LIMIT = 3;
/** Footstep stride in arena px: half of the 112 px walk cycle. */
export const FOOTSTEP_STRIDE = 56;
/** After a throw slam, the thrown fighter's release hit and body fall are part of the slam. */
export const THROW_SLAM_COVER_FRAMES = 40;
/** Frames between two crowd cheers. */
export const CHEER_COOLDOWN_FRAMES = 240;
/** Every effect kind the simulation emits, and whether `collectEvents` voices it. */
export const EVENT_EFFECT_KINDS: Record<Effect['kind'], 'voiced' | 'ignored'> = {
    hit: 'voiced', block: 'voiced', charge: 'voiced', dash: 'voiced', special: 'voiced', pumpkin: 'voiced', catScratch: 'ignored',
};
/** Simulation moments that make no sound on purpose (the coverage test reads this list). */
export const IGNORED_TRIGGERS = [
    'catScratch (the confirmed projectile hit already sounds)', 'practice refill', 'juggle cap', 'block push',
    'win/lose (the music director and the announcer own them)', 'move recovery and cancels',
] as const;

/** The swing of a move as it starts: swing only, identical for a whiff, a block and a hit. */
export function swingId(id: MoveId): { id: SoundId; legacy: SoundName } | null {
    const legacy = whooshSound(id);
    switch (legacy) {
        case 'whooshLight': return { id: 'sfx_whoosh_light', legacy };
        case 'whooshMedium': return { id: 'sfx_whoosh_medium', legacy };
        case 'whooshHeavy': return { id: 'sfx_whoosh_heavy', legacy };
        default: return null;
    }
}
/** A landed melee hit by hit stop (4, 6, 9 frames; 12 is the special's last contact, voiced as heavy). */
export function impactId(freeze: number): { id: SoundId; legacy: SoundName } {
    return freeze >= 9 ? { id: 'sfx_impact_heavy', legacy: 'hitHeavy' } : freeze >= 6 ? { id: 'sfx_impact_medium', legacy: 'hitMedium' } : { id: 'sfx_impact_light', legacy: 'hitLight' };
}
/** The colour the simulation gives a counter-hit spark (match depth only). */
const COUNTER_HIT = '#ff8844';
/** Assist partners on an authored schedule leave 10 frames after the last contact; the others at frame 48. */
const SCHEDULED_ASSISTS = ['sproto3152', 'vaudream', 'sproto3181'];
export function assistTimes(f: Pick<Fighter, 'id' | 'partner'>): { enter: number; exit: number } {
    return { enter: ASSIST_ENTER, exit: assistExit(f) };
}
const ASSIST_ENTER = 4;
function assistExit(f: Pick<Fighter, 'id' | 'partner'>): number {
    const partner = fighterPartner(f), hits = COMBAT_STYLES[f.id].specialFrames;
    return PARTNER_ATTACKS[partner] || SCHEDULED_ASSISTS.includes(partner) ? hits[hits.length - 1] + 10 : 48;
}

interface FighterMemo {
    x: number; y: number; vy: number; hp: number; pips: number; combo: number; dash: number;
    reaction: { kind: string; phase: string } | null;
    move: { id: MoveId; t: number } | null;
    atWall: boolean;
    stride: number;
}
interface ShotMemo { owner: number; age: number; x: number; y: number; vx: number }
interface Voiced { slot: number; id: string; birth: number }
interface VoicedEffect { kind: string; x: number; y: number; born: number }

/** Shared empty outputs: a quiet frame allocates nothing. Callers only read them. */
const NO_EVENTS = Object.freeze([]) as readonly SoundEvent[] as SoundEvent[];
/** A state the trackers can read: two fighters, a finite frame, effect and projectile lists. Anything else is skipped. */
function usable(s: CombatState | null | undefined): s is CombatState {
    return !!s && typeof s === 'object' && Array.isArray(s.fighters) && s.fighters.length >= 2 && !!s.fighters[0] && !!s.fighters[1]
        && typeof s.frame === 'number' && Number.isFinite(s.frame) && Array.isArray(s.effects) && Array.isArray(s.projectiles);
}
/** Online: the K.O. impact goes, the K.O.'d body's crash becomes a body fall. Allocates only when one is present. */
function withoutKo(events: SoundEvent[]): SoundEvent[] {
    let found = false;
    for (const e of events) if (e.id === 'sfx_ko_impact' || e.id === 'ko') { found = true; break; }
    if (!found) return events;
    const out: SoundEvent[] = [];
    for (const e of events) {
        if (e.id === 'sfx_ko_impact') continue;
        out.push(e.id === 'ko' ? { ...e, id: 'sfx_bodyfall', legacy: 'hitMedium' } : e);
    }
    return out.length ? out : NO_EVENTS;
}

const grounded = (f: Fighter) => f.y >= FLOOR;
const atWall = (f: Fighter) => f.x <= fighterWall(f.id) || f.x >= WIDTH - fighterWall(f.id);
const memoOf = (f: Fighter, stride = 0): FighterMemo => ({
    x: f.x, y: f.y, vy: f.vy, hp: f.hp, pips: f.pips, combo: f.combo, dash: f.dash,
    reaction: f.reaction ? { kind: f.reaction.kind, phase: f.reaction.phase } : null,
    move: f.move ? { id: f.move.id, t: f.move.t } : null, atWall: atWall(f), stride,
});
/** memoOf, written into an existing memo (its reaction and move objects are reused). */
function writeMemo(m: FighterMemo, f: Fighter, stride: number): void {
    m.x = f.x; m.y = f.y; m.vy = f.vy; m.hp = f.hp; m.pips = f.pips; m.combo = f.combo; m.dash = f.dash;
    const r = f.reaction;
    if (!r) m.reaction = null;
    else if (m.reaction) { m.reaction.kind = r.kind; m.reaction.phase = r.phase; }
    else m.reaction = { kind: r.kind, phase: r.phase };
    const mv = f.move;
    if (!mv) m.move = null;
    else if (m.move) { m.move.id = mv.id; m.move.t = mv.t; }
    else m.move = { id: mv.id, t: mv.t };
    m.atWall = atWall(f); m.stride = stride;
}
const isFighterShot = (p: CombatState['projectiles'][number]) => !p.shape?.startsWith('boss');
const shotsOf = (s: CombatState): ShotMemo[] => {
    const out: ShotMemo[] = [];
    for (const p of s.projectiles) if (isFighterShot(p)) out.push({ owner: p.owner, age: p.age ?? 0, x: p.x, y: p.y, vx: p.vx });
    return out;
};
/** shotsOf, written into `into` (its ShotMemo objects are reused). */
function writeShots(s: CombatState, into: ShotMemo[]): void {
    let n = 0;
    for (const p of s.projectiles) {
        if (!isFighterShot(p)) continue;
        const m = into[n];
        if (m) { m.owner = p.owner; m.age = p.age ?? 0; m.x = p.x; m.y = p.y; m.vx = p.vx; }
        else into[n] = { owner: p.owner, age: p.age ?? 0, x: p.x, y: p.y, vx: p.vx };
        n++;
    }
    into.length = n;
}

/**
 * The event half of SoundTracker. Rollback rules (§4.4): a move is voiced only when it is first seen at
 * most MOVE_AGE_LIMIT frames old, and a move of the same slot and id born within 2 frames of one already
 * voiced is the same move; effects are matched by kind, rough place and birth frame, so a spark that a
 * correction rebuilt or moved a few pixels is not voiced twice; movement is skipped across frame gaps.
 * Steady state allocates nothing: memos, shot lists and the per-frame scratch are reused, and a quiet frame
 * returns NO_EVENTS.
 */
class CombatEventTracker {
    private fighters: (FighterMemo | null)[] = [null, null];
    private seen = new Map<string, number>();
    private voicedEffects: VoicedEffect[] = [];
    private voicedMoves: Voiced[] = [];
    private throwPhase: 'hold' | 'release' | null = null;
    private slam = { frame: -1e9, victim: -1 };
    private notice = '';
    private down = false;
    private shots: ShotMemo[] = [];
    /** The other half of the shot double buffer. */
    private nextShots: ShotMemo[] = [];
    private timerSecond = Infinity;
    private lastCheer = -1e9;
    /** The latest frame observed. After a rewind, frames up to it are a replay: only keyed events may sound. */
    private highWater = -1;
    /** This frame's events, allocated on the first one. */
    private out: SoundEvent[] | null = null;
    private readonly cleanFinish = [false, false];

    reset(s?: CombatState): void {
        this.voicedMoves = []; this.voicedEffects = []; this.seen.clear(); this.highWater = -1;
        this.slam = { frame: -1e9, victim: -1 }; this.lastCheer = -1e9;
        this.sync(s);
    }
    /**
     * The observed frame went backwards. A short step back is a rollback correction (or a replay of it):
     * remember what was voiced so the re-simulation does not repeat it. A long one is a new match.
     */
    rewind(s: CombatState, frames: number): void {
        if (frames > 30) { this.reset(s); return; }
        this.sync(s);
    }
    /** Seen the frame before (a rewind's re-simulation): edges and movement were already voiced. */
    private replaying(s: CombatState): boolean {
        const replay = s.frame <= this.highWater;
        this.highWater = Math.max(this.highWater, s.frame);
        return replay;
    }
    /** Take the state as seen without sound. */
    private sync(s?: CombatState): void {
        this.fighters = s ? s.fighters.map(f => memoOf(f)) : [null, null];
        this.throwPhase = s?.throwState?.phase ?? null;
        this.notice = s && s.noticeLife > 0 ? s.notice : '';
        this.down = !!s?.fighters.some(f => f.hp <= 0);
        this.shots = s ? shotsOf(s) : [];
        this.timerSecond = s?.matchDepth ? Math.ceil(s.matchDepth.remaining / 60) : Infinity;
        if (s) for (const e of s.effects) this.seen.set(seenKey(e, s.frame), s.frame);
    }

    private voiced(slot: number, id: string, birth: number): boolean {
        for (const v of this.voicedMoves) if (v.slot === slot && v.id === id && Math.abs(v.birth - birth) <= 2) return true;
        this.voicedMoves.push({ slot, id, birth });
        return false;
    }
    private effectVoiced(e: Effect, born: number): boolean {
        for (const v of this.voicedEffects) if (v.kind === e.kind && Math.abs(v.born - born) <= 1 && Math.abs(v.x - e.x) <= 32 && Math.abs(v.y - e.y) <= 32) return true;
        this.voicedEffects.push({ kind: e.kind, x: e.x, y: e.y, born });
        return false;
    }
    private emit(id: SoundId, x: number | null, extra?: Omit<SoundEvent, 'id' | 'pan'>): void {
        (this.out ??= []).push({ id, pan: x === null ? 0 : panFor(x), ...extra });
    }
    private slamCovers(s: CombatState, victim: number): boolean {
        return victim === this.slam.victim && s.frame - this.slam.frame <= THROW_SLAM_COVER_FRAMES;
    }
    /** The last shot of a previous frame is still in flight this frame (moved on by one frame). */
    private survives(q: ShotMemo, shots: readonly ShotMemo[]): boolean {
        for (const p of shots) if (p.age === q.age + 1 && Math.abs(p.x - q.x) <= Math.abs(q.vx) + 40 && Math.abs(p.y - q.y) <= 60) return true;
        return false;
    }

    step(s: CombatState, dt: number, listener: number | null): SoundEvent[] {
        this.out = null;
        const replay = this.replaying(s);
        let memos = true;
        for (const m of this.fighters) if (!m) { memos = false; break; }
        const continuous = dt <= MOVEMENT_GAP_LIMIT && memos && !replay;
        const fighters = s.fighters;

        // Moves: swings, special starts, projectile release, assist entry and exit.
        for (let i = 0; i < fighters.length; i++) {
            const f = fighters[i];
            const move = f.move, before = this.fighters[i]?.move ?? null;
            if (!move) continue;
            const fresh = !before || before.id !== move.id || move.t < before.t;
            const birth = s.frame - move.t;
            if (fresh && move.t <= MOVE_AGE_LIMIT && !this.voiced(i, move.id, birth)) {
                const swing = swingId(move.id);
                if (swing) this.emit(swing.id, f.x, { legacy: swing.legacy });
                else if (move.id === 'grab' && !s.throwState) this.emit('sfx_whoosh_light', f.x, { volume: .5, legacy: 'whooshLight' });
                else if (move.id === 'special') this.emit(specialActivateId(f.id), f.x, { legacy: 'teamSpecial', fighterId: f.id });
            }
            if (move.id === 'bolt') {
                const startup = getMove(f, 'bolt').startup;
                if (crossed(move, before, fresh, startup) && !this.voiced(i, 'bolt:fire', birth)) this.emit(projectileFireId(f.id), f.x, { legacy: 'shot' });
            }
            if (move.id === 'special') {
                if (crossed(move, before, fresh, ASSIST_ENTER) && !this.voiced(i, 'assist:enter', birth)) this.emit('sfx_assist_enter', f.x - f.facing * 200);
                if (crossed(move, before, fresh, assistExit(f)) && !this.voiced(i, 'assist:exit', birth)) this.emit('sfx_assist_exit', f.x - f.facing * 200);
            }
        }

        // Throws: catch, then slam. The release hit and the thrown body's landing belong to the slam.
        const hold = s.throwState;
        if (hold?.phase === 'hold' && this.throwPhase === null && hold.t <= MOVE_AGE_LIMIT && !this.voiced(hold.attacker, 'throw:catch', s.frame - hold.t))
            this.emit('sfx_throw_catch', fighters[hold.attacker].x, { legacy: 'throw' });
        if (hold?.phase === 'release' && this.throwPhase !== 'release' && hold.t <= MOVE_AGE_LIMIT && !this.voiced(hold.attacker, 'throw:slam', s.frame - hold.t)) {
            this.emit('sfx_throw_slam', fighters[hold.victim].x, { legacy: 'hitLight' });
            this.slam.frame = s.frame - hold.t; this.slam.victim = hold.victim;
        }
        this.throwPhase = hold?.phase ?? null;
        const notice = s.noticeLife > 0 ? s.notice : '';
        if (notice === 'THROW BREAK' && this.notice !== 'THROW BREAK' && !replay) this.emit('atk_tech', null, { legacy: 'tech' });

        // Effects. Each is voiced once, by its birth frame, and only while young.
        const cleanFinish = this.cleanFinish;
        cleanFinish[0] = false; cleanFinish[1] = false;
        let contact = false;
        for (const e of s.effects) {
            const age = e.max - e.life, born = s.frame - age;
            // An effect first seen old is never voiced, and its age only grows: no need to key it.
            if (age > EFFECT_AGE_LIMIT) continue;
            const key = seenKey(e, s.frame);
            if (this.seen.has(key)) continue;
            this.seen.set(key, s.frame);
            if (EVENT_EFFECT_KINDS[e.kind] === 'ignored') continue;
            // A throw catch and a throw break both emit a guard spark; they are voiced above.
            if (e.kind === 'block' && (s.throwState || (s.notice === 'THROW BREAK' && s.noticeLife >= 58))) continue;
            const victim = Math.abs(fighters[0].x - e.x) <= Math.abs(fighters[1].x - e.x) ? 0 : 1, strikerIndex = 1 - victim;
            const striker = fighters[strikerIndex];
            if (e.kind === 'charge') cleanFinish[victim] = true; // the charge spark sits over the attacker
            if (e.kind === 'hit' || e.kind === 'block') contact = true;
            if (this.effectVoiced(e, born)) continue;
            switch (e.kind) {
                case 'block': {
                    this.emit(e.color === JUST_DEFEND ? 'atk_justdefend' : 'atk_block', e.x, { legacy: e.color === JUST_DEFEND ? 'justDefend' : 'block' });
                    const memo = this.fighters[victim];
                    if (continuous && memo && fighters[victim].hp < memo.hp) this.emit('sfx_chip', e.x, { delay: .03 });
                    break;
                }
                case 'hit': {
                    if (e.y >= FLOOR - 20) {
                        // A body landing: the K.O.'d body lands with the K.O. crash.
                        if (fighters[victim].hp <= 0) this.emit('ko', e.x, { legacy: 'ko' });
                        else if (!this.slamCovers(s, victim)) this.emit('sfx_bodyfall', e.x, { legacy: 'hitMedium' });
                        break;
                    }
                    const melee = striker.move && striker.move.id !== 'bolt' && striker.move.hit;
                    if (!melee) { this.emit(projectileImpactId(striker.id), e.x, { legacy: 'shotImpact' }); break; }
                    if (this.slamCovers(s, victim)) break;
                    const impact = impactId(s.freeze);
                    this.emit(impact.id, e.x, { legacy: impact.legacy });
                    if (e.color === COUNTER_HIT) { this.emit('sfx_counter_hit', e.x); this.emit('sfx_crowd_gasp', null, { delay: .1 }); }
                    break;
                }
                case 'special': {
                    // The striker is whoever is in a special (an assist's contact can land far from them).
                    let owner = -1;
                    for (let i = 0; i < fighters.length; i++) if (fighters[i].move?.id === 'special') { owner = i; break; }
                    const f = fighters[owner >= 0 ? owner : strikerIndex];
                    const id = specialImpactId(f.id);
                    if (!id) break; // a recorded special already contains its contacts
                    const last = f.move?.id === 'special' && f.move.wave === COMBAT_STYLES[f.id].specialFrames.length - 1;
                    this.emit(id, e.x, last ? { volume: 1.25 } : undefined);
                    break;
                }
                case 'charge': this.emit('atk_charge', e.x, { legacy: 'charge' }); break;
                case 'dash': this.emit('atk_dash', e.x, { legacy: 'dash' }); break;
                case 'pumpkin': this.emit('sfx_proj_thrown_impact', e.x, { legacy: 'shotImpact' }); break;
            }
        }
        if (this.seen.size > 64) for (const [key, born] of this.seen) if (born < s.frame - 90) this.seen.delete(key);
        // Forget old voicings, in place.
        let kept = 0;
        for (const v of this.voicedEffects) if (v.born >= s.frame - 90) this.voicedEffects[kept++] = v;
        this.voicedEffects.length = kept;
        kept = 0;
        for (const v of this.voicedMoves) if (v.birth >= s.frame - 240) this.voicedMoves[kept++] = v;
        this.voicedMoves.length = kept;

        // Bodies: jump, land, footsteps, wake-up, launch, wall, combo and meter.
        const meterOff = s.matchDepth?.modifier === 'specials-only';
        for (let i = 0; i < fighters.length; i++) {
            const f = fighters[i];
            const memo = this.fighters[i];
            let stride = memo?.stride ?? 0;
            const held = !!s.throwState && (s.throwState.attacker === i || s.throwState.victim === i);
            if (continuous && memo && !held) {
                const g = grounded(f), wasGrounded = memo.y >= FLOOR;
                if (wasGrounded && !g && f.vy < 0 && !f.reaction) this.emit('sfx_jump', f.x, memo.move?.id === 'launcher' ? { volume: 1.2 } : undefined);
                if (!wasGrounded && g && f.reaction?.kind !== 'knockdown') this.emit('sfx_land', f.x);
                const walking = g && wasGrounded && !f.move && !f.reaction && !f.dash && !f.stun && !f.blockstun;
                const dx = Math.abs(f.x - memo.x);
                if (!walking) stride = 0;
                else if (dx > .5) {
                    stride += dx;
                    if (stride >= FOOTSTEP_STRIDE) {
                        stride -= FOOTSTEP_STRIDE;
                        this.emit('sfx_footstep', f.x, { volume: f.runDirection ? .57 : .45 });
                    }
                }
                if (memo.reaction?.phase === 'down' && f.reaction?.phase === 'rise') this.emit(f.riseDelay > 0 && f.riseDelay <= 6 ? 'sfx_quick_rise' : 'sfx_wakeup', f.x);
                if (f.reaction?.kind === 'launch' && memo.reaction?.kind !== 'launch' && f.vy <= -8) this.emit('sfx_launch_whoosh', f.x);
                if (f.reaction?.kind === 'knockdown' && f.reaction.phase === 'flight' && atWall(f) && !memo.atWall) this.emit('sfx_wall_thud', f.x);
                if (f.combo > memo.combo && f.combo >= 2) {
                    this.emit('sfx_combo_tick', f.x, { rate: 2 ** (Math.min(f.combo - 2, 12) / 12), volume: .8 });
                    if (f.combo >= 5 && memo.combo < 5 && s.frame - this.lastCheer >= CHEER_COOLDOWN_FRAMES) { this.lastCheer = s.frame; this.emit('sfx_crowd_cheer', null, { delay: .15 }); }
                }
                const pips = Math.floor(f.pips), before = Math.floor(memo.pips);
                if (pips > before && !meterOff && !(s.godMode && i === 0)) {
                    const volume = listener === null || i === listener ? 1 : .5;
                    if (cleanFinish[i]) { if (pips >= 3) this.emit('sfx_relay_ready', f.x, { delay: .25, volume }); }
                    else if (pips >= 3) this.emit('sfx_meter_full', f.x, { volume, legacy: 'charge' });
                    else this.emit('sfx_meter_pip', f.x, { volume: volume * .8 });
                }
            }
            if (memo) writeMemo(memo, f, stride);
            else this.fighters[i] = memoOf(f, stride);
        }

        // The K.O. hit (the director plays the boom and the announcer the call).
        let downed: Fighter | null = null;
        for (const f of fighters) if (f.hp <= 0) { downed = f; break; }
        if (downed && !this.down && !replay) this.emit('sfx_ko_impact', downed.x, { legacy: 'ko' });
        this.down = !!downed;

        // Projectiles: clash (both sides' shots vanish together with no hit) and reflect (owner flips).
        const shots = this.nextShots;
        writeShots(s, shots);
        if (dt === 1 && !replay) {
            const prev = this.shots;
            for (const p of shots) {
                let from = false, kept = false;
                for (const q of prev) {
                    if (q.age !== p.age - 1) continue;
                    if (q.owner !== p.owner && Math.sign(q.vx) === -Math.sign(p.vx) && Math.abs(q.x - p.x) <= 120) from = true;
                    if (q.owner === p.owner && Math.sign(q.vx) === Math.sign(p.vx) && Math.abs(q.x - p.x) <= Math.abs(q.vx) + 40) kept = true;
                }
                if (from && !kept) this.emit('sfx_projectile_reflect', p.x);
            }
            let a: ShotMemo | null = null, b: ShotMemo | null = null;
            for (const q of prev) {
                if (this.survives(q, shots) || !(q.x > 40 && q.x < WIDTH - 40)) continue;
                if (!a && q.owner === 0) a = q;
                if (!b && q.owner === 1) b = q;
            }
            if (a && b && !contact && Math.abs(a.x - b.x) <= 160) this.emit('sfx_projectile_clash', (a.x + b.x) / 2);
        }
        this.nextShots = this.shots;
        this.shots = shots;

        // The last ten seconds of the match-depth clock.
        const clock = s.matchDepth;
        const second = clock ? Math.ceil(clock.remaining / 60) : Infinity;
        if (clock && s.winner === null && !replay && second < this.timerSecond && second >= 1 && second <= 10) this.emit('sfx_low_timer_tick', null);
        this.timerSecond = second;
        this.notice = notice;
        const out = this.out ?? NO_EVENTS;
        this.out = null;
        return out;
    }
}
/** A move crossed frame `at` this frame (or was first seen just past it). */
function crossed(move: { t: number }, before: { t: number } | null, fresh: boolean, at: number): boolean {
    return move.t >= at && (fresh || before!.t < at) && move.t - at <= MOVE_AGE_LIMIT;
}
/** Exact identity of an effect instance (seen once); `effectVoiced` adds the fuzzy rollback match. */
const seenKey = (e: Effect, frame: number): string => `${e.kind}|${e.x}|${e.y}|${frame - (e.max - e.life)}`;
