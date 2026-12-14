/**
 * Pooled per-voice node chains for the audio engine (src/audio.ts).
 *
 * A one-shot needs a gain (its level and the steal fade) and, when panned, a stereo panner, then its bus.
 * Buffer sources cannot be restarted, but the gain and panner can, so a chain returns here once its source has
 * finished and the next voice on the same bus reuses it. Chains are reclaimed by time (`until`, in context
 * seconds), never by `onended` alone, so a lost event cannot leak one and a fake clock in tests drives it.
 *
 * Panned and unpanned chains are pooled apart: a StereoPannerNode at pan 0 still takes a mono source down
 * 3 dB (equal-power centre), and the unpanned sounds must keep the level they have always had.
 */

/** A chain is reused only this long after its source should have finished. */
export const CHAIN_REAP_SLACK = .05;
/** Free chains kept per output and pan kind. A bus never needs more than its voice limit plus fading tails. */
export const CHAIN_POOL_KEEP = 32;

export interface VoiceChain {
    /** The source connects here. The level and the steal fade automate its gain. */
    readonly input: GainNode;
    readonly panner: StereoPannerNode | null;
    /** The source that is playing through this chain, disconnected when the chain is reclaimed. */
    source: AudioNode | null;
    /** Context time after which the source is silent. Infinity until bound. */
    until: number;
    readonly key: number;
}

export class ChainPool {
    private readonly free: VoiceChain[][];
    private readonly busy: VoiceChain[] = [];
    /** Gains and panners created so far (QA and the pooling test). */
    created = 0;

    constructor(private readonly ctx: BaseAudioContext, private readonly outputs: readonly AudioNode[], private readonly keep = CHAIN_POOL_KEEP) {
        this.free = [];
        for (let i = 0; i < outputs.length * 2; i++) this.free.push([]);
    }

    /** A chain into `outputs[output]`, panned only when `panned` and the browser has StereoPannerNode. */
    acquire(output: number, panned: boolean, now: number): VoiceChain {
        this.reap(now);
        const canPan = panned && typeof this.ctx.createStereoPanner === 'function';
        const key = output * 2 + (canPan ? 1 : 0);
        let chain = this.free[key].pop();
        if (!chain) {
            const input = this.ctx.createGain();
            let panner: StereoPannerNode | null = null;
            this.created++;
            if (canPan) {
                panner = this.ctx.createStereoPanner();
                this.created++;
                input.connect(panner).connect(this.outputs[output]);
            } else input.connect(this.outputs[output]);
            chain = { input, panner, source: null, until: Infinity, key };
        }
        chain.until = Infinity;
        this.busy.push(chain);
        return chain;
    }

    /** Return every chain whose source has finished. Called on each acquire; cheap when nothing is due. */
    reap(now: number): void {
        const due = now - CHAIN_REAP_SLACK;
        for (let i = this.busy.length - 1; i >= 0; i--) {
            const chain = this.busy[i];
            if (!(chain.until < due)) continue;
            this.busy[i] = this.busy[this.busy.length - 1];
            this.busy.pop();
            this.recycle(chain);
        }
    }

    /** Chains currently playing (or fading). */
    get active(): number { return this.busy.length; }

    private recycle(chain: VoiceChain): void {
        try { chain.source?.disconnect(); } catch { /* already gone */ }
        chain.source = null;
        chain.until = Infinity;
        const param = chain.input.gain;
        param.cancelScheduledValues(0);
        param.value = 1;
        if (chain.panner) { chain.panner.pan.cancelScheduledValues(0); chain.panner.pan.value = 0; }
        const list = this.free[chain.key];
        if (list.length < this.keep) { list.push(chain); return; }
        try { chain.input.disconnect(); chain.panner?.disconnect(); } catch { /* already gone */ }
    }
}
