import { earnedText, equipText, HubSdkError, type HubSdk, type Inventory, type ItemDef } from '@metaverse/hub-sdk';
import { ROSTER } from '../core';
import { HUB_GAME_ID } from './config';
import type { HubLink } from './link';
import { ALL_FOUR_RELICS, ALL_RELICS_FIGHTER, RELIC_ALTERNATIVES, RELIC_FIGHTERS, relicGame } from './roster';

/** The one slot the hub's contract gives this game (items-rewards.md §6.2). */
const SLOT = 'nameplate';

/** What is drawn at the local player's name. Looks only: nothing of it reaches the simulation. */
export interface Nameplate {
  item: string | null;
  title: string | null;
}

/** One line of the Items dialog. */
export interface ItemRow {
  id: string;
  name: string;
  /** What it does here, or how to get it. */
  text: string;
  owned: boolean;
  worn: boolean;
  /** Owned, and it fits the nameplate. */
  wearable: boolean;
}

/** What a Relic of another game unlocks here (src/hub/roster.ts), in words. */
function unlocks(relic: string): string {
  const same = Object.keys(RELIC_ALTERNATIVES).find(id => RELIC_ALTERNATIVES[id].includes(relic));
  const fighter = RELIC_FIGHTERS[same ?? relic];
  if (!fighter) return '';
  const four = (ALL_FOUR_RELICS as readonly string[]).includes(relic) ? ` One of the four for ${ROSTER[ALL_RELICS_FIGHTER].name}.` : '';
  return `Unlocks ${ROSTER[fighter].name}.${four}`;
}

/**
 * The account's items that count in this game: what it wears at its name, its title, the Relics that unlock
 * fighters, and what this game gives. The hub owns all of it and is asked on each visit; without an answer the
 * game is as it was without items.
 */
export function createSharedItems(changed: () => void) {
  let sdk: HubSdk | null = null, guest = false, available = false, over = false;
  let item: string | null = null, titleId: string | null = null;
  let inventory: Inventory | null = null, failed = false, loading: Promise<void> | null = null;

  /** The title is worn as an id; only the catalog has its name. */
  const title = () => (titleId && inventory?.defs.get(titleId)?.name) || null;

  async function read(hub: HubSdk) {
    try {
      const answer = await hub.getInventory!();
      // The hub always has a catalog, and every account owns the starters: a list without them is no answer.
      if (over || !answer.defs.size || !answer.items.length) { failed = true; return; }
      inventory = answer;
      item = answer.shown[SLOT] ?? null;
      titleId = answer.shown.title ?? null;
      failed = false;
    } catch (error) {
      failed = true;
      if (sessionEnded(error)) { over = true; return; }
      console.warn('The hub did not send the items:', error);
    }
  }
  /** Reads the account's items. A failure keeps the last answer. */
  function load(): Promise<void> {
    if (!sdk || !available) return Promise.resolve();
    return loading ??= read(sdk).finally(() => { loading = null; changed(); });
  }

  function rowOf(def: ItemDef, owned: boolean, places: Inventory['targetNames']): ItemRow | null {
    const use = def.uses[HUB_GAME_ID], opens = def.type === 'relic' ? unlocks(def.id) : '', title = def.type === 'title';
    if (use?.slot !== SLOT && !opens && !(title && owned) && def.sourceGame !== HUB_GAME_ID) return null;
    const does = use?.text || opens || (title ? 'Shown under your name. Titles are chosen in the plaza.' : earnedText(def, places));
    return {
      id: def.id, name: def.name, owned, wearable: owned && use?.slot === SLOT,
      worn: def.id === (def.type === 'title' ? titleId : item),
      text: owned ? does : [def.howTo, opens && `From ${relicGame(def.id)}.`, opens].filter(Boolean).join(' '),
    };
  }

  return {
    attach(link: HubLink) {
      const visit = link.session;
      if (!visit || link.endedText || !link.sdk.supports?.('items.v1') || !link.sdk.getInventory || !link.sdk.equipItem) return;
      sdk = link.sdk; guest = !!visit.account?.guest; available = true;
      item = visit.worn?.[SLOT] ?? null;
      titleId = visit.worn?.title ?? null;
      // `worn` is all there is to draw, except a title's name. It is missing when the hub could not read it.
      if (titleId || !visit.worn) void load();
      // Whatever finds out about the end, a save or a win: an open list says so at once.
      link.onSessionEnd(() => { over = true; changed(); });
      changed();
    },
    /** False without a hub session, or on a hub that has no items yet: no Items button then. */
    get available() { return available; },
    /** The last read failed. What is shown is from before. */
    get failed() { return failed; },
    /** The hub session has ended: nothing can be read or changed until the next sign-in. */
    get over() { return over; },
    get busy() { return !!loading; },
    load,
    /** What to draw at the player's name, or null for nothing. */
    nameplate(): Nameplate | null {
      const name = title();
      return item || name ? { item, title: name } : null;
    },
    rows(): ItemRow[] {
      if (!inventory) return [];
      const { defs, items, matureOk, targetNames } = inventory, owned = new Set(items.map(i => i.id));
      return [...defs.values()].sort((a, b) => a.sort - b.sort).flatMap(def => {
        // 18+ things stay out of sight until the account has said yes, and nobody is offered what they cannot get.
        if (def.mature && !matureOk) return [];
        if (!owned.has(def.id) && (def.status !== 'live' || (guest && def.signedInOnly))) return [];
        return rowOf(def, owned.has(def.id), targetNames) ?? [];
      }).sort((a, b) => Number(b.owned) - Number(a.owned));
    },
    /** Wear an item at the name, or nothing. Resolves with null, or with what to tell the player. */
    async wear(id: string | null): Promise<string | null> {
      if (!sdk) return null;
      try {
        const answer = await sdk.equipItem!({ target: HUB_GAME_ID, slot: SLOT, itemId: id });
        failed = over = answer.reason === 'no_session';
        // The stored row comes back also when the hub refused.
        if (SLOT in answer.slots) item = answer.slots[SLOT];
        changed();
        if (answer.reason === 'stale_seq') void load();
        return equipText(answer) || null;
      } catch (error) {
        if (sessionEnded(error)) { over = failed = true; changed(); }
        else {
          console.warn('The hub did not take the item:', error);
          // The hub may have saved it all the same. A read already on its way was sent too early to know.
          void Promise.resolve(loading).then(load);
        }
        return equipText(error);
      }
    },
  };
}
const sessionEnded = (error: unknown) => error instanceof HubSdkError && error.code === 'session_closed';
export const SESSION_OVER = 'Your hub session has ended. Sign in again to change what you wear.';
