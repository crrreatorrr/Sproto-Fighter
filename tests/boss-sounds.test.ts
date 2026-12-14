import { describe, expect, it } from 'vitest';
import { A, createState } from '../src/core';
import { BOSS_BALL, BOSS_BEAM, BOSS_SHIELD, startStoryBoss, stepStoryBoss, type BossForm } from '../src/storyBoss';
import { BossSoundTracker, FORM_ENTRY_SOUND, TELEGRAPH_FLAVOUR, TELEGRAPH_RATE, volleyId } from '../src/bossSounds';
import { bossFormScopes } from '../src/musicDirector';
import { SOUND_CATALOG } from '../src/soundCatalog';
import { SOUND_IDS, type SoundEvent } from '../src/audioTypes';

const ids = new Set<string>(SOUND_IDS);
/** The music director and the announcer own these (lead decision); the boss tracker must never emit them. */
const NOT_OURS = ['sfx_boss_intro_roar', 'sfx_boss_phase_riser', 'sfx_boss_transform_hit', 'sfx_boss_defeat_explosion', 'sfx_crowd_roar_ko', 'vo_boss_warning'];
const PERIOD: Record<BossForm, number> = { vmu: 144, giant: 166, mecha: 136, dragon: 142, art: 150, juicy: 140 };

function fight(form: BossForm) {
    const state = createState('highsproto', 'cpu', 'vela');
    state.godMode = true;
    const boss = startStoryBoss(state, form), tracker = new BossSoundTracker();
    const heard: (SoundEvent & { age: number })[] = [];
    const listen = () => {
        for (const e of tracker.collect(state, boss)) {
            expect(ids.has(e.id), e.id).toBe(true);
            expect(NOT_OURS).not.toContain(e.id);
            heard.push({ ...e, age: state.frame - boss.startFrame });
        }
    };
    listen();
    return { state, boss, tracker, heard, listen, tick: (input = 0) => { stepStoryBoss(state, boss, input); listen(); } };
}

describe('story boss sounds', () => {
    it.each(['giant', 'mecha', 'dragon', 'juicy', 'art', 'vmu'] as const)('%s: entry, a telegraph at beat 24 and a volley sound per shot from beat 76', form => {
        const { heard, tick, state, boss } = fight(form);
        expect(heard[0]).toMatchObject({ id: FORM_ENTRY_SOUND[form], age: 0 });
        let released = 0;
        for (let n = 0; n < PERIOD[form] * 2; n++) {
            const before = boss.pending.length + (boss.warning ? boss.warning.shots.length : 0);
            tick();
            released += boss.releasedAt === state.frame - boss.startFrame ? Math.max(0, before - boss.pending.length - (boss.warning ? boss.warning.shots.length : 0)) : 0;
        }
        const telegraphs = heard.filter(e => e.id === 'sfx_boss_telegraph');
        expect(telegraphs.map(e => e.age)).toEqual([24, 24 + PERIOD[form]]);
        expect(telegraphs[0].rate).toBe(TELEGRAPH_RATE[form]);
        const volleys = heard.filter(e => e.id.startsWith('sfx_boss_volley_'));
        expect(volleys.length).toBe(released);
        expect(volleys.length).toBeGreaterThan(0);
        expect(Math.min(...volleys.map(e => e.age))).toBeGreaterThanOrEqual(76);
        // The first shot of a volley is full level, the rest of it lower.
        expect(volleys[0].volume).toBeUndefined();
        if (volleys.length > 1 && volleys[1].age < 24 + PERIOD[form]) expect(volleys[1].volume).toBe(.7);
        // The player's auto-fire, every 12 frames, quietly.
        const shots = heard.filter(e => e.id === 'sfx_boss_player_shot');
        expect(shots.length).toBe(Math.floor(PERIOD[form] * 2 / 12));
        expect(shots[0].volume).toBe(.35);
    });
    it('maps boss shot art to its volley sound', () => {
        expect(volleyId('missile')).toBe('sfx_boss_volley_missile');
        expect(volleyId('roller')).toBe('sfx_boss_volley_roller');
        for (const art of ['laser', 'bolt', 'diamond', 'orb', 'seed']) expect(volleyId(art)).toBe('sfx_boss_volley_energy');
    });
    it('voices the player weapons, shield, dash and hits on the form', () => {
        const { heard, tick } = fight('giant');
        tick(BOSS_BEAM); tick(0); tick(BOSS_BALL); tick(0); tick(BOSS_SHIELD); tick(0); tick(A.dash); tick(0);
        for (let n = 0; n < 60; n++) tick();
        const names = heard.map(e => e.id);
        for (const id of ['sfx_boss_player_beam', 'sfx_boss_player_ball', 'sfx_boss_shield', 'atk_dash', 'sfx_boss_hit']) expect(names, id).toContain(id);
        expect(names.filter(n => n === 'sfx_boss_player_beam')).toHaveLength(1);
        expect(names.filter(n => n === 'sfx_boss_shield')).toHaveLength(1);
    });
    it('voices the player being hurt, and stays silent on a frame read twice', () => {
        const { state, boss, heard, tick, tracker } = fight('mecha');
        state.godMode = false;
        for (let n = 0; n < 400 && state.fighters[0].hp === 1000; n++) tick();
        expect(state.fighters[0].hp).toBeLessThan(1000);
        expect(heard.map(e => e.id)).toContain('sfx_impact_heavy');
        expect(tracker.collect(state, boss)).toEqual([]);
    });
    it('a form change plays the new form\'s entry; the defeat itself is the director\'s', () => {
        const { state, heard, tracker } = fight('giant');
        state.fighters[1].hp = 3;
        const giant = startStoryBoss(state, 'giant'); // a fresh record, as main.ts makes one per form
        tracker.collect(state, giant);
        for (let n = 0; n < 40 && state.winner === null; n++) { stepStoryBoss(state, giant, 0); heard.push(...tracker.collect(state, giant).map(e => ({ ...e, age: 0 }))); }
        state.fighters[1].hp = 3;
        for (let n = 0; n < 40 && state.winner === null; n++) { stepStoryBoss(state, giant, 0); heard.push(...tracker.collect(state, giant).map(e => ({ ...e, age: 0 }))); }
        expect(state.winner).toBe(0);
        const mecha = startStoryBoss(state, 'mecha');
        const entry = tracker.collect(state, mecha).map(e => e.id);
        expect(entry).toEqual([FORM_ENTRY_SOUND.mecha]);
        for (const e of heard) expect(NOT_OURS).not.toContain(e.id);
        expect(tracker.collect(state, null)).toEqual([]);
    });
});

