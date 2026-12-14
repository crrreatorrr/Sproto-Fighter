/**
 * Story boss sounds (§4.5 of docs/audio/SOUND_ARCHITECTURE.md). Pure: it diffs the combat state and the
 * StoryBoss record that src/storyBoss.ts already keeps (warning, pending, blasts, impacts, shieldReadyAt,
 * startFrame) and returns events. storyBoss.ts is not edited and nothing here writes to either object.
 * Story bosses are local only, so there is no rollback concern; a frame read twice is still silent.
 *
 * | Detection                                     | Ids                                                          |
 * |-----------------------------------------------|--------------------------------------------------------------|
 * | a new form (start, or giant → mecha)          | its entry: dragon `sfx_boss_dragon_roar`, mecha and juicy     |
 * |                                               | `sfx_boss_mecha_stomp`, giant and art `sfx_boss_giant_step`,  |
 * |                                               | vmu `sfx_boss_mecha_servo`                                    |
 * | `warning` null → set (beat 24, 52 frames)     | `sfx_boss_telegraph` pitched by form, plus the form's flavour  |
 * |                                               | (TELEGRAPH_FLAVOUR, §5 of SOUND_ARCHITECTURE.md)             |
 * | a boss shot released                          | `sfx_boss_volley_missile|energy|roller` by art (later shots  |
 * |                                               | of one volley at 0.7)                                        |
 * | `blasts` grows                                | `sfx_boss_explosion_small`                                   |
 * | `impacts` grows (a player shot hit the form)  | `sfx_boss_hit`                                               |
 * | a player auto-shot / beam / ball spawns       | `sfx_boss_player_shot` (0.35) / `_beam` / `_ball`            |
 * | `shieldReadyAt` jumps                         | `sfx_boss_shield`                                            |
 * | the player is hurt                            | `sfx_impact_heavy` + `sfx_counter_hit` at 0.6                |
 * | dash, air jump                                | `atk_dash`, `sfx_jump` (ground jumps come from collectEvents)|
 *
 * Owned elsewhere (lead decision): the music director plays `sfx_boss_intro_roar`, `sfx_boss_phase_riser`,
 * `sfx_boss_transform_hit`, `sfx_boss_defeat_explosion` and the stingers; the announcer plays `vo_boss_warning`.
 * `sfx_boss_blackout` (VMU blackout entry) is not visible in the state: main.ts plays it where the blackout starts.
 */
import { FLOOR, type CombatState } from './core';
import type { SoundEvent, SoundId } from './audioTypes';
import type { BossForm, StoryBoss } from './storyBoss';
import { panFor } from './audioEvents';

/** Telegraph pitch by form: the big bodies lower, the machines higher. */
export const TELEGRAPH_RATE: Readonly<Record<BossForm, number>> = { dragon: .85, giant: .8, mecha: 1, juicy: 1, art: 1.1, vmu: 1.2 };
/** One flavour sound on a telegraph: on every warning, or only on the named attacks. */
export interface Flavour { readonly id: SoundId; readonly attacks?: readonly string[]; readonly volume: number; readonly delay?: number; readonly legacy?: SoundEvent['legacy'] }
/**
 * The form flavour played with each telegraph (§5 boss tension plan). Existing or catalog ids only; nothing new.
 * - dragon: the dragon roars on Dragonfire and the Wing volley;
 * - giant: a giant step on the Ground roll and the Spit missile screen;
 * - mecha: servo whir and a stomp on every warning; juicy: servo on every warning (its cannons are the volleys);
 * - art: a paint splat on every warning (`sfx_proj_splat_impact`; the director loads `projectile:splat` with the form);
 * - vmu: servo on every warning, and the laser charge (`atk_charge`) on the Laser burst.
 */
export const TELEGRAPH_FLAVOUR: Readonly<Record<BossForm, readonly Flavour[]>> = Object.freeze({
    dragon: Object.freeze([{ id: 'sfx_boss_dragon_roar', attacks: ['Dragonfire', 'Wing volley'], volume: .8 }]),
    giant: Object.freeze([{ id: 'sfx_boss_giant_step', attacks: ['Ground roll', 'Spit missile screen'], volume: .8 }]),
    mecha: Object.freeze([{ id: 'sfx_boss_mecha_servo', volume: .8 }, { id: 'sfx_boss_mecha_stomp', volume: .7, delay: .12 }]),
    juicy: Object.freeze([{ id: 'sfx_boss_mecha_servo', volume: .8 }]),
    art: Object.freeze([{ id: 'sfx_proj_splat_impact', volume: .8 }]),
    vmu: Object.freeze([{ id: 'sfx_boss_mecha_servo', volume: .8 }, { id: 'atk_charge', attacks: ['Laser burst'], volume: .9, legacy: 'charge' }]),
} as Record<BossForm, readonly Flavour[]>);
/** The sound of a boss shot by its art. */
export function volleyId(art: string): SoundId {
    return art === 'missile' ? 'sfx_boss_volley_missile' : art === 'roller' ? 'sfx_boss_volley_roller' : 'sfx_boss_volley_energy';
}
/** The sound a form makes as it enters. */
export const FORM_ENTRY_SOUND: Readonly<Record<BossForm, SoundId>> = {
    dragon: 'sfx_boss_dragon_roar', giant: 'sfx_boss_giant_step', art: 'sfx_boss_giant_step',
    mecha: 'sfx_boss_mecha_stomp', juicy: 'sfx_boss_mecha_stomp', vmu: 'sfx_boss_mecha_servo',
};
const isForm = (form: unknown): form is BossForm => typeof form === 'string' && Object.prototype.hasOwnProperty.call(FORM_ENTRY_SOUND, form);
/** A quiet frame returns this shared frozen array; callers only read it. */
const NO_EVENTS = Object.freeze([]) as readonly SoundEvent[] as SoundEvent[];
const finite = (value: unknown, otherwise = 0): number => typeof value === 'number' && Number.isFinite(value) ? value : otherwise;

