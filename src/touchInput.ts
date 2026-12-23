import { A, type Action } from './core';

/**
 * Fingers on the on-screen controls, turned into the same action bits the keyboard and controller
 * produce. Pure: no DOM and no clock, so tests drive it with plain numbers. src/touchControls.ts draws
 * the controls and feeds it pointer events; the simulation only ever sees the mask `take()` returns.
 */
export interface Circle { readonly x: number; readonly y: number; readonly r: number }
export type TouchAction = Exclude<Action, 'left' | 'right' | 'up' | 'down'>;
/** Centres and radii in one coordinate space (CSS pixels), as drawn. */
export interface TouchLayout {
    readonly pad: Circle;
    readonly buttons: readonly (Circle & { readonly action: TouchAction })[];
}

/** Sliding a finger between these releases one and presses the next. Block and Dash instead stay with their finger until it lifts. */
export const SLIDE_ACTIONS: ReadonlySet<TouchAction> = new Set<TouchAction>(['light', 'medium', 'heavy', 'launcher', 'bolt', 'grab', 'special']);

/** How far outside its drawn edge a control still takes a finger, in radii. */
export const PAD_REACH = 1.5, BUTTON_REACH = 1.3;
/** A thumb dragged past this many pad radii pulls the pad's centre along, so turning back never needs a long travel. */
export const PAD_FOLLOW = 1.35;
/** The middle of the pad that means no direction, in radii; a thumb already steering keeps its direction a little further in. */
export const PAD_DEAD_ZONE = .18, PAD_DEAD_ZONE_HELD = .13;
/** Left / right is on below this angle from the horizontal, up / down above the other; between the two both are, which is a diagonal. */
export const HORIZONTAL_MAX_DEGREES = 62, VERTICAL_MIN_DEGREES = 32;
/** A direction already on holds this many degrees past its border, so a thumb resting there does not flicker. */
export const ANGLE_HYSTERESIS = 5;
/** A sliding finger keeps its button this much past the edge, and until the next one is nearer by the margin (both in reaches). */
const SLIDE_KEEP = 1.1, SLIDE_MARGIN = .08;

const HORIZONTAL = A.left | A.right, VERTICAL = A.up | A.down;

/** The direction bits for a thumb at (dx, dy) from the pad's centre; `held` is what it gave before. Never two opposite directions. */
export function padDirection(dx: number, dy: number, r: number, held = 0): number {
    if (Math.hypot(dx, dy) < r * (held ? PAD_DEAD_ZONE_HELD : PAD_DEAD_ZONE)) return 0;
    const degrees = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI;
    let bits = 0;
    if (degrees < HORIZONTAL_MAX_DEGREES + (held & HORIZONTAL ? ANGLE_HYSTERESIS : 0)) bits |= dx < 0 ? A.left : A.right;
    if (degrees > VERTICAL_MIN_DEGREES - (held & VERTICAL ? ANGLE_HYSTERESIS : 0)) bits |= dy < 0 ? A.up : A.down;
    return bits;
}

/** Later input wins: `bits` replace any opposite or same-axis direction in `mask`. */
const overDirection = (mask: number, bits: number) => mask & ~((bits & HORIZONTAL ? HORIZONTAL : 0) | (bits & VERTICAL ? VERTICAL : 0)) | bits;

interface Finger {
    /**
     * `resting` was steering when releaseAll dropped it and steers again on its next move. `waiting` does so from the
     * pad's centre once it moves over the pad: the pad went elsewhere, or came after the finger. `spent` does nothing until it lifts.
     */
    role: 'pad' | 'resting' | 'waiting' | 'slide' | 'sticky' | 'spent';
    /** The pad centre this finger steers from (see PAD_FOLLOW). */
    originX: number; originY: number;
    /** Index of the button it holds, or -1. */
    button: number;
}

