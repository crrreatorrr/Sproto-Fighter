import { describe, expect, it } from 'vitest';
import type { Client, Session } from '@heroiclabs/nakama-js';
import { HubDuel } from '../src/net/hubDuel';

/** A socket whose connect() resolves only when the test says so. */
function slowClient() {
  let finish: () => void = () => undefined;
  const socket = {
    disconnected: 0,
    connect: () => new Promise<void>(resolve => { finish = resolve; }),
    disconnect() { this.disconnected++; },
    addMatchmaker: async () => ({ ticket: 't' }),
  };
  const client = { createSocket: () => socket } as unknown as Client;
  return { client, socket, finish: () => finish() };
}

describe('leaving a duel while the hub is still connecting', () => {
  it('closes the socket once it opens and never queues', async () => {
    const { client, socket, finish } = slowClient();
    const duel = new HubDuel(client, { user_id: 'u1' } as Session, { onStart() {}, onSignal() {}, onRelay() {}, onOutcome() {} });
    const connecting = duel.connect(false);
    await duel.leave();
    finish();
    await expect(connecting).rejects.toThrow();
    expect(socket.disconnected).toBe(1);
    await expect(duel.queue({ wager: false, fighter: 'highsproto', stage: 'ranch' })).rejects.toThrow('not connected');
  });
});
