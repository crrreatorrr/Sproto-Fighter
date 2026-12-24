// The words around a trip with the party: into one duel together (metaverse-hub docs/contracts/social-travel.md, 7.2),
// and on to another game.
import { GAME_ID } from './hubDuel';
import type { RoomTrouble } from './roomTexts';

/** The hub names a game by its id only. */
const GAMES: Record<string, string> = {
  hpos10i: 'HPOS10I', nobu: 'NOBU', 'peoples-bitcoin': 'The People’s Bitcoin', sproto: 'Sproto Duel', 'sproto-arcade': 'Sproto Arcade',
  'sproto-coop-battle': 'Sproto Coop Battle', 'sproto-open-world': 'Sproto Open World', 'sproto-racer': 'Sproto Racer',
};
export const partyGoes = (game: string): string => (game === GAME_ID ? 'Your party is starting a new duel here.'
  : `Your party is going to ${Object.hasOwn(GAMES, game) ? GAMES[game] : 'another game'}.`);

const CLOSED = 'The room of your party is closed.', GONE = 'You do not have a place in this duel any more.', ENDED = 'Your hub session has ended. Open the game from the hub again.';
const UNREACHED = 'This page could not get into the room of your party. Check your connection.';
const TEXTS: Record<string, string | ((friend: string, trouble: RoomTrouble) => string)> = {
  // What the hub says about the trip.
  party_too_small: friend => `${friend} did not come along, so there is no duel this time.`,
  room_ended: CLOSED, match_ended: CLOSED, match_not_found: CLOSED,
  removed: GONE, not_a_player: GONE, not_on_travel: GONE,
  version_mismatch: 'This page is out of date. Reload it to join your party.',
  game_unavailable: 'The hub has no room for your party right now.',
  maintenance: 'The hub is about to restart, so there is no duel with your party right now.',
  room_failed: 'The hub could not make a room for your party.',
  too_late: 'You came too late for this trip with your party.',
  // For a page that does not even know whether there is a party.
  no_answer: 'The hub did not answer. If you came here with your party, reload the page to try again.',
  session_closed: ENDED, unauthorized: ENDED, no_session: ENDED,
  rate_limited: 'That was too fast for the hub. Wait a minute, then reload the page to join your party.',
  already_in_match: 'You were still in another fight, so there was no way into the room of your party.',
  timeout: UNREACHED, rt_connect_failed: UNREACHED, offline: UNREACHED,
  // Why the room ends before the fight.
  match_over: 'The duel of your party has already begun, and this page cannot join it any more.',
  player_left: friend => `${friend} is not coming, or left the room, so it closed.`,
  join_timeout: (friend, { friendCame }) => (friendCame ? 'You were not both ready in time, so the room closed.' : `${friend} did not come in time, so the room closed.`),
  sim_mismatch: (friend, { mine }) => (mine ? 'This page is out of date, so the room closed. Reload it.' : mine === false ? `The page of ${friend} is out of date, so the room closed.` : 'One of the two pages is out of date, so the room closed. Reload both.'),
  bad_fighter: (friend, { mine }) => `The hub does not know ${mine ? 'your fighter' : mine === false ? `the fighter of ${friend}` : 'one of the two fighters'}, so the room closed.`,
  fighter_locked: (friend, { mine }) => (mine ? 'Your fighter is not unlocked on your hub account, so the room closed.' : mine === false ? `The fighter of ${friend} is not unlocked on their hub account, so the room closed.` : 'One of the two fighters is not unlocked on its player’s hub account, so the room closed.'),
  room_closed: 'Nobody was in the room of your party for too long, so it closed.',
  open_elsewhere: 'The room of your party is open in another tab or window of yours. Go on there.',
  flood: 'The hub closed the room, because one connection sent far too many messages.',
  server_error: 'The hub had a problem and closed the room.',
  server_shutdown: 'The hub restarted and closed the room.',
};
/** Why the player is not in a duel with their party, in this game's words. `friend` is the other one's name, or ''. */
export function partyText(code: string | undefined, friend: string, trouble: RoomTrouble = {}): string {
  const text = code !== undefined && Object.hasOwn(TEXTS, code) ? TEXTS[code] : null;
  return typeof text === 'function' ? text(friend || 'Your friend', trouble) : text ?? 'There is no duel with your party right now.';
}
