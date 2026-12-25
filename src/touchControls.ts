import { A, WIDTH, type Action } from './core';
import { BUTTON_REACH, PAD_REACH, TouchInput, type Circle, type TouchAction, type TouchLayout } from './touchInput';

/**
 * The on-screen fight controls: a movement pad under one thumb, the fight buttons under the other and a pause
 * button. This file draws them, measures where they really are and passes pointer events to TouchInput, which
 * decides what they mean. main.ts asks `take()` for one input mask per simulation step and calls `update()`
 * once per rendered frame. Styles are in touchControls.css, which main.ts imports.
 *
 * The host is `#fight-view`, not `.canvas-wrap`: on a wide screen the controls lie over the outer thirds of the
 * picture and the bars beside it, on a tall one they sit below the picture, and both must be inside the host.
 */

// ---- Settings ----

export type TouchMode = 'auto' | 'on' | 'off';
export type TouchSize = 'small' | 'medium' | 'large';
export interface TouchSettings {
    /** Automatic shows the controls while the player uses touch. "On" also lets a mouse press them. */
    mode: TouchMode;
    size: TouchSize;
    /** How solid the controls look at rest; a pressed one is always solid. */
    opacity: number;
    /** Movement on the right, fight buttons on the left. */
    mirrored: boolean;
}
export const TOUCH_KEY = 'sproto-arena-touch';
export const TOUCH_MODES: readonly TouchMode[] = ['auto', 'on', 'off'], TOUCH_SIZES: readonly TouchSize[] = ['small', 'medium', 'large'];
export const MIN_TOUCH_OPACITY = .3, MAX_TOUCH_OPACITY = 1;
export const TOUCH_DEFAULTS: Readonly<TouchSettings> = { mode: 'auto', size: 'medium', opacity: .7, mirrored: false };

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** `from` with everything unusable replaced by what `base` has. */
export function cleanTouchSettings(from: unknown, base: Readonly<TouchSettings> = TOUCH_DEFAULTS): TouchSettings {
    const { mode, size, opacity, mirrored } = (from && typeof from === 'object' ? from : {}) as Record<keyof TouchSettings, unknown>;
    return {
        mode: TOUCH_MODES.includes(mode as TouchMode) ? mode as TouchMode : base.mode,
        size: TOUCH_SIZES.includes(size as TouchSize) ? size as TouchSize : base.size,
        opacity: typeof opacity === 'number' && Number.isFinite(opacity)
            ? Math.min(MAX_TOUCH_OPACITY, Math.max(MIN_TOUCH_OPACITY, Math.round(opacity * 100) / 100)) : base.opacity,
        mirrored: typeof mirrored === 'boolean' ? mirrored : base.mirrored,
    };
}

/** What the browser saved, or the defaults. Never throws. */
export function loadTouchSettings(storage: Store | null): TouchSettings {
    try { return cleanTouchSettings(JSON.parse(storage?.getItem(TOUCH_KEY) ?? 'null')); }
    catch { return { ...TOUCH_DEFAULTS }; }
}

/** Save the settings; false when the browser will not store them. */
export function saveTouchSettings(storage: Store | null, settings: TouchSettings): boolean {
    if (!storage) return false;
    try { storage.setItem(TOUCH_KEY, JSON.stringify(cleanTouchSettings(settings))); return true; }
    catch { return false; }
}

// ---- Names ----

const LABELS: Readonly<Record<Action, string>> = {
    left: '←', right: '→', up: '↑', down: '↓', light: 'Light', medium: 'Medium', heavy: 'Finisher', launcher: 'Launcher',
    bolt: 'Ranged', grab: 'Grab', special: 'Special', dash: 'Dash', block: 'Block',
};
/** What the same buttons do in a transformed story-boss form (bossFightInput in storyBoss.ts); null has no use there and is hidden. */
const BOSS_LABELS: Readonly<Partial<Record<Action, string | null>>> = {
    light: 'Beam', bolt: 'Beam', medium: 'Ball', heavy: 'Shield', block: 'Shield', launcher: 'Jump', grab: null, special: null,
};
/** The name printed on a control, for prompts. An action with no control in a boss form reads "—", like an unbound key. */
export function touchPrompt(action: Action, boss = false): string {
    const inForm = boss ? BOSS_LABELS[action] : undefined;
    return inForm === null ? '—' : inForm ?? LABELS[action];
}

