// What the fighter select offers for online play beyond the two old choices: the player's record, and Play a friend.
// Both need a hub that knows them. The page asks once it is connected, and shows nothing until the hub has said yes.
import { ROSTER, type PlayableFighterId } from './core';
import { createFriendDialog, type FriendHooks } from './friendDialog';
import { readRecord, recordText, type DuelRecord } from './net/duelRecord';
import { hubHasRooms, knowsCall, pageHub } from './net/hubCalls';
import { savedRoom } from './net/roomStore';
import { createRecordDialog } from './recordDialog';
import type { SelectionSetup } from './selectionMenu';
import { STAGES } from './stage';
import { uiSound } from './uiSounds';
import './online.css';

/** Waits before the hub is asked again when it did not answer. After the last one, only when the menu comes back. */
const ASK_AGAIN_MS = [5_000, 15_000, 60_000];
/** The hub writes a duel down just after its result. */
const AFTER_FIGHT_MS = 4000;
/** Somebody who leaves a fight has 10 s to come back before the hub decides it. */
const AFTER_LEAVING_MS = 14_000;
/** A record this young is not read again when the menu comes back. */
const FRESH_MS = 15_000;

export interface OnlineMenuHooks extends Omit<FriendHooks, 'call' | 'userId' | 'pick' | 'choose' | 'chooseStage'> {
  setup(): SelectionSetup;
  choose(next: Partial<SelectionSetup>): void;
  /** The token of the SDK's live hub session, if there is one. */
  hubToken(): string | undefined;
}

export function createOnlineMenu(hooks: OnlineMenuHooks) {
  const { call, userId, visitId } = pageHub(hooks.hubToken);
  const app = document.getElementById('app')!, view = document.getElementById('selection-view')!, mode = document.getElementById('mode') as HTMLSelectElement;
  const make = (id: string) => { const dialog = document.createElement('dialog'); dialog.id = id; app.append(dialog); return dialog; };
  let connected = false, rooms: boolean | null = null, records: boolean | null = null;
  let record: DuelRecord | null = null, failed = false, loading = false, readAt = -Infinity, tries = 0;

  const pick = () => { const { fighter, stage } = hooks.setup(); return { fighter, stage }; };
  /** What the player had chosen before a reload, as far as it can still be chosen. */
  function choose(last: { fighter: string; stage: string }, more: Partial<SelectionSetup> = {}) {
    const fighter = last.fighter as PlayableFighterId, stage = last.stage as SelectionSetup['stage'];
    hooks.choose({ ...more, ...(STAGES.some(known => known.id === stage) ? { stage } : {}), ...(Object.hasOwn(ROSTER, fighter) && hooks.canPlay(fighter) ? { fighter } : {}) });
  }

  const line = document.createElement('button');
  line.type = 'button'; line.id = 'duel-record'; line.className = 'quiet'; line.hidden = true;
  mode.closest('label')!.after(line);
  const recordDialog = createRecordDialog(make('record-dialog'), { state: () => ({ record, failed, loading }), load: () => void read(), onClose: () => uiSound('ui_back', { legacy: 'menuBack' }), guard: hooks.guard });
  const friends = createFriendDialog(make('friend-dialog'), {
    ...hooks, call, userId,
    pick,
    choose: fighter => { hooks.choose({ fighter, partner: undefined }); drawFighter(); },
    chooseStage: stage => hooks.choose({ stage: stage as SelectionSetup['stage'] }),
  });
  line.onclick = () => { recordDialog.open(); if (failed) void read(); };

  /** Beside Rematch after a fight between friends. */
  const swap = document.createElement('button');
  swap.type = 'button'; swap.id = 'overlay-fighter'; swap.className = 'quiet'; swap.hidden = true;
  document.querySelector('#overlay .overlay-menu')!.before(swap);
  swap.onclick = () => friends.changeFighter(() => swap.focus());
  function drawFighter() { swap.textContent = `Change fighter (${ROSTER[hooks.setup().fighter].name})`; }

  function draw() {
    line.hidden = records !== true || !mode.value.startsWith('online');
    // A failed read is named as one. It never looks like a record of nothing.
    line.textContent = record ? `Your record: ${recordText(record)}${failed && !loading ? ' (not up to date)' : ''}` : failed && !loading ? 'Your record could not be loaded. Try again' : 'Loading your record…';
    view.classList.toggle('with-record', !line.hidden);
    recordDialog.draw();
  }
  async function read(): Promise<boolean | null> {
    if (loading) return records;
    loading = true;
    draw();
    const answer = await call('fighter.record'), next = answer.ok ? readRecord(answer.body) : null;
    loading = false;
    readAt = Date.now();
    failed = !next;
    if (next) record = next;
    records ??= knowsCall(answer);
    draw();
    return records;
  }
  function offerRooms() {
    if (mode.querySelector('option[value=online-friend]')) return;
    const option = document.createElement('option');
    option.value = 'online-friend'; option.textContent = 'Online · Play a friend with a code';
    mode.querySelector('option[value=online]')!.after(option);
  }
  /** Asks what the hub knows, again after a while when it did not answer. */
  async function ask() {
    if (!connected) return;
    await Promise.all([
      rooms ?? hubHasRooms(call).then(known => { rooms = known; if (known) offerRooms(); }),
      records ?? read(),
    ]);
    if ((rooms === null || records === null) && tries < ASK_AGAIN_MS.length) window.setTimeout(() => void ask(), ASK_AGAIN_MS[tries++]);
  }
  /** The menu is in front again, or shows another choice. */
  function changed() {
    draw();
    if (view.hidden || !connected) return;
    if ((rooms === null || records === null) && tries >= ASK_AGAIN_MS.length) { tries = ASK_AGAIN_MS.length - 1; void ask(); }
    else if (!line.hidden && Date.now() - readAt > FRESH_MS) void read();
  }
  mode.addEventListener('change', changed);
  new MutationObserver(changed).observe(view, { attributes: true, attributeFilter: ['hidden'] });

  return {
    /** The page knows by now whether it is a hub visit. */
    connect() {
      if (!userId()) return;
      connected = true;
      void ask();
    },
    /** A page that was reloaded in a friend's room goes back into it, unless the player came here with a party. */
    resumeRoom() {
      const note = connected ? savedRoom(userId()) : null;
      if (!note) return;
      offerRooms();
      rooms = true;
      choose(note, { mode: 'online-friend' });
      draw();
      friends.resume(note);
    },
    /** For a trip with the party (hub/party.ts). */
    party: friends.party, visitId, pick, choose,
    openFriends: friends.open,
    roomStarted: friends.started,
    roomEnded: friends.ended,
    /** A fight has ended: `friendly` when the two can go on without the matchmaker's strangers. */
    fightEnded(friendly: boolean) {
      if (friendly) { drawFighter(); swap.hidden = false; }
      if (records) window.setTimeout(() => void read(), AFTER_FIGHT_MS);
    },
    /** This page has left a fight that goes on without it. */
    fightLeft() { if (records) window.setTimeout(() => void read(), AFTER_LEAVING_MS); },
  };
}
