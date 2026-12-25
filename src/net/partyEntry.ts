// The way into a party's room, as the SDK's runPartyArrival has to hear of it: it ends well once the page is in the room
// and no fight runs there, and otherwise with a code. What happens later is the room's own matter.
import { HubSdkError } from '@metaverse/hub-sdk';

/** A fight that runs already says so right after a page has come in, and twice a second from then on (OP.ACK). */
export const RUNNING_MS = 700;

export class PartyEntry {
  readonly done: Promise<void>;
  /** Not decided yet. */
  open = true;
  private came = false;
  private end!: { well(): void; badly(error: Error): void };

  constructor() { this.done = new Promise((well, badly) => { this.end = { well, badly }; }); }

  /** The page is in the room. */
  inside(): void {
    if (this.came) return;
    this.came = true;
    setTimeout(() => this.arrive(), RUNNING_MS);
  }
  arrive(): void {
    if (!this.open) return;
    this.open = false;
    this.end.well();
  }
  refuse(code: string): void {
    if (!this.open) return;
    this.open = false;
    this.end.badly(new HubSdkError(code, code));
  }
  /** The room is over. True when the page has not really been in it: then whoever wanted to come in hears why. */
  over(reason: string): boolean {
    if (!this.open) return false;
    if (this.came && reason !== 'match_over') { this.arrive(); return false; }
    this.refuse(reason);
    return true;
  }
}
