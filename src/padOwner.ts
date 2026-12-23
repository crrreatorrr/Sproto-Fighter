/**
 * Whose the controllers are in local versus: the first one drives player 1 and a second one player 2, or the other way
 * round when `swapped`. A touch screen needs this, because player 1 may be playing with a finger there. No clock and no
 * press on a controller ever moves one to the other fighter; only a new match setup, a finger that starts to play on a
 * computer, the player's own choice, or the touch controls being switched off.
 */
export class PadOwner {
    swapped = false;
    private first = false;
    private second = false;
    /** Two controllers have been in this match: whoever holds one keeps their fighter. */
    private paired = false;
    /** Chosen with the button, as it is for the first controller. It outlives the match while this many are connected. */
    private choice: { readonly swapped: boolean; readonly count: number } | null = null;

    private get count(): number { return +this.first + +this.second; }
    /** The first of two was lost in this match. In the next menu the one that is left becomes the first. */
    private get secondAlone(): boolean { return this.second && !this.first; }

    /** Which controllers are connected, once per frame. */
    see(first: boolean, second: boolean): void {
        this.first = first; this.second = second;
        if (first && second) this.paired = true;
    }
    /** A new match setup. `byTouch`: player 1 plays by finger here unless told otherwise (a phone or tablet). */
    begin(byTouch: boolean): void {
        if (this.choice && this.choice.count !== this.count) this.choice = null;
        this.paired = this.count > 1;
        this.swapped = this.choice ? this.choice.swapped : byTouch && !this.paired;
    }
    /** A finger is on a fight control, so a lone controller beside it is player 2's. */
    finger(): void {
        if (!this.choice && !this.paired) this.swapped = true;
    }
    /** Without touch controls player 1 needs the lone controller back. A pair keeps its fighters, also with one of them away. */
    touchOff(): void {
        if (!this.choice && !this.paired) this.swapped = false;
    }
    /** The button on the versus card and in the pause menu. */
    swap(): void {
        this.swapped = !this.swapped;
        this.choice = { swapped: this.swapped !== this.secondAlone, count: this.count };
    }
}