type Shot = CombatState['projectiles'][number] & { art?: string };

export class BossSoundTracker {
    private boss: StoryBoss | null = null;
    private form: BossForm | null = null;
    private frame = -1;
    private warning = false;
    private shield = 0;
    private hp0 = 0;
    private dash = 0;
    private vy = 0;
    private wasGrounded = true;
    private volley = 0;
    private out: SoundEvent[] | null = null;

    reset(): void {
        this.boss = null; this.form = null; this.frame = -1; this.warning = false; this.volley = 0;
    }

    /** One frame of boss sounds. Never throws: a malformed state or boss record is skipped (and forgotten). */
    collect(state: CombatState, boss: StoryBoss | null): SoundEvent[] {
        this.out = null;
        try {
            if (!boss) { if (this.boss) this.reset(); return NO_EVENTS; }
            const fighters = state?.fighters;
            if (!fighters?.[0] || !fighters[1] || !isForm(boss.form) || !Number.isFinite(state.frame)) { this.reset(); return NO_EVENTS; }
            this.step(state, boss);
        } catch {
            this.reset();
            this.out = null;
        }
        const out = this.out ?? NO_EVENTS;
        this.out = null;
        return out;
    }

    private emit(id: SoundId, pan: number, volume?: number, delay?: number, rate?: number, legacy?: SoundEvent['legacy']): void {
        const event: SoundEvent = { id, pan };
        if (rate !== undefined) event.rate = rate;
        if (volume !== undefined) event.volume = volume;
        if (delay !== undefined) event.delay = delay;
        if (legacy !== undefined) event.legacy = legacy;
        (this.out ??= []).push(event);
    }

    /** Take the form as seen: the player's state and the frame, without sound. */
    private sync(state: CombatState, boss: StoryBoss): void {
        const p = state.fighters[0];
        this.boss = boss; this.form = boss.form; this.frame = state.frame;
        this.warning = !!boss.warning; this.shield = finite(boss.shieldReadyAt); this.hp0 = finite(p.hp);
        this.dash = finite(p.dash); this.vy = finite(p.vy); this.wasGrounded = p.y >= FLOOR; this.volley = 0;
    }

    private step(state: CombatState, boss: StoryBoss): void {
        const p = state.fighters[0], target = state.fighters[1];
        const bossPan = panFor(target.x);

        // A new form: its body announces itself (the roar, the transform and the warning call are not ours).
        if (boss !== this.boss || boss.form !== this.form) {
            this.emit(FORM_ENTRY_SOUND[boss.form], bossPan, undefined, .25);
            this.sync(state, boss);
            return;
        }
        // The same frame read twice is silent; a frame that went backwards (a reload of the form) resynchronises.
        if (state.frame === this.frame) return;
        if (state.frame < this.frame) { this.sync(state, boss); return; }
        const dt = state.frame - this.frame, before = this.frame - finite(boss.startFrame);
        this.frame = state.frame;

        // The tell before every volley (beat 24 to 76 of the form's period), with the form's flavour.
        if (boss.warning && !this.warning) {
            this.emit('sfx_boss_telegraph', bossPan, undefined, undefined, TELEGRAPH_RATE[boss.form]);
            const attack = boss.warning.attack?.name ?? '';
            for (const f of TELEGRAPH_FLAVOUR[boss.form]) if (!f.attacks || f.attacks.includes(attack)) this.emit(f.id, bossPan, f.volume, f.delay, undefined, f.legacy);
            this.volley = 0;
        }
        this.warning = !!boss.warning;

        // Shots released this frame (boss) or fired this frame (player): their age is at most the frames elapsed.
        const shots = (state.projectiles ?? []) as Shot[];
        for (const shot of shots) {
            const age = shot.age ?? 0;
            if (age < 1 || age > dt) continue;
            if (shot.owner === 1 && shot.shape === 'bossHazard') {
                this.emit(volleyId(shot.art ?? ''), panFor(shot.x), this.volley++ > 0 ? .7 : undefined);
            } else if (shot.owner === 0) {
                if (shot.shape === 'bossAutoShot') this.emit('sfx_boss_player_shot', panFor(shot.x), .35);
                else if (shot.shape === 'bossBeam') this.emit('sfx_boss_player_beam', panFor(shot.x));
                else if (shot.shape === 'bossBall') this.emit('sfx_boss_player_ball', panFor(shot.x));
            }
        }
        for (const blast of boss.blasts ?? []) if (blast.until - 20 > before) this.emit('sfx_boss_explosion_small', panFor(blast.x));
        for (const impact of boss.impacts ?? []) if (impact.until - 9 > before) this.emit('sfx_boss_hit', panFor(impact.x));

        // The player's moves in the form.
        const shield = finite(boss.shieldReadyAt, this.shield);
        if (shield > this.shield) this.emit('sfx_boss_shield', panFor(p.x));
        this.shield = shield;
        if (p.dash > this.dash) this.emit('atk_dash', panFor(p.x), undefined, undefined, undefined, 'dash');
        this.dash = finite(p.dash, this.dash);
        if (!this.wasGrounded && p.vy < this.vy - 5) this.emit('sfx_jump', panFor(p.x));
        this.wasGrounded = p.y >= FLOOR; this.vy = finite(p.vy, this.vy);
        if (p.hp < this.hp0) {
            this.emit('sfx_impact_heavy', panFor(p.x), undefined, undefined, undefined, 'hitHeavy');
            this.emit('sfx_counter_hit', panFor(p.x), .6);
        }
        this.hp0 = finite(p.hp, this.hp0);
    }
}
