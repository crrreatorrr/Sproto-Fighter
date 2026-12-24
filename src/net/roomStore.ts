// The way back into a friend's room after a reload: only the match id leads there once the code is used up.
import { GAME_ID } from './hubDuel';

export interface RoomNote {
  matchId: string;
  code: string;
  role: 'host' | 'friend';
  /** The account it belongs to: another one on this device cannot use it. */
  userId: string;
  /** When the room was made or joined, and when the friend came in (null: not yet). In milliseconds. */
  madeAt: number;
  friendAt: number | null;
  /** This page did not see the last of these two happen: it was then or before, so the room can close sooner than counted. */
  sooner: boolean;
  /** The picks, for the menu that a reload sets back. */
  fighter: string;
  stage: string;
}
const KEY = `hub:${GAME_ID}:room`;
/** No room waits longer: 10 minutes for the friend, then 2 for both to be ready, and a little to arrive. */
export const ROOM_LIFE_MS = 13 * 60 * 1000;

export type NoteStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const pageStore = (): NoteStore | null => { try { return window.sessionStorage; } catch { return null; } };

export function saveRoom(note: RoomNote, store: NoteStore | null = pageStore()): void {
  try { store?.setItem(KEY, JSON.stringify(note)); } catch { /* then a reload loses the room */ }
}
export function forgetRoom(store: NoteStore | null = pageStore()): void {
  try { store?.removeItem(KEY); } catch { /* it runs out */ }
}
/** This account's room, unless it has run out. */
export function savedRoom(userId: string, now = Date.now(), store: NoteStore | null = pageStore()): RoomNote | null {
  let note: Partial<RoomNote> | null = null;
  try { note = JSON.parse(store?.getItem(KEY) ?? 'null'); } catch { /* not a note */ }
  if (!note || typeof note !== 'object' || !note.matchId || typeof note.matchId !== 'string') return null;
  if (note.userId !== userId || typeof note.madeAt !== 'number' || now - note.madeAt > ROOM_LIFE_MS || now < note.madeAt) return null;
  return {
    matchId: note.matchId, code: String(note.code ?? ''), role: note.role === 'host' ? 'host' : 'friend', userId, madeAt: note.madeAt,
    friendAt: typeof note.friendAt === 'number' ? note.friendAt : null, sooner: note.sooner === true, fighter: String(note.fighter ?? ''), stage: String(note.stage ?? ''),
  };
}

/** A trip with the party that this tab has been on. The hub finds its room again after a reload: this is what the hub does not say. */
export interface PartyNote {
  travelId: string;
  /** The hub session of this visit. A reload keeps it. The hub's own "Rejoin" begins a new one, and then nothing here counts any more. */
  visit: string;
  /** The room this tab was in, or '' as long as it was in none. */
  matchId: string;
  /** The trip is over for this tab: the player went on alone, left the room, or its fight is over. A reload does not lead back. */
  done: boolean;
  fighter: string;
  stage: string;
}
const PARTY_KEY = `hub:${GAME_ID}:party-room`;

export function saveParty(note: PartyNote, store: NoteStore | null = pageStore()): void {
  try { store?.setItem(PARTY_KEY, JSON.stringify(note)); } catch { /* then a reload knows less */ }
}
/** What this tab knows of this trip on this visit. */
export function savedParty(travelId: string, visit: string, store: NoteStore | null = pageStore()): PartyNote | null {
  let note: Partial<PartyNote> | null = null;
  try { note = JSON.parse(store?.getItem(PARTY_KEY) ?? 'null'); } catch { /* not a note */ }
  if (!note || typeof note !== 'object' || !travelId || note.travelId !== travelId || note.visit !== visit) return null;
  return { travelId, visit, matchId: String(note.matchId ?? ''), done: note.done === true, fighter: String(note.fighter ?? ''), stage: String(note.stage ?? '') };
}