describe('story boss sounds: §5 flavours, steady state and odd input', () => {
    it.each(['giant', 'mecha', 'dragon', 'juicy', 'art', 'vmu'] as const)('%s: each telegraph carries the form\'s flavour for its attack', form => {
        const { state, boss, tracker } = fight(form);
        const seen = new Set<string>();
        for (let n = 0; n < PERIOD[form] * 4; n++) {
            stepStoryBoss(state, boss, 0);
            const events = tracker.collect(state, boss);
            if (!events.some(e => e.id === 'sfx_boss_telegraph')) continue;
            const attack = boss.warning!.attack.name;
            seen.add(attack);
            const expected = TELEGRAPH_FLAVOUR[form].filter(f => !f.attacks || f.attacks.includes(attack)).map(f => f.id);
            const flavourIds = new Set<string>(Object.values(TELEGRAPH_FLAVOUR).flat().map(f => f.id));
            expect(events.map(e => e.id).filter(id => flavourIds.has(id)), `${form} ${attack}`).toEqual(expected);
        }
        expect(seen.size).toBeGreaterThanOrEqual(3);
    });
    it('flavours match §5 and are loaded with the form', () => {
        const ids = (form: BossForm) => TELEGRAPH_FLAVOUR[form].map(f => f.id);
        expect(TELEGRAPH_FLAVOUR.dragon[0].attacks).toEqual(['Dragonfire', 'Wing volley']);
        expect(TELEGRAPH_FLAVOUR.giant[0].attacks).toEqual(['Ground roll', 'Spit missile screen']);
        expect(ids('mecha')).toEqual(['sfx_boss_mecha_servo', 'sfx_boss_mecha_stomp']);
        expect(ids('juicy')).toEqual(['sfx_boss_mecha_servo']);
        expect(ids('art')).toEqual(['sfx_proj_splat_impact']);
        expect(ids('vmu')).toEqual(['sfx_boss_mecha_servo', 'atk_charge']);
        // Every flavour and entry sound is in a scope the director loads for that form (or boot / boss).
        for (const form of ['giant', 'mecha', 'dragon', 'juicy', 'art', 'vmu'] as const) {
            const scopes = new Set<string>(['boot', 'boss', ...bossFormScopes(form)]);
            for (const id of [...ids(form), FORM_ENTRY_SOUND[form]]) expect(scopes.has(SOUND_CATALOG[id].scope), `${form}: ${id} (${SOUND_CATALOG[id].scope})`).toBe(true);
        }
    });
    it('returns one shared frozen empty array on quiet frames', () => {
        const { state, boss, tracker } = fight('giant');
        stepStoryBoss(state, boss, 0);
        const a = tracker.collect(state, boss);
        stepStoryBoss(state, boss, 0);
        const b = tracker.collect(state, boss);
        expect(a).toEqual([]);
        expect(b).toBe(a);
        expect(Object.isFrozen(a)).toBe(true);
        expect(tracker.collect(state, null)).toBe(a);
    });
    it('never throws on a malformed state or boss record, and a frame that goes backwards resynchronises silently', () => {
        const { state, boss, tracker } = fight('mecha');
        for (let n = 0; n < 30; n++) stepStoryBoss(state, boss, 0);
        tracker.collect(state, boss);
        const odd: [unknown, unknown][] = [
            [{ ...state, fighters: [] }, boss], [{ ...state, fighters: undefined }, boss], [null, boss], [state, { ...boss, form: 'moon' }],
            [{ ...state, frame: NaN }, boss], [{ ...state, frame: state.frame + 1, projectiles: undefined }, boss],
            [state, { ...boss, blasts: undefined, impacts: null, warning: { attack: undefined, shots: [] } }],
            [{ ...state, frame: state.frame + 2, fighters: state.fighters.map(f => ({ ...f, hp: NaN, x: NaN })) }, boss],
        ];
        for (const [s, b] of odd) {
            expect(() => tracker.collect(s as never, b as never)).not.toThrow();
            for (const e of tracker.collect(s as never, b as never)) expect(ids.has(e.id), e.id).toBe(true);
        }
        const fresh = fight('dragon');
        for (let n = 0; n < 10; n++) fresh.tick();
        fresh.state.frame -= 5;
        expect(fresh.tracker.collect(fresh.state, fresh.boss)).toEqual([]);
        fresh.state.frame += 5;
        expect(() => fresh.tick()).not.toThrow();
    });
});
