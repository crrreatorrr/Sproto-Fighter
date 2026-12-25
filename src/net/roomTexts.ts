// Room codes, and the words for everything that can keep a friend's room from becoming a fight.
/** Letters and digits of a code. The hub leaves out the ones that look alike: 0, 1, I, L and O. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 6;

/** What the player typed or pasted, as the hub reads it: capitals, without spaces and dashes. */
export const plainCode = (typed: string): string => typed.toUpperCase().replace(/[\s\-‐-―]/g, '');

/** Why this cannot be a code yet, or '' when it can. */
export function codeProblem(typed: string): string {
  const code = plainCode(typed);
  if (!code) return 'Type the code your friend sent you.';
  if ([...code].some(letter => !CODE_ALPHABET.includes(letter))) return 'Codes have letters and numbers only, and never 0, 1, I, L or O.';
  return code.length === CODE_LENGTH ? '' : `A code has ${CODE_LENGTH} letters or numbers. This one has ${code.length}.`;
}

export interface RoomTrouble {
  /** Whether it is about this page's player (true) or the other one (false), when the hub says whose. */
  mine?: boolean | null;
  /** Whether a friend ever came in, for `join_timeout`. */
  friendCame?: boolean;
  /** Who this page is in the room, for `room_closed`. */
  role?: 'host' | 'friend';
  /** When the hub takes players again, in milliseconds, for `maintenance`. */
  retryAt?: number | null;
  now?: number;
}

/** "in about 3 minutes", or "in a few minutes" when the hub did not say when. */
function retryWhen({ retryAt, now = Date.now() }: RoomTrouble): string {
  const minutes = retryAt ? Math.max(1, Math.ceil((retryAt - now) / 60000)) : 0;
  return minutes ? `in about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}` : 'in a few minutes';
}

const whose = (mine: boolean | null | undefined) => (mine ? 'your fighter' : mine === false ? 'your friend’s fighter' : 'one of the two fighters');
const reloads = (mine: boolean | null | undefined) => (mine ? 'This page has' : mine === false ? 'Your friend’s page has' : 'One of the two pages has');

const TEXTS: Record<string, string | ((trouble: RoomTrouble) => string)> = {
  // What the hub answers to Create and Join.
  room_not_found: 'No room has this code. Check it with your friend: a code works once, for 10 minutes at most.',
  room_full: 'Somebody else is already joining this room. Ask your friend for a new code.',
  version_mismatch: 'This page and the hub have different versions of the game. Reload the page, then try again.',
  maintenance: trouble => `The hub is about to restart. Try again after the restart, ${retryWhen(trouble)}.`,
  rate_limited: 'That was too fast for the hub. Wait a minute, then try again.',
  busy: 'Every room is in use right now. Try again in a few minutes.',
  room_code_busy: 'The hub could not make a code. Try again.',
  room_failed: 'The hub could not make the room. Try again.',
  unauthorized: 'Your hub session has ended. Open the game from the hub again.',
  wrong_scope: 'This page is not signed in for Sproto Fighter. Open the game from the hub again.',
  bad_json: 'The hub did not understand this page. Reload the page, then try again.',
  // What went wrong on the way to the hub.
  offline: 'The hub did not answer. Check your connection, then try again.',
  no_session: 'Your hub session has ended. Open the game from the hub again.',
  rpc_failed: 'The hub had a problem. Try again in a moment.',
  bad_answer: 'The hub had a problem. Try again in a moment.',
  unknown_call: 'Playing with a code is not available on the hub right now.',
  // Why a room ends before the fight.
  room_closed: ({ role }) => role === 'friend'
    ? 'Your friend closed this room by making a new one. Ask them for the new code.'
    : 'The room is closed: you made a new one, or nobody was in it for 2 minutes.',
  player_left: 'The room is closed, because a player was taken out of it.',
  join_timeout: ({ friendCame }) => friendCame
    ? 'You were not both ready within 2 minutes, so the room closed.'
    : 'Nobody used the code within 10 minutes, so the room closed.',
  sim_mismatch: ({ mine }) => `${reloads(mine)} an older version of the game. Reload ${mine === false ? 'your friend’s page' : mine ? 'this page' : 'both pages'}, then make a new room.`,
  bad_fighter: ({ mine }) => `The hub does not know ${whose(mine)}. Reload the page or choose another fighter, then make a new room.`,
  fighter_locked: ({ mine }) => mine
    ? 'Your fighter is not unlocked on your hub account. Choose another fighter, then make a new room.'
    : mine === false ? 'Your friend’s fighter is not unlocked on their hub account. They choose another fighter, then you make a new room.'
      : 'One of the two fighters is not unlocked on its player’s hub account. Choose another fighter, then make a new room.',
  flood: 'The hub closed the room, because one connection sent far too many messages.',
  server_error: 'The hub had a problem and closed the room. Make a new one.',
  server_shutdown: 'The hub restarted and closed the room. Make a new one in a minute.',
  // What only this page can tell.
  match_over: 'This room is over. If its fight has begun, this page cannot join it any more.',
  open_elsewhere: 'This room is open in another tab or window of yours. Go on there.',
};

/** The words for a refusal or for the end of a room, or null for a reason this page does not know. */
export function roomText(reason: string | undefined, trouble: RoomTrouble = {}): string | null {
  const text = reason !== undefined && Object.hasOwn(TEXTS, reason) ? TEXTS[reason] : null;
  return typeof text === 'function' ? text(trouble) : text;
}
/** The same, always with an answer. */
export const roomTextOr = (reason: string | undefined, trouble: RoomTrouble = {}): string =>
  roomText(reason, trouble) ?? 'The room closed. Make a new one, or try again in a moment.';
