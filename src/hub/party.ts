// Friends and parties (metaverse-hub docs/contracts/social-travel.md): the sign of life that friends see, the way into
// one duel for two who came together, and the card when the party goes on to another game. The hub decides all of it.
// Without a hub, for a guest, and on a hub that has no parties, nothing here shows anything.
import { HubSdkError, type HubSdk } from '@metaverse/hub-sdk';
import { runPartyArrival, socialFromSdk, type HubSocial, type PartyArrival, type PartyArrivalResult } from '@metaverse/hub-sdk/social';
import type { PartyDialog, PartyRoom } from '../friendDialog';
import type { RoomPick } from '../net/duelRoom';
import { partyGoes, partyText } from '../net/partyTexts';
import { savedParty, saveParty, type NoteStore, type PartyNote } from '../net/roomStore';
import { SIM_VERSION } from '../net/simVersion';
import { HOLD_MS } from '../pressGuard';
import type { HubLink } from './link';
import { createPartyCard, type CardPlace } from './partyCard';

/**
 * What the player is doing. `title`: the fighter select with nothing over it. `menu`: a window over it, but no fight.
 * `fight`: a round of any kind that is not over, or a search for an opponent. `loading`: a fight is about to begin, or a
 * window is open that nothing may cover. `online`: a fight against somebody that leaving would lose.
 */
export type Doing = 'title' | 'menu' | 'fight' | 'loading' | 'online';

export interface PartyHooks {
  dialog: PartyDialog;
  doing(): Doing;
  /** Stops a running round, as for any question over it. */
  pause(): void;
  /** Back to the fighter select, with nothing over it. False: the player keeps what they are doing. */
  clear(): boolean;
  /** Where the card can stand now, or null for nowhere. */
  cardPlace(): CardPlace | null;
  /** The game's one way to the hub, which saves first. */
  goToHub(): void;
  /** The hub's number of this visit: a reload keeps it. */
  visitId(): string;
  pick(): RoomPick;
  /** What the player had chosen before a reload. */
  choose(pick: RoomPick): void;
  /** Nothing on the page is pressed for a moment, or until what it returns is called. */
  hold(): () => void;
  /** The player did not come for a duel with the party: the game goes on as ever. */
  noTrip(): void;
  /** This tab's own storage. Only tests pass one. */
  store?: NoteStore;
}

/** After these the hub keeps the player's place, so a reload tries again. */
const PLACE_STAYS = ['room_failed', 'version_mismatch', 'game_unavailable'];