export class TouchInput {
    private layout: TouchLayout | null = null;
    private readonly fingers = new Map<number, Finger>();
    private padFinger: number | null = null;
    private padBits = 0;
    /** Directions of the pad that no take() has returned yet. */
    private padFresh = 0;
    private knobX = 0; private knobY = 0;
    /** Pressed since the last take(), even if already released. */
    private pressed = 0;

    /**
     * Use these controls from now on. Nothing stays held, for where a finger rests may mean something else now, but a
     * thumb that was steering does so again on its next move over the pad. Any other finger has to lift and press again.
     */
    setLayout(layout: TouchLayout): void {
        const before = this.layout?.pad, { x, y, r } = layout.pad;
        this.releaseAll();
        // Where only the buttons changed (a boss form), the thumb goes on from the centre it had.
        const moved = !before || Math.hypot(before.x - x, before.y - y) + Math.abs(before.r - r) >= 1;
        if (moved) for (const finger of this.fingers.values()) if (finger.role === 'resting') finger.role = 'waiting';
        this.layout = layout;
    }

    /** A finger landed. True when it is on a control and belongs to it until it lifts. */
    down(id: number, x: number, y: number): boolean {
        // An id that is still known lifted without telling us.
        this.cancel(id);
        const target = this.hit(x, y);
        if (target === null) return false;
        if (target === 'pad') {
            // The newest finger steers; an older one waits and takes over again when this one lifts.
            const older = this.padFinger === null ? undefined : this.fingers.get(this.padFinger);
            if (older) older.role = 'resting';
            this.padBits = 0;
            const finger: Finger = { role: 'pad', originX: this.layout!.pad.x, originY: this.layout!.pad.y, button: -1 };
            this.fingers.set(id, finger);
            this.padFinger = id;
            this.steer(finger, x, y);
            this.pressed = overDirection(this.pressed, this.padBits);
        } else {
            const { action } = this.layout!.buttons[target];
            this.fingers.set(id, { role: SLIDE_ACTIONS.has(action) ? 'slide' : 'sticky', originX: 0, originY: 0, button: target });
            this.pressed |= A[action];
        }
        return true;
    }

    /**
     * A moving finger that came down before the controls were there to hear it. True when it is over a free pad and
     * steers from now on. A button never takes one: an attack needs a press of its own.
     */
    adopt(id: number, x: number, y: number): boolean {
        if (this.fingers.has(id) || this.padFinger !== null || this.hit(x, y) !== 'pad') return false;
        this.fingers.set(id, { role: 'waiting', originX: 0, originY: 0, button: -1 });
        this.move(id, x, y);
        return true;
    }

    move(id: number, x: number, y: number): void {
        const finger = this.fingers.get(id);
        if (!finger || !this.layout) return;
        if (this.padFinger === null && (finger.role === 'resting' || (finger.role === 'waiting' && this.hit(x, y) === 'pad'))) {
            if (finger.role === 'waiting') { finger.originX = this.layout.pad.x; finger.originY = this.layout.pad.y; }
            finger.role = 'pad'; this.padFinger = id;
        }
        if (finger.role === 'pad') this.steer(finger, x, y);
        else if (finger.role === 'slide') {
            const next = this.slideTarget(finger.button, x, y);
            if (next === finger.button) return;
            finger.button = next;
            if (next >= 0) this.pressed |= A[this.layout.buttons[next].action];
        }
    }

    up(id: number): void {
        // A quick flick starts in the middle of the pad: the direction it ended on counts even if no frame saw it.
        // Directions the thumb only passed through between two frames do not, or a sideways reversal could jump.
        if (id === this.padFinger) this.pressed = overDirection(this.pressed, this.padBits & this.padFresh);
        this.cancel(id);
    }

    /** The browser took the finger away. Safe for ids that never landed here. */
    cancel(id: number): void {
        if (id === this.padFinger) this.centre();
        this.fingers.delete(id);
    }

