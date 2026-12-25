// One hub out of two stand-ins: the SDK's mock knows the party and its trip, and fake-duel-hub.ts has the room of a duel.
// The mock's match for the trip and the room have the same id, and the mock's ends with the room.
import type { MockHub } from '@metaverse/hub-sdk/mock';
import type { FakeDuelHub } from './fake-duel-hub';

/** A room that is over can still be found for this many ticks. */
const FOUND_TICKS = 40;

export function joinHubs(mock: MockHub, duels: FakeDuelHub): void {
  const { realtime } = mock, create = realtime.createMatch.bind(realtime), over = new Map<string, number>();
  let last = '';
  realtime.registerMatch<{ id(): string }>('sproto_duel', {
    init: () => { let id = ''; return { state: { id: () => id ||= last } }; },
    loop: (state, _messages, match) => {
      const id = state.id();
      if (duels.matches.get(id)?.phase !== 'done') return;
      over.set(id, (over.get(id) ?? 0) + 1);
      if (over.get(id)! > FOUND_TICKS) match.end();
    },
  });
  realtime.createMatch = (name, params) => {
    const id = last = create(name, params);
    if (name !== 'sproto_duel') return id;
    // As FighterRooms.partyRoom: whoever started the trip has the first seat.
    const [a, b] = JSON.parse(params!.players) as [string, string];
    duels.partyRoom(b === params!.leader ? [b, a] : [a, b], id);
    // The first loop reads the id: before the next match is made.
    realtime.tick();
    return id;
  };
}
