// A small fake of Web Audio: enough of the graph, automation and decoding to drive createAudio.
// Shared by tests/sound-catalog.test.ts and tests/audio-engine.test.ts. Not a test file itself.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export type Event = [kind: 'set' | 'ramp' | 'target', value: number, time: number, constant?: number];
export class FakeParam {
    events: Event[] = [];
    base: number;
    constructor(private ctx: FakeContext, value: number) { this.base = value; }
    get value() { return this.at(this.ctx.currentTime); }
    set value(v: number) { this.base = v; this.events = []; }
    /** The automated value at `t`. */
    at(t: number) {
        let value = this.base, prevT = -Infinity, prevV = this.base;
        for (const [kind, v, time, constant] of this.events) {
            if (kind === 'set') { if (time <= t) { value = v; prevT = time; prevV = v; } else break; }
            else if (kind === 'ramp') {
                if (time <= t) { value = v; prevT = time; prevV = v; }
                else { value = prevT === -Infinity ? v : prevV + (v - prevV) * (t - prevT) / (time - prevT); break; }
            } else if (time <= t) { value = v + (prevV - v) * Math.exp(-(t - time) / (constant || 1e-3)); prevV = value; prevT = t; }
        }
        return value;
    }
    setValueAtTime(v: number, t: number) { this.events.push(['set', v, t]); return this; }
    linearRampToValueAtTime(v: number, t: number) { this.events.push(['ramp', v, t]); return this; }
    exponentialRampToValueAtTime(v: number, t: number) { this.events.push(['ramp', v, t]); return this; }
    setTargetAtTime(v: number, t: number, c: number) { this.events.push(['target', v, t, c]); return this; }
    cancelScheduledValues(t: number) { this.events = this.events.filter(event => event[2] < t); return this; }
}
export class FakeNode {
    outputs: FakeNode[] = [];
    constructor(public ctx: FakeContext, public kind: string) { ctx.nodes.push(this); }
    connect<T extends FakeNode>(node: T): T { this.outputs.push(node); return node; }
    disconnect() { this.outputs = []; }
}
export class FakeBuffer {
    sampleRate = 48000;
    private data = new Map<number, Float32Array>();
    constructor(public tag: string, public length: number, public numberOfChannels: number) {}
    get duration() { return this.length / this.sampleRate; }
    getChannelData(channel: number) {
        let data = this.data.get(channel);
        if (!data) { data = new Float32Array(this.length); this.data.set(channel, data); }
        return data;
    }
}
export class FakeSource extends FakeNode {
    buffer: FakeBuffer | null = null; loop = false; loopStart = 0; loopEnd = 0;
    playbackRate: FakeParam; started: [number, number] | null = null; stopped: number | null = null;
    onended: (() => void) | null = null;
    constructor(ctx: FakeContext) { super(ctx, 'source'); this.playbackRate = new FakeParam(ctx, 1); ctx.sources.push(this); }
    start(when = 0, offset = 0) { this.started = [when, offset]; }
    stop(when = 0) { this.stopped = when; queueMicrotask(() => this.onended?.()); }
}
export class FakeGain extends FakeNode { gain: FakeParam; constructor(ctx: FakeContext) { super(ctx, 'gain'); this.gain = new FakeParam(ctx, 1); } }
export type FakePanner = FakeNode & { pan: FakeParam };
export type FakeCompressor = FakeNode & Record<'threshold' | 'knee' | 'ratio' | 'attack' | 'release', FakeParam>;
/** Length in seconds and channels of every file the fake decoder knows; beds are kept short. */
export const fakeLength = (tag: string): [number, number] => {
    if (tag.startsWith('audio/music/') && tag.includes('_loop_')) return [2, 2];
    if (tag === 'audio/music/menu_theme_loop.mp3') return [57.6, 2];
    if (tag.startsWith('audio/ambience/')) return [28.5, 2];
    if (tag.includes('/layers/')) return [tag.includes('trenches') ? 15 : 15.36, 2];
    if (tag.includes('/story/')) return [53.76, 2];
    if (tag.includes('/stingers/')) return [3, 2];
    return [.5, 1];
};
export class FakeContext {
    static last: FakeContext | null = null;
    /** Make the next constructions throw (a browser that refuses the context). */
    static failNext = 0;
    state: 'suspended' | 'running' | 'closed' | 'interrupted' = 'suspended';
    currentTime = 0; sampleRate = 48000;
    nodes: FakeNode[] = [];
    sources: FakeSource[] = []; gains: FakeGain[] = []; panners: FakePanner[] = []; oscillators = 0;
    resumeCalls = 0; suspendCalls = 0;
    /** Every file decoded, in order. */
    decoded: string[] = [];
    /** Paths whose decode fails. */
    static undecodable = new Set<string>();
    private listeners: (() => void)[] = [];
    destination: FakeNode;
    constructor() {
        if (FakeContext.failNext > 0) { FakeContext.failNext--; throw new Error('no audio device'); }
        this.destination = new FakeNode(this, 'destination');
        FakeContext.last = this;
    }
    resume() { this.resumeCalls++; this.state = 'running'; return Promise.resolve(); }
    suspend() { this.suspendCalls++; this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    addEventListener(type: string, fn: () => void) { if (type === 'statechange') this.listeners.push(fn); }
    /** The browser changes the state (an iOS interruption, its end). */
    setState(state: FakeContext['state']) { this.state = state; for (const fn of this.listeners) fn(); }
    createGain() { const node = new FakeGain(this); this.gains.push(node); return node; }
    createBufferSource() { return new FakeSource(this); }
    createStereoPanner() { const node = new FakeNode(this, 'panner') as FakePanner; node.pan = new FakeParam(this, 0); this.panners.push(node); return node; }
    createDynamicsCompressor() {
        const node = new FakeNode(this, 'compressor') as FakeCompressor;
        for (const key of ['threshold', 'knee', 'ratio', 'attack', 'release'] as const) node[key] = new FakeParam(this, 0);
        return node;
    }
    createBiquadFilter() { const node = new FakeNode(this, 'filter') as FakeNode & { type: string; Q: FakeParam; frequency: FakeParam }; node.type = 'lowpass'; node.Q = new FakeParam(this, 1); node.frequency = new FakeParam(this, 350); return node; }
    createOscillator() { this.oscillators++; const node = new FakeNode(this, 'osc') as FakeNode & Record<string, unknown>; node.frequency = new FakeParam(this, 440); node.start = () => {}; node.stop = () => {}; return node; }
    createMediaElementSource(element: FakeMediaElement) { const node = new FakeNode(this, 'media') as FakeNode & { element: FakeMediaElement }; node.element = element; return node; }
    createBuffer(channels: number, length: number) { return new FakeBuffer('noise', length, channels); }
    decodeAudioData(bytes: ArrayBuffer) {
        const tag = new TextDecoder().decode(bytes);
        this.decoded.push(tag);
        if (FakeContext.undecodable.has(tag)) return Promise.reject(new Error('bad data'));
        const [seconds, channels] = fakeLength(tag);
        return Promise.resolve(new FakeBuffer(tag, Math.round(seconds * 48000), channels));
    }
}
/** An HTMLAudioElement stand-in for streamed beds. */
export class FakeMediaElement {
    static all: FakeMediaElement[] = [];
    /** iOS: an element that no gesture has loaded or played refuses to play. */
    static strict = false;
    static gesture = false;
    src = ''; preload = ''; loop = false; currentTime = 0; paused = true; readyState = 4; plays = 0; allowed = false;
    private listeners = new Map<string, (() => void)[]>();
    constructor() { FakeMediaElement.all.push(this); }
    play() {
        this.allowed ||= FakeMediaElement.gesture;
        this.plays++;
        if (FakeMediaElement.strict && !this.allowed) return Promise.reject(Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }));
        this.paused = false;
        return Promise.resolve();
    }
    pause() { this.paused = true; }
    load() { this.allowed ||= FakeMediaElement.gesture; }
    removeAttribute(name: string) { if (name === 'src') this.src = ''; }
    addEventListener(type: string, fn: () => void) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]); }
    fire(type: string) { for (const fn of this.listeners.get(type) ?? []) fn(); }
}

export const publicPath = (file: string) => join('public', file);
export const fetched: string[] = [];
export let served: (path: string) => boolean = path => existsSync(publicPath(path));
export function serve(next: (path: string) => boolean): void { served = next; }
export function installFakes(): void {
    fetched.length = 0;
    FakeMediaElement.all.length = 0;
    FakeMediaElement.strict = FakeMediaElement.gesture = false;
    (globalThis as Record<string, unknown>).window = { AudioContext: FakeContext };
    (globalThis as Record<string, unknown>).fetch = async (url: string) => {
        const path = url.replace(/^\/+/, '');
        fetched.push(path);
        if (!served(path)) return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) };
        return { ok: true, arrayBuffer: async () => new TextEncoder().encode(path).buffer };
    };
}
const realFetch = globalThis.fetch;
export function removeFakes(): void {
    delete (globalThis as Record<string, unknown>).window;
    (globalThis as Record<string, unknown>).fetch = realFetch;
    served = path => existsSync(publicPath(path));
    delete (globalThis as Record<string, unknown>).Audio;
    FakeContext.failNext = 0;
    FakeContext.undecodable.clear();
}
export const flush = async () => { for (let i = 0; i < 30; i++) await new Promise(resolve => setTimeout(resolve, 0)); };