    /**
     * Drop everything held and pending (round transitions, pause, losing the window). A finger that stays on the
     * glass keeps steering on its next move, but one on a button has to lift and press again, so an attack held
     * through a transition never comes out by itself.
     */
    releaseAll(): void {
        for (const finger of this.fingers.values()) {
            if (finger.role === 'pad') finger.role = 'resting';
            else if (finger.role !== 'resting' && finger.role !== 'waiting') finger.role = 'spent';
            finger.button = -1;
        }
        this.centre();
        this.pressed = 0;
    }

    /** The action bits held right now. */
    held(): number {
        let mask = this.padBits;
        for (const { button } of this.fingers.values()) if (button >= 0) mask |= A[this.layout!.buttons[button].action];
        return mask;
    }

    /** The mask for one simulation step: what is held, plus every press since the last call, so the shortest tap still counts. */
    take(): number {
        const mask = overDirection(this.pressed, this.padBits) | this.held();
        this.pressed = 0; this.padFresh = 0;
        return mask;
    }

    /** For drawing: where the thumb is on the pad, from -1 to 1 on each axis and never outside the circle. */
    get knob(): { readonly x: number; readonly y: number } { return { x: this.knobX, y: this.knobY }; }
    /** For drawing: the direction bits the pad gives. */
    get direction(): number { return this.padBits; }
    /** Whether any finger that landed on a control is still down. */
    get touched(): boolean { return this.fingers.size > 0; }

    private centre(): void { this.padFinger = null; this.padBits = 0; this.padFresh = 0; this.knobX = 0; this.knobY = 0; }

    private steer(finger: Finger, x: number, y: number): void {
        const { r } = this.layout!.pad;
        let dx = x - finger.originX, dy = y - finger.originY;
        const distance = Math.hypot(dx, dy), far = r * PAD_FOLLOW;
        if (distance > far) {
            const pull = 1 - far / distance;
            finger.originX += dx * pull; finger.originY += dy * pull;
            dx -= dx * pull; dy -= dy * pull;
        }
        const bits = padDirection(dx, dy, r, this.padBits);
        this.padFresh = this.padFresh & bits | bits & ~this.padBits;
        this.padBits = bits;
        const scale = 1 / Math.max(r, Math.hypot(dx, dy));
        this.knobX = dx * scale; this.knobY = dy * scale;
    }

    /** Distance from button `index` as a share of its reach: 1 is the furthest a finger is still taken. */
    private distance(index: number, x: number, y: number): number {
        const button = this.layout!.buttons[index];
        return Math.hypot(x - button.x, y - button.y) / (button.r * BUTTON_REACH);
    }

    /** The control whose reach a landing finger is deepest in, or null. */
    private hit(x: number, y: number): number | 'pad' | null {
        if (!this.layout) return null;
        const { pad, buttons } = this.layout;
        let best: number | 'pad' | null = null, nearest = 1;
        const fromPad = Math.hypot(x - pad.x, y - pad.y) / (pad.r * PAD_REACH);
        if (fromPad <= nearest) { best = 'pad'; nearest = fromPad; }
        for (let i = 0; i < buttons.length; i++) {
            const d = this.distance(i, x, y);
            if (d <= nearest) { best = i; nearest = d; }
        }
        return best;
    }

    /** The attack button under a sliding finger that holds `current`, or -1 off all of them. */
    private slideTarget(current: number, x: number, y: number): number {
        const buttons = this.layout!.buttons;
        let best = -1, nearest = 1;
        for (let i = 0; i < buttons.length; i++) {
            if (!SLIDE_ACTIONS.has(buttons[i].action)) continue;
            const d = this.distance(i, x, y);
            if (d <= nearest) { best = i; nearest = d; }
        }
        if (current < 0 || best === current) return best;
        const own = this.distance(current, x, y);
        return own <= SLIDE_KEEP && (best < 0 || nearest > own - SLIDE_MARGIN) ? current : best;
    }
}