export function createParty(hooks: PartyHooks) {
  const { dialog } = hooks;
  let social: HubSocial | null = null, me = '';
  /** The way in is not decided yet: no other question of the hub comes over it. */
  let arriving = false;
  /** The trip that brought the player here, once the hub has named it, and whether the hub has said that there is one. */
  let trip: PartyArrival | null = null, known = false;
  /** The player goes on alone. Whatever the hub answers from now on, this page does not go into the room. */
  let alone = false;
  /** What this tab knew of the trip when the page loaded, and what it knows now. */
  let before: PartyNote | null = null, note: PartyNote | null = null;
  let fighting = false;
  /** Trips to other games that the player has answered. */
  const answered = new Set<string>();
  /** Runs once no fight is in the way. */
  let free: (() => void)[] = [];

  let told = false, release = () => {};
  /** The title is the player's. At once where the hub lists no parties: only a hub that has them is waited for. */
  const noTrip = () => { if (!told) { told = true; release(); hooks.noTrip(); } };
  const friend = () => trip?.seats.find(seat => seat.userId !== me)?.name ?? '';
  const keep = (more: Partial<PartyNote>) => { if (note) saveParty(note = { ...note, ...more }, hooks.store); };
  const stay = (travelId: string) => { void social?.party.stay(travelId).catch(() => undefined); };
  const whenFree = () => new Promise<void>(done => { if (hooks.doing() !== 'loading') done(); else free.push(done); });

  function goAlone() {
    alone = true;
    keep({ done: true });
    if (trip) stay(trip.travelId);
    dialog.drop();
    dialog.close();
    // As far as anybody knows, this player came alone.
    if (!known) noTrip();
  }
  /** The waiting line. Before the hub has spoken of a trip it says nothing about one. */
  function wait() {
    if (alone) return;
    if (!known) dialog.wait('One moment', 'Asking the hub how you came here…', goAlone);
    else dialog.wait('Your party', trip?.state === 'ready' ? `Going into the duel with ${friend() || 'your party'}…` : 'Waiting for the room of your party…', goAlone);
  }
  /** A trip is known. Where only a menu is open, the waiting line comes at once. In a fight the player is asked first. */
  function meet() {
    known = true;
    const doing = hooks.doing();
    if (doing === 'menu' && !dialog.isOpen) hooks.clear();
    if (dialog.isOpen || doing === 'title' || doing === 'menu') wait();
  }

  async function join(arrival: PartyArrival & { matchId: string }): Promise<void> {
    await whenFree();
    let go: boolean | null = true;
    // Nobody is asked after Play alone, which can be pressed between two tries.
    if (!alone && hooks.doing() === 'fight') {
      hooks.pause();
      go = await dialog.ask('Your party', `You came here for a duel with ${friend() || 'your party'}. Join it now? What you are doing here ends. What you have won so far stays.`);
      if (go === false) goAlone();
    }
    // Nothing is reported for this one, and the next question to the hub is not asked any more.
    if (alone) throw new HubSdkError('match_ended', 'match_ended');
    // Also when a search has found somebody while the question was open: that fight is not given up for the party. The SDK
    // asks again for a while, as after a fight that the hub has not ended yet.
    if (go === null || hooks.doing() === 'online' || !hooks.clear()) {
      dialog.close();
      throw new HubSdkError('already_in_match', 'already_in_match');
    }
    wait();
    if (before && !note!.matchId && before.fighter) hooks.choose(before);
    const room: PartyRoom = {
      matchId: arrival.matchId, friend: friend(), leads: arrival.leaderId === me,
      again: before?.matchId === arrival.matchId,
      inside: () => keep({ matchId: arrival.matchId }),
      keep,
      started: () => { fighting = true; },
      left: () => { alone = true; keep({ done: true }); stay(arrival.travelId); },
      over: () => keep({ done: true }),
    };
    await dialog.enter(room);
  }

  function arrived(result: PartyArrivalResult) {
    arriving = false;
    if (alone || result.result === 'joined') return;
    // Whatever is still on its way into the room comes too late.
    alone = true;
    dialog.drop();
    if (result.result !== 'failed') { dialog.close(); noTrip(); return; }
    // Of a hub that did not answer, a player who came alone reads nothing about a party that is not there.
    const code = dialog.asking ? 'too_late' : result.code, text = known ? partyText(code, friend()) : code === 'room_failed' ? partyText('no_answer', '') : null;
    if (!text) { dialog.close(); noTrip(); return; }
    // Without a trip the game goes on as ever once this is read, unless the player has begun something else.
    const tell = () => dialog.over(text, () => { if (!known && hooks.doing() === 'title') noTrip(); });
    if (dialog.isOpen || ['title', 'menu'].includes(hooks.doing())) tell(); else free.push(tell);
  }

  /** The trip that waits for this player's answer, or null. */
  function invited() {
    const travel = social?.party.current?.travel;
    if (!travel || answered.has(travel.travelId)) return null;
    return travel.seats.some(seat => seat.userId === me && seat.state === 'held') ? travel : null;
  }
  const card = createPartyCard({
    go: () => hooks.goToHub(),
    // A press that was meant for what stood there does not answer for the player.
    shown: () => { hooks.hold(); },
    stay: () => {
      const travel = invited();
      if (!travel) return;
      answered.add(travel.travelId);
      stay(travel.travelId);
      frame();
    },
  });

  /** Every frame: the card, and what had to wait for the end of a fight. */
  function frame() {
    // The search has found somebody while the question was open. Nothing stands over that fight.
    if (dialog.asking && hooks.doing() === 'online') dialog.close();
    const travel = arriving ? null : invited();
    card.show(travel && partyGoes(travel.game), travel ? hooks.cardPlace() : null);
    if (!free.length) return;
    const doing = hooks.doing();
    // Somebody who still asks to come in goes on in a fight too: that asks the player. Words wait for a menu.
    if (doing === 'loading' || (!arriving && doing !== 'title' && doing !== 'menu')) return;
    const now = free;
    free = [];
    for (const run of now) run();
  }

  /** Once, after the hub's `init`, before the title counts what the player presses. */
  async function arrive(link: HubLink): Promise<void> {
    const sdk: HubSdk = link.sdk;
    social = link.connected && !link.account?.guest ? socialFromSdk(sdk) : null;
    if (!social) { noTrip(); return; }
    me = link.playerId ?? '';
    social.start();
    link.onSessionEnd(() => { social?.stop(); social = null; });
    if (!social) { noTrip(); return; }
    arriving = true;
    const mine = social, ask = mine.arrival, report = mine.arrived;
    // On the SDK's own object: it keeps what it knows about the hub by it.
    mine.arrival = async versions => {
      // Nobody is waiting for an answer any more, unless a trip that is not known yet has to hear of it.
      if (alone && trip) return null;
      let arrival: PartyArrival | null;
      try { arrival = await ask(versions); } catch (error) {
        // The hub says these only after it has found the player's place.
        if (PLACE_STAYS.includes((error as HubSdkError).code) && !alone) meet();
        throw error;
      }
      if (!arrival || arrival.state === 'solo') return arrival;
      if (alone) { trip = arrival; stay(arrival.travelId); return null; }
      if (trip?.travelId !== arrival.travelId) {
        before = savedParty(arrival.travelId, hooks.visitId(), hooks.store);
        if (before?.done) return null;
        note = { travelId: arrival.travelId, visit: hooks.visitId(), matchId: '', done: false, fighter: before?.fighter ?? '', stage: before?.stage ?? '' };
      }
      trip = arrival;
      if (arrival.state !== 'ended') meet();
      // Told once. After a reload the hub would say the same again.
      else { known = true; keep({ done: true }); }
      return arrival;
    };
    // The place is gone only once the hub has heard so. A page without a connection cannot tell it, and a reload tries again.
    mine.arrived = async (travelId, result) => {
      await report(travelId, result);
      if (!result.ok && !PLACE_STAYS.includes(result.code)) keep({ done: true });
    };
    // A hub with parties nearly always answers within this time. Only then does anything wait for it at all.
    const listed = sdk.supports?.('party.v1') === true;
    if (listed && hooks.doing() === 'title') release = hooks.hold();
    if (listed) window.setTimeout(() => { if (arriving && !known && hooks.doing() === 'title') wait(); }, HOLD_MS);
    else noTrip();
    // The same constant as in HELLO: the hub compares the two pages with its own simulation before it makes a room.
    arrived(await runPartyArrival(mine, { versions: { sim: SIM_VERSION }, join }));
  }

  return {
    arrive,
    frame,
    get arriving() { return arriving; },
    /** The fight that a trip led to is over, or this page has left it. */
    fightOver() { if (fighting) { fighting = false; keep({ done: true }); } },
  };
}