// ---- Geometry ----

/**
 * Where each button sits, in units of a main button's radius from the middle of the diamond. The diamond is the
 * controller's: Light X, Medium Y, Finisher B, Launcher A. Block and Dash fill its two upper corners because a
 * sliding finger never presses them, so a sloppy Light, Medium, Finisher sweep cannot set off anything else;
 * Team Special stands apart at the far side for the same reason. A left-handed layout mirrors all of it.
 */
export const BUTTON_SPOTS: Readonly<Record<TouchAction, Circle>> = {
    light: { x: -1.5, y: 0, r: 1 }, medium: { x: 0, y: -1.5, r: 1 }, heavy: { x: 1.5, y: 0, r: 1 }, launcher: { x: 0, y: 1.5, r: 1 },
    dash: { x: -1.95, y: -1.95, r: .88 }, block: { x: 1.95, y: -1.95, r: .88 }, bolt: { x: -1.95, y: 1.95, r: .88 }, grab: { x: 1.95, y: 1.95, r: .88 },
    special: { x: -3.5, y: 0, r: .88 },
};
export const PAD_RADIUS = 2.3;
/** From the diamond's middle to the group's edges, in the same units. */
export const BUTTONS_NEAR = 2.83, BUTTONS_FAR = 4.38;
const BUTTONS_WIDE = BUTTONS_NEAR + BUTTONS_FAR, BUTTONS_HIGH = BUTTONS_NEAR * 2;

/** The share of a wide screen the buttons may span, the share of the room on a tall one, and the largest unit (px). */
const SIZES: Readonly<Record<TouchSize, { readonly wide: number; readonly tall: number; readonly most: number }>> = {
    small: { wide: .3, tall: .82, most: 27 }, medium: { wide: .335, tall: .91, most: 32 }, large: { wide: .37, tall: 1, most: 38 },
};
/** Smallest unit: the smaller buttons are then 44px across, or 40px on the smallest phones. */
const LEAST_UNIT = 25.1, LEAST_UNIT_TINY = 22.8;

export interface ControlMetrics { /** Radius of a main button. */ readonly unit: number; /** Space beside the controls. */ readonly side: number; /** Space under them. */ readonly bottom: number }

/**
 * How big the controls are in a usable area of `width` x `height` CSS pixels. `below` is the free height under
 * the picture on a tall screen, where pad and buttons share one row under it, and 0 on a wide one.
 */
export function controlMetrics(width: number, height: number, size: TouchSize, below = 0): ControlMetrics {
    const { wide, tall, most } = SIZES[size], side = Math.max(8, Math.round(width * .012));
    const least = Math.min(width, height) < 350 ? LEAST_UNIT_TINY : LEAST_UNIT;
    if (below > 0) {
        const room = Math.min((width - 2 * side) / (BUTTONS_WIDE + 2 * PAD_RADIUS + .4), (below - 20) / BUTTONS_HIGH);
        const unit = Math.min(room, most, Math.max(least, room * tall));
        return { unit, side, bottom: Math.min(130, Math.max(10, (below - unit * BUTTONS_HIGH) * .35)) };
    }
    const bottom = Math.min(64, Math.max(8, 8 + (height - 320) * .09));
    // The top quarter of the picture holds the health bars.
    const room = (height * .75 - bottom) / BUTTONS_HIGH;
    return { unit: Math.min(room, most, Math.max(least, (width * wide - side) / BUTTONS_WIDE)), side, bottom };
}

/** Narrower than this (width / height), the picture goes to the top of the fight area and the controls below it. */
const TALL_BELOW = 1.15;
/** The picture's shape, the free gap in its HUD between the round clock and the rival's health bar, and the pause button's least size. */
const PICTURE_HIGH = 720, PAUSE_RIGHT = 763, PAUSE_LEFT = 664, PAUSE_SIZE = 44;
/** A standing fighter, in picture pixels: how far it reaches to each side of its feet, and how tall it is. */
const BODY_HALF = 55, BODY_TALL = 150;

