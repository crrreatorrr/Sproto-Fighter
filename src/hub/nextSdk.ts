// What hub SDK 0.17.0 adds and this game uses: signing in from the game, how a hub session ended, adding this device's
// progress to an account, the account's items, and the title for an online win. The vendored 0.16.1 has none of it:
// ONE_LOGIN is false then, and players see the game as it was.
//
// This file goes when 0.17.0 is vendored. Everything here has the SDK's own name, so its users only change where they
// import from (`inVisit(sdk)` becomes `sdk.getSession?.()`); what ONE_LOGIN chooses against goes too, with
// tests/without-one-login.test.ts. Yelnacio's Relic in roster.ts then gets the name the SDK's items use, Archmage's Crown.
//
// Read the module as `sdk.name` only: passing it around would keep the whole SDK in the build.
import * as sdk from '@metaverse/hub-sdk';
import type { HubSdk as OldHubSdk, InitResult as OldInitResult } from '@metaverse/hub-sdk';

export interface HubAccountView { name: string | null; guest: boolean; matureOk: boolean }

/** `savesContinue`: only earning has stopped. `atLoad`: the session was gone before this page had it. */
export type HubSessionState =
  | { status: 'none' }
  | { status: 'live'; leaseUntil?: number }
  | { status: 'ended'; reason: 'expired' | 'superseded' | 'signed_out' | 'closed'; savesContinue: boolean; atLoad?: true };

export interface ItemDef {
  id: string;
  name: string;
  type: string;
  sourceGame: string;
  howTo: string;
  uses: Partial<Record<string, { slot: string | null; text: string }>>;
  mature: boolean;
  signedInOnly: boolean;
  status: 'live' | 'unreleased' | 'retired';
  sort: number;
}

export interface Inventory {
  defs: ReadonlyMap<string, ItemDef>;
  /** Each place's name as players read it, by the keys of `uses`. */
  targetNames: Readonly<Record<string, string>>;
  matureOk: boolean;
  items: { id: string }[];
  /** Slot to item id: what is worn here. */
  shown: Record<string, string>;
}

export interface ImportOffer {
  accountName: string;
  summary: string[];
  accept(): Promise<'imported' | 'pending' | 'failed'>;
  decline(): Promise<void>;
}

/** The SDK's new methods are optional in 0.17.0 as well. */
export type HubSdk = OldHubSdk & {
  signIn?(gameId: 'sproto-fighter'): void;
  onSessionState?(listener: (state: HubSessionState) => void): () => void;
  supports?(feature: 'items.v1'): boolean;
  getInventory?(): Promise<Inventory>;
  equipItem?(change: { target: 'sproto-fighter'; slot: string; itemId: string | null }): Promise<{ slots: Record<string, string | null>; reason?: string }>;
};
export type InitResult = OldInitResult & { account?: HubAccountView; worn?: Record<string, string> };

interface Next {
  beginHubVisit?(gameId: 'sproto-fighter', env: { hubUrl: string }): unknown;
  rewardWaits?(error: unknown): boolean;
  waitingText?(name: string, error: unknown): string;
  announceEarned?(sdk: HubSdk, init: InitResult, show: (item: { def: ItemDef; text: string }) => void): Promise<void>;
  // Used only with a session's state, an offer or an inventory in hand, and an SDK without these gives none of the three.
  SESSION_ENDED_TEXT: Readonly<Record<'saved' | 'device' | 'loaded', string>>;
  IMPORT_TEXT: Readonly<{ question(offer: Pick<ImportOffer, 'accountName' | 'summary'>): string } & Record<'accept' | 'decline' | 'later' | 'imported' | 'pending' | 'failed', string>>;
  ITEM_TEXT: Readonly<Record<'worn' | 'owned' | 'locked' | 'loading' | 'failed', string>>;
  earnedText(def: ItemDef, targetNames: Readonly<Record<string, string>>): string;
  equipText(result: unknown): string;
}

export const beginHubVisit = (sdk as unknown as Next).beginHubVisit;
export const waitingText = (sdk as unknown as Next).waitingText;
export const announceEarned = (sdk as unknown as Next).announceEarned;
export const SESSION_ENDED_TEXT = (sdk as unknown as Next).SESSION_ENDED_TEXT;
export const IMPORT_TEXT = (sdk as unknown as Next).IMPORT_TEXT;
export const ITEM_TEXT = (sdk as unknown as Next).ITEM_TEXT;
export const earnedText = (sdk as unknown as Next).earnedText;
export const equipText = (sdk as unknown as Next).equipText;
/** Whether the SDK keeps a refused or unanswered report and sends it again. */
export const rewardWaits = (sdk as unknown as Next).rewardWaits ?? waitsIn016;

/** Whether this SDK can sign a player in from the game. Without it, nothing that needs it is shown or spoken of. */
export const ONE_LOGIN = !!beginHubVisit;

/** Whether the page is in a hub visit: with 0.17.0 `sdk.getSession()` says so. With 0.16.1 the session kept for this tab does, as before. */
export function inVisit(hub: HubSdk): boolean {
  if (ONE_LOGIN) return !!hub.getSession?.();
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('hub:sproto-fighter:session') !== null;
  } catch {
    return false;
  }
}

/** 0.16.1 does not say what it did with a report. This is what it does. */
function waitsIn016(error: unknown): boolean {
  if (!(error instanceof sdk.HubSdkError)) return true;
  if (['daily_ticket_cap', 'session_ticket_cap'].includes(error.code)) return false;
  // `retryable`: a request timeout, rate_limited, too_soon or maintenance (hub SDK 0.12 and 0.13).
  return error.status !== undefined || error.retryable || ['rpc_failed', 'session_closed', 'unauthorized', 'not_game_session', 'missing_ticket_key', 'missing_recovery_pepper'].includes(error.code);
}
