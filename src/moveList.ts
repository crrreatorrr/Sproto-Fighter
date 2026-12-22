/**
 * The pause menu's move list: the current fighter's own moves with the player's bindings,
 * followed by the techniques every fighter shares. Read-only: built from the same move data
 * the simulation uses.
 */
import { COMBAT_STYLES, ROSTER, THROW_BREAK_FRAMES, createState, getMove, type Action, type AttackAim, type FighterId, type MoveId, type PlayableFighterId } from './core';

export interface MoveRow { name: string; input: string; detail: string }
export type Prompt = (action: Action) => string;

/** A move's numbers; `aim` gives those of its version with a direction held. */
const frames = (id: PlayableFighterId, move: MoveId, aim?: AttackAim) => {
    const fighter = createState(id, 'dummy').fighters[0];
    if (aim) fighter.move = { id: move, t: 0, hit: false, connected: false, wave: -1, aim };
    return getMove(fighter, move);
};
const title = (text: string) => text.replace(/^signature:/, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/^./, c => c.toUpperCase());

/** The fighter's attacks, strongest information first: what to press, how fast it is, what it does. */
export function fighterMoves(id: FighterId, p: Prompt): MoveRow[] {
    const fighter = id as PlayableFighterId, style = COMBAT_STYLES[fighter];
    const row = (name: string, input: string, move: MoveId, note = '', aim?: AttackAim): MoveRow => {
        const m = frames(fighter, move, aim);
        return { name, input, detail: `${m.startup}f startup · ${m.damage} damage${m.low ? ' · low' : ''}${note ? ' · ' + note : ''}` };
    };
    const special = frames(fighter, 'special');
    return [
        row('Light', p('light'), 'light', 'chains into itself once'),
        row('Low jab', `${p('down')} + ${p('light')}`, 'low', 'must be blocked crouching'),
        row('Medium', p('medium'), 'medium'),
        row('Low medium', `${p('down')} + ${p('medium')}`, 'medium', 'must be blocked crouching', 'down'),
        row('Diagonal', `${p('up')} + forward + ${p('medium')}`, 'medium', 'launches the rival', 'upForward'),
        row('Finisher', p('heavy'), 'heavy', 'ends a combo; knocks down'),
        row('Sweep', `${p('down')} + ${p('heavy')}`, 'sweep', 'knocks down'),
        row('Launcher', `${p('launcher')} or ${p('up')} + ${p('light')}`, 'launcher', `then ${p('up')} to chase`),
        row('Air attacks', `${p('light')} / ${p('medium')} / ${p('heavy')} in the air`, 'airHeavy', `${p('down')} + ${p('heavy')} dives`),
        row(`Ranged: ${title(style.projectile.shape)}`, p('bolt'), 'bolt', style.projectile.horizontal ? 'travels level' : `aim with ${p('up')} / ${p('down')}`),
        row('Throw', `${p('grab')} (+ direction)`, 'grab', 'beats a block'),
        { name: `Team Special: ${ROSTER[fighter].special}`, input: `${p('special')} with 3 relay charges`,
            detail: `${special.startup}f startup · ${style.specialFrames.length} hits · ${Math.round(special.range)} px reach` },
    ];
}
/** Techniques that work the same for the whole roster. */
export function sharedTechniques(p: Prompt): MoveRow[] {
    return [
        { name: 'Block', input: `${p('block')} or hold away`, detail: `add ${p('down')} against lows; ${p('block')} holds your ground; blocked heavies still chip` },
        { name: 'Dash', input: 'Double-tap ← or →', detail: 'toward the rival dashes in, away dashes back; keep holding forward to run' },
        { name: 'Chain', input: `${p('light')} → ${p('medium')} → ${p('heavy')}`, detail: 'three hits ending in a finisher earn a relay charge' },
        { name: 'Dash cancel', input: 'Double-tap forward after a hit', detail: 'cuts recovery so the combo can continue; once per combo' },
        { name: 'Jump cancel', input: `${p('up')} after Launcher or Medium hits`, detail: 'follow the rival into the air' },
        { name: 'Throw tech', input: `${p('grab')} when caught`, detail: `inside the first ${THROW_BREAK_FRAMES} frames` },
        { name: 'Quick rise', input: `Hold ${p('down')} as you land`, detail: `hold ${p('up')} instead to stay down longer` },
    ];
}