interface Box { readonly left: number; readonly top: number; readonly width: number; readonly height: number }
/** Where a letterboxed picture (object-fit: contain) is drawn inside its canvas element. */
export function pictureBox(canvas: Box, objectPosition = '50% 50%'): Box {
    const scale = Math.min(canvas.width / WIDTH, canvas.height / PICTURE_HIGH), width = WIDTH * scale, height = PICTURE_HIGH * scale;
    const [x, y] = objectPosition.split(' ').map(part => part.endsWith('%') ? parseFloat(part) / 100 : .5);
    return { left: canvas.left + (canvas.width - width) * (x ?? .5), top: canvas.top + (canvas.height - height) * (y ?? .5), width, height };
}

// ---- The controls ----

export interface TouchControlsOptions {
    /** The pause button was pressed. */
    onPause(): void;
    /** A finger landed on the pad or a button, or a thumb that was there before them began to steer: the player fights by touch. */
    onTouch?(): void;
    settings?: Partial<TouchSettings>;
}
export interface TouchControlsView {
    readonly visible: boolean;
    /** A transformed story-boss form is being played: the buttons carry its actions. */
    readonly boss: boolean;
    /** Three relay charges are full. */
    readonly specialReady: boolean;
    /** False online, where nobody can pause. */
    readonly canPause: boolean;
    /** Show the pause button alone: no pad, no buttons, no input. For controls that are switched off, the versus card and story scenes. */
    readonly pauseOnly?: boolean;
    /** Where the player's own fighter stands in the 1280 x 720 picture (its feet): the pad turns clearer while it is in front of it. */
    readonly own?: { readonly x: number; readonly y: number };
}
export interface TouchControls {
    /** The action bits for one simulation step (see TouchInput.take); 0 while the pad and buttons are not there. */
    take(): number;
    /** Let go of everything. A thumb still on the pad steers again on its next move; a held button must be pressed again. */
    release(): void;
    /** Call once per rendered frame. */
    update(view: TouchControlsView): void;
    setSettings(settings: Partial<TouchSettings>): void;
    /** Whether a finger is on a control now. */
    readonly touched: boolean;
    readonly element: HTMLElement;
    destroy(): void;
}

const DIRECTIONS = ['up', 'down', 'left', 'right'] as const;
/** A control stays lit this many frames, so a tap that began and ended between two of them is still seen. */
const LIT_FRAMES = 4;

