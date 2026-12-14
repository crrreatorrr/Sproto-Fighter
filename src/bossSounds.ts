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
 * | `warning` null → set (beat 24, 52 frames)     | `sfx_boss_telegraph` pitched by form, plus the body sound    |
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
/** The form's body sound: the dragon roars, the giants step, the machines whir. */
export const FORM_BODY_SOUND: Readonly<Record<BossForm, SoundId>> = {
    dragon: 'sfx_boss_dragon_roar', giant: 'sfx_boss_giant_step', art: 'sfx_boss_giant_step',
    mecha: 'sfx_boss_mecha_servo', juicy: 'sfx_boss_mecha_servo', vmu: 'sfx_boss_mecha_servo',
};
/** The sound of a boss shot by its art. */
export function volleyId(art: string): SoundId {
    return art === 'missile' ? 'sfx_boss_volley_missile' : art === 'roller' ? 'sfx_boss_volley_roller' : 'sfx_boss_volley_energy';
}
/** The sound a form makes as it enters. */
export const FORM_ENTRY_SOUND: Readonly<Record<BossForm, SoundId>> = {
    dragon: 'sfx_boss_dragon_roar', giant: 'sfx_boss_giant_step', art: 'sfx_boss_giant_step',
    mecha: 'sfx_boss_mecha_stomp', juicy: 'sfx_boss_mecha_stomp', vmu: 'sfx_boss_mecha_servo',
};

type Shot = CombatState['projectiles'][number] & { art?: string };

export class BossSoundTracker {
    private boss: StoryBoss | null = null;
    private form: BossForm | null = null;
    private frame = -1;
    private warning = false;
    private shield = 0;
    private hp = [0, 0];
    private dash = 0;
    private vy = 0;
    private wasGrounded = true;
    private volley = 0;

    reset(): void {
        this.boss = null; this.form = null; this.frame = -1; this.warning = false; this.volley = 0;
    }

    collect(state: CombatState, boss: StoryBoss | null): SoundEvent[] {
        if (!boss) { if (this.boss) this.reset(); return []; }
        const out: SoundEvent[] = [];
        const [p, target] = state.fighters;
        const bossPan = panFor(target.x);
        const emit = (id: SoundId, pan: number, extra: Omit<SoundEvent, 'id' | 'pan'> = {}) => out.push({ id, pan, ...extra });

        // A new form: its body announces itself (the roar, the transform and the warning call are not ours).
        if (boss !== this.boss || boss.form !== this.form) {
            emit(FORM_ENTRY_SOUND[boss.form], bossPan, { delay: .25 });
            this.boss = boss; this.form = boss.form; this.frame = state.frame;
            this.warning = !!boss.warning; this.shield = boss.shieldReadyAt; this.hp = [p.hp, target.hp];
            this.dash = p.dash; this.vy = p.vy; this.wasGrounded = p.y >= FLOOR; this.volley = 0;
            return out;
        }
        if (state.frame <= this.frame) return out;
        const dt = state.frame - this.frame, before = this.frame - boss.startFrame;
        this.frame = state.frame;

        // The tell before every volley (beat 24 to 76 of the form's period).
        if (boss.warning && !this.warning) {
            emit('sfx_boss_telegraph', bossPan, { rate: TELEGRAPH_RATE[boss.form] });
            if (boss.form !== 'dragon' || boss.warning.attack.name === 'Dragonfire') emit(FORM_BODY_SOUND[boss.form], bossPan, { volume: .8 });
            this.volley = 0;
        }
        this.warning = !!boss.warning;

        // Shots released this frame (boss) or fired this frame (player): their age is at most the frames elapsed.
        for (const shot of state.projectiles as Shot[]) {
            const age = shot.age ?? 0;
            if (age < 1 || age > dt) continue;
            if (shot.owner === 1 && shot.shape === 'bossHazard') {
                emit(volleyId(shot.art ?? ''), panFor(shot.x), this.volley++ > 0 ? { volume: .7 } : {});
            } else if (shot.owner === 0) {
                if (shot.shape === 'bossAutoShot') emit('sfx_boss_player_shot', panFor(shot.x), { volume: .35 });
                else if (shot.shape === 'bossBeam') emit('sfx_boss_player_beam', panFor(shot.x));
                else if (shot.shape === 'bossBall') emit('sfx_boss_player_ball', panFor(shot.x));
            }
        }
        for (const blast of boss.blasts) if (blast.until - 20 > before) emit('sfx_boss_explosion_small', panFor(blast.x));
        for (const impact of boss.impacts) if (impact.until - 9 > before) emit('sfx_boss_hit', panFor(impact.x));

        // The player's moves in the form.
        if (boss.shieldReadyAt > this.shield) emit('sfx_boss_shield', panFor(p.x));
        this.shield = boss.shieldReadyAt;
        if (p.dash > this.dash) emit('atk_dash', panFor(p.x), { legacy: 'dash' });
        this.dash = p.dash;
        if (!this.wasGrounded && p.vy < this.vy - 5) emit('sfx_jump', panFor(p.x));
        this.wasGrounded = p.y >= FLOOR; this.vy = p.vy;
        if (p.hp < this.hp[0]) { emit('sfx_impact_heavy', panFor(p.x), { legacy: 'hitHeavy' }); emit('sfx_counter_hit', panFor(p.x), { volume: .6 }); }
        this.hp = [p.hp, target.hp];
        return out;
    }
}
