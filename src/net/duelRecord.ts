// The player's own online record (`fighter.record`): reading the hub's answer, and the words for it.
import { ROSTER, type FighterId } from '../core';

export interface DuelLine {
  result: 'win' | 'loss' | 'draw';
  reason: string;
  mode: string;
  /** Empty when the opponent's account was deleted. */
  opponent: string;
  fighter: string;
  opponentFighter: string;
  seconds: number;
  /** When it ended, in milliseconds. */
  at: number;
}
export interface DuelRecord { wins: number; losses: number; draws: number; last: DuelLine[] }

const count = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** The hub's answer as a record, or null when it is not one. Null is a failed load, never a record of zero. */
export function readRecord(body: unknown): DuelRecord | null {
  if (!body || typeof body !== 'object') return null;
  const from = body as Record<string, unknown>;
  const wins = count(from.wins), losses = count(from.losses), draws = count(from.draws);
  if (wins === null || losses === null || draws === null || !Array.isArray(from.last)) return null;
  const last: DuelLine[] = [];
  for (const line of from.last as Record<string, unknown>[]) {
    if (!line || (line.result !== 'win' && line.result !== 'loss' && line.result !== 'draw')) continue;
    last.push({
      result: line.result, reason: text(line.reason), mode: text(line.mode), opponent: text(line.opponent).trim(),
      fighter: text(line.fighter), opponentFighter: text(line.opponentFighter), seconds: Number(line.seconds) || 0, at: Number(line.at) || 0,
    });
  }
  return { wins, losses, draws, last };
}

const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "12 wins, 9 losses", with the draws when there are any. */
export function recordText(record: DuelRecord): string {
  if (!record.wins && !record.losses && !record.draws) return 'No online duels yet';
  return [some(record.wins, 'win', 'wins'), some(record.losses, 'loss', 'losses'), ...(record.draws ? [some(record.draws, 'draw', 'draws')] : [])].join(', ');
}

const fighterName = (id: string) => ROSTER[id as FighterId]?.name ?? 'an unknown fighter';
const MODES: Record<string, string> = { quick: 'Quick duel', room: 'Friend duel', wager: '10-Ticket wager', ranked: 'Ranked duel' };
const REASONS: Record<string, string> = { verified: 'Knockout', draw: 'Double knockout', time_up: 'Time ran out' };

/** Who won against whom: "Won against bea". */
export function lineTitle(line: DuelLine): string {
  const opponent = line.opponent || 'a deleted account';
  return line.result === 'win' ? `Won against ${opponent}` : line.result === 'loss' ? `Lost to ${opponent}` : `Draw with ${opponent}`;
}
/** How it ended, in words. A reason this page does not know is left out. */
export function reasonText(line: Pick<DuelLine, 'reason' | 'result'>): string {
  if (line.reason === 'forfeit') return line.result === 'win' ? 'Your opponent left' : 'You left';
  return REASONS[line.reason] ?? '';
}
const clock = (seconds: number) => (seconds >= 60 ? `${Math.floor(seconds / 60)} min ${Math.floor(seconds % 60)} s` : `${Math.floor(seconds)} s`);
/** "Knockout · Rivet against Vela · 42 s · Friend duel". */
export function lineDetail(line: DuelLine): string {
  return [reasonText(line), `${fighterName(line.fighter)} against ${fighterName(line.opponentFighter)}`, clock(line.seconds), MODES[line.mode] ?? ''].filter(Boolean).join(' · ');
}
/** How long ago, or the date once it is more than a week. */
export function agoText(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60000);
  if (!at) return '';
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${some(Math.floor(minutes / 60), 'hour', 'hours')} ago`;
  if (minutes < 60 * 24 * 7) return `${some(Math.floor(minutes / 60 / 24), 'day', 'days')} ago`;
  return new Date(at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
}