export function createTouchControls(host: HTMLElement, options: TouchControlsOptions): TouchControls {
    const touch = new TouchInput();
    let settings = cleanTouchSettings(options.settings);
    let view: Required<Omit<TouchControlsView, 'own'>> = { visible: false, boss: false, specialReady: false, canPause: true, pauseOnly: false };
    /** The pad and the buttons are there, not just the pause button. */
    const playing = () => view.visible && !view.pauseOnly;
    /** The controls have to be measured again before the next frame. */
    let stale = true;
    let measured: readonly number[] = [];
    /** Everything held since the last frame was drawn. */
    let seen = 0;
    let knobX = 0, knobY = 0;
    /** The pad's place in picture pixels, and whether it lies over the player's own fighter. */
    let padInPicture = { left: 0, top: 0, right: 0, bottom: 0 }, over = false;

    const part = (className: string, parent: HTMLElement, tag = 'div'): HTMLElement => {
        const element = document.createElement(tag);
        element.className = className;
        parent.append(element);
        return element;
    };
    const name = (label: HTMLElement, text: string): void => { label.textContent = text; label.classList.toggle('is-long', text.length > 7); };
    const root = document.createElement('div');
    root.className = 'touch-controls'; root.hidden = true;
    root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Touch fight controls');
    const area = part('tc-area', root), pad = part('tc-pad', area), padFace = part('tc-pad-face', pad), buttons = part('tc-buttons', area);
    // A screen reader cannot play through these: they are pictures for fingers. The pause button is a real one.
    pad.setAttribute('aria-hidden', 'true'); buttons.setAttribute('aria-hidden', 'true');
    const lights = new Map<number, { readonly element: HTMLElement; frames: number }>();
    for (const direction of DIRECTIONS) {
        const arrow = part('tc-arrow', padFace);
        arrow.dataset.direction = direction;
        lights.set(A[direction], { element: arrow, frames: 0 });
    }
    const knob = part('tc-knob', padFace);
    const spots = (Object.keys(BUTTON_SPOTS) as TouchAction[]).map(action => {
        const element = part('tc-button', buttons), face = part('tc-face', element), label = part('tc-label', face, 'span'), { x, y, r } = BUTTON_SPOTS[action];
        element.dataset.action = action; name(label, touchPrompt(action));
        for (const [name, value] of [['--x', x], ['--y', y], ['--r', r]] as const) element.style.setProperty(name, String(value));
        lights.set(A[action], { element, frames: 0 });
        return { action, element, label };
    });
    const pause = part('tc-pause', root, 'button') as HTMLButtonElement;
    pause.type = 'button'; pause.setAttribute('aria-label', 'Pause');
    part('tc-pause-face', pause, 'span').setAttribute('aria-hidden', 'true');
    // The hit areas reach outside what is drawn, as far as TouchInput takes a finger (percent of the drawn width).
    root.style.setProperty('--tc-pad-spread', `${-(PAD_REACH - 1) * 50}%`); root.style.setProperty('--tc-button-spread', `${-(BUTTON_REACH - 1) * 50}%`);
    host.append(root);

    /** Size the controls for the space there is, then read back where the browser really put them. */
    function layOut(): void {
        const outer = host.getBoundingClientRect(), canvas = host.querySelector('canvas');
        if (!(outer.width > 0 && outer.height > 0)) return;
        stale = false;
        // The notch insets count from the edge of the screen; the host may already start inside them.
        const px = (value: number) => `${Math.round(value * 100) / 100}px`;
        for (const [edge, gap] of [['top', outer.top], ['left', outer.left], ['right', window.innerWidth - outer.right], ['bottom', window.innerHeight - outer.bottom]] as const)
            root.style.setProperty(`--tc-gap-${edge}`, px(Math.max(0, gap)));
        const tall = outer.width / outer.height < TALL_BELOW;
        host.classList.toggle('touch-controls-tall', tall);
        const safe = area.getBoundingClientRect();
        const frame = canvas?.getBoundingClientRect() ?? outer, picture = pictureBox(frame, canvas ? getComputedStyle(canvas).objectPosition : undefined);
        const pictureEnd = picture.top + picture.height;
        // For a spoken line under the picture: it is placed inside the canvas's own frame.
        host.style.setProperty('--tc-picture-end', px(pictureEnd - frame.top));
        const { unit, side, bottom } = controlMetrics(safe.width, safe.height, settings.size, tall ? Math.max(1, safe.bottom - pictureEnd) : 0);
        root.style.setProperty('--tc-unit', px(unit)); root.style.setProperty('--tc-side', px(side)); root.style.setProperty('--tc-bottom', px(bottom));
        root.style.setProperty('--tc-flip', settings.mirrored ? '-1' : '1');
        root.classList.toggle('is-mirrored', settings.mirrored);

        // Pause fits between the round clock and the rival's health bar, or under a picture too small for that.
        const scale = picture.width / WIDTH, inHud = scale * (PAUSE_RIGHT - PAUSE_LEFT) >= PAUSE_SIZE - 1;
        const pauseSize = inHud ? Math.min(56, Math.max(PAUSE_SIZE, scale * 74)) : PAUSE_SIZE;
        const pauseRight = inHud ? picture.left + scale * PAUSE_RIGHT : safe.right - side;
        const pauseTop = inHud ? Math.max(safe.top, picture.top) + 2 : Math.min(pictureEnd + 6, safe.bottom - pauseSize);
        pause.style.width = pause.style.height = px(pauseSize);
        pause.style.left = px(pauseRight - pauseSize - outer.left); pause.style.top = px(pauseTop - outer.top);
        if (!playing()) return;

        const circle = (element: HTMLElement): Circle => {
            const { left, top, width, height } = element.getBoundingClientRect();
            return { x: left + width / 2, y: top + height / 2, r: width / 2 };
        };
        const at = pad.getBoundingClientRect();
        padInPicture = { left: (at.left - picture.left) / scale, top: (at.top - picture.top) / scale, right: (at.right - picture.left) / scale, bottom: (at.bottom - picture.top) / scale };
        const layout: TouchLayout = { pad: circle(pad), buttons: spots.filter(s => !s.element.hidden).map(s => ({ action: s.action, ...circle(s.element) })) };
        const numbers = [layout.pad, ...layout.buttons].flatMap(c => [c.x, c.y, c.r]);
        // A text line that wrapped somewhere else must not make the player let go of a button.
        if (numbers.length === measured.length && numbers.every((n, i) => Math.abs(n - measured[i]) < .5)) return;
        measured = numbers;
        touch.setLayout(layout);
    }

    function paint(): void {
        const now = touch.held() | seen;
        seen = 0;
        for (const [bit, light] of lights) {
            if (now & bit) { if (!light.frames) light.element.classList.add('is-down'); light.frames = LIT_FRAMES; }
            else if (light.frames && !--light.frames) light.element.classList.remove('is-down');
        }
        const { x, y } = touch.knob;
        if (x !== knobX || y !== knobY) { knobX = x; knobY = y; knob.style.transform = `translate(${Math.round(x * 75)}%, ${Math.round(y * 75)}%)`; }
    }

    const release = () => touch.releaseAll();
    /** The fingers TouchInput knows, and those of them that landed before the controls were there. */
    const fingers = new Set<number>(), early = new Set<number>();
    let pauseFinger: number | null = null, pausedAt = -Infinity;
    const forget = (id: number) => { fingers.delete(id); early.delete(id); };
    const lose = (id: number) => { touch.cancel(id); forget(id); if (id === pauseFinger) pauseFinger = null; };
    /** The window went away or turned: no lift may ever arrive for the fingers on it, so they are forgotten altogether. */
    const drop = () => { release(); for (const id of [...fingers]) lose(id); pauseFinger = null; stale = true; };
    const onHidden = () => { if (document.hidden) drop(); };

    const onPauseButton = (target: EventTarget | null) => pause.contains(target as Node | null);
    const plays = (event: PointerEvent) => event.pointerType !== 'mouse' || settings.mode === 'on';
    root.addEventListener('pointerdown', event => {
        if (!view.visible) return;
        // Pause works on release, like any button. A mouse or a screen reader presses it with a click instead.
        if (onPauseButton(event.target)) { if (event.pointerType !== 'mouse') pauseFinger = event.pointerId; return; }
        if (view.pauseOnly || !plays(event) || (event.pointerType === 'mouse' && event.button !== 0)) return;
        event.preventDefault();
        if (!touch.down(event.pointerId, event.clientX, event.clientY)) return;
        fingers.add(event.pointerId);
        seen |= touch.held();
        try { root.setPointerCapture(event.pointerId); } catch { /* The finger already lifted; its pointerup follows. */ }
        // A mouse can press the controls too when they are always on, but it is no sign of a touch screen.
        if (event.pointerType === 'touch') options.onTouch?.();
    });
    // Moves and lifts are heard on the window. A finger belongs to whatever it touched first, so one laid down on the
    // versus card is never heard here on the overlay, and a lift has to count even while the controls are hidden.
    const onMove = (event: PointerEvent) => {
        if (!playing()) return;
        const { pointerId: id, clientX: x, clientY: y } = event;
        if (fingers.has(id)) touch.move(id, x, y);
        else {
            if (event.pointerType !== 'touch' || id === pauseFinger || !touch.adopt(id, x, y)) return;
            fingers.add(id); early.add(id);
            options.onTouch?.();
        }
        seen |= touch.held() & ~(A.up | A.down | A.left | A.right);
    };
    /** What an early thumb landed on may scroll; the browser would then take the finger away as soon as it steers. */
    const onTouchMove = (event: TouchEvent) => { if (early.size && playing() && event.cancelable) event.preventDefault(); };
    const onUp = (event: PointerEvent) => {
        touch.up(event.pointerId); forget(event.pointerId);
        if (event.pointerId !== pauseFinger) return;
        pauseFinger = null;
        const { left, top, right, bottom } = pause.getBoundingClientRect();
        if (view.visible && view.canPause && event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom) { pausedAt = event.timeStamp; options.onPause(); }
    };
    const onCancel = (event: PointerEvent) => lose(event.pointerId);
    root.addEventListener('lostpointercapture', event => { if (event.target === root) lose(event.pointerId); });
    // Stops the double-tap zoom, the magnifier and the mouse events a browser makes up after a touch. On the
    // pause button that is done on release: a made-up click there would land on the menu it has just opened.
    const active = { passive: false };
    root.addEventListener('touchstart', event => { if (!onPauseButton(event.target) && event.cancelable) event.preventDefault(); }, active);
    root.addEventListener('touchend', event => {
        if (event.cancelable) event.preventDefault();
        // The browser says no finger is left, so none may still hold anything.
        if (!event.touches.length) for (const id of [...fingers]) lose(id);
    }, active);
    root.addEventListener('contextmenu', event => event.preventDefault());
    root.addEventListener('dragstart', event => event.preventDefault());
    // A pen may still send its own click after the lift; that is the same press.
    pause.addEventListener('click', event => { if (view.visible && view.canPause && !(event.timeStamp - pausedAt < 700)) options.onPause(); });

    let armed = false, observer: ResizeObserver | null = null;
    /** Listen outside the overlay only once the controls have been shown. */
    function arm(): void {
        if (armed) return;
        armed = true;
        window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true); window.addEventListener('pointercancel', onCancel, true);
        window.addEventListener('blur', drop); window.addEventListener('pagehide', drop);
        window.addEventListener('orientationchange', drop); window.addEventListener('resize', remeasure);
        document.addEventListener('visibilitychange', onHidden);
        if (typeof ResizeObserver !== 'function') return;
        observer = new ResizeObserver(remeasure);
        observer.observe(host);
        const canvas = host.querySelector('canvas');
        if (canvas) observer.observe(canvas);
    }
    /** Measured on the next frame. If a control really moved, nothing stays held (see TouchInput.setLayout). */
    function remeasure(): void { stale = true; }

    function style(): void {
        root.style.setProperty('--tc-opacity', String(settings.opacity));
        root.classList.toggle('takes-mouse', settings.mode === 'on');
        stale = true;
    }
    style();

    return {
        take: () => playing() ? touch.take() : 0,
        release,
        update(next) {
            const { visible, boss, specialReady, canPause, pauseOnly = false } = next, before = view, played = playing();
            // main.ts may pass the same object each frame, so keep a copy, and only when something changed.
            if (visible !== before.visible || boss !== before.boss || specialReady !== before.specialReady || canPause !== before.canPause || pauseOnly !== before.pauseOnly) view = { visible, boss, specialReady, canPause, pauseOnly };
            if (visible !== before.visible) {
                root.hidden = !visible;
                host.classList.toggle('touch-controls-on', visible);
                // Only while they show, so that nothing else on the page scrolls less smoothly for it.
                if (visible) { arm(); stale = true; window.addEventListener('touchmove', onTouchMove, active); }
                else { pauseFinger = null; window.removeEventListener('touchmove', onTouchMove); }
            }
            if (view !== before) {
                host.classList.toggle('touch-pause-only', visible && pauseOnly);
                pad.hidden = buttons.hidden = pauseOnly;
            }
            if (playing()) stale ||= !played;
            else if (played) { release(); seen = 0; for (const light of lights.values()) { light.frames = 0; light.element.classList.remove('is-down'); } }
            if (boss !== before.boss) {
                for (const { action, element, label } of spots) {
                    element.hidden = boss && BOSS_LABELS[action] === null;
                    if (!element.hidden) name(label, touchPrompt(action, boss));
                }
                root.classList.toggle('is-boss', boss);
                stale = true;
            }
            if (specialReady !== before.specialReady) root.classList.toggle('special-ready', specialReady);
            if (canPause !== before.canPause) pause.hidden = !canPause;
            if (!visible) return;
            if (stale) layOut();
            const { left, top, right, bottom } = padInPicture, own = playing() ? next.own : undefined;
            const covers = !!own && own.x + BODY_HALF > left && own.x - BODY_HALF < right && own.y > top && own.y - BODY_TALL < bottom;
            if (covers !== over) { over = covers; pad.classList.toggle('is-over', over); }
            paint();
        },
        setSettings(next) { settings = cleanTouchSettings(next, settings); style(); },
        get touched() { return playing() && touch.touched; },
        element: root,
        destroy() {
            release();
            observer?.disconnect();
            window.removeEventListener('pointermove', onMove, true); window.removeEventListener('touchmove', onTouchMove);
            window.removeEventListener('pointerup', onUp, true); window.removeEventListener('pointercancel', onCancel, true);
            window.removeEventListener('blur', drop); window.removeEventListener('pagehide', drop);
            window.removeEventListener('orientationchange', drop); window.removeEventListener('resize', remeasure);
            document.removeEventListener('visibilitychange', onHidden);
            host.classList.remove('touch-controls-on', 'touch-controls-tall', 'touch-pause-only');
            root.remove();
        },
    };
}
