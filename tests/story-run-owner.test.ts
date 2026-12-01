import { describe, expect, it } from 'vitest';
import { createProgressStore, type ProgressCloud, type SaveResult } from '@metaverse/hub-sdk';
import { STORY_ENCOUNTERS, createStoryProgress } from '../src/storyProgress';

const disk = () => {
  const values = new Map<string, string>();
  return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v), removeItem: (k: string) => void values.delete(k) };
};
const cloud = (): ProgressCloud => {
  let saved: SaveResult = { data: null, updatedAt: 0 };
  return { loadSave: async () => saved, writeSave: async data => (saved = { data: JSON.parse(JSON.stringify(data)), updatedAt: Date.now() }) };
};

// The hub visit resolves whenever its requests return. A two-bout encounter that is half
// fought at that moment must still accept its second bout.
describe('a gauntlet in progress when the save owner settles', () => {
  const gauntlet = STORY_ENCOUNTERS.find(e => e.opponents.length > 1)!;
  const fresh = () => createStoryProgress(disk(), undefined, undefined, createProgressStore);
  const halfFought = (p = fresh()) => {
    for (const e of STORY_ENCOUNTERS) { if (e === gauntlet) break; p.begin(e.index); for (let w = 0; w < e.opponents.length; w++) p.win(e.index, w); }
    expect(p.begin(gauntlet.index)).toBe(true);
    expect(p.win(gauntlet.index, 0)).toBe(true);
    expect(p.currentWave(gauntlet.index)).toBe(1);
    return p;
  };
  it('keeps the run when play without a hub releases the device copy it already uses', () => {
    const p = halfFought();
    p.release();
    expect(p.currentWave(gauntlet.index)).toBe(1);
    expect(p.win(gauntlet.index, 1)).toBe(true);
    expect(p.isCleared(gauntlet.index)).toBe(true);
  });
  it('keeps the run when the same account attaches again', async () => {
    const save = cloud(), p = fresh();
    await p.attach(save, 'alice');
    halfFought(p);
    await p.attach(save, 'alice');
    expect(p.currentWave(gauntlet.index)).toBe(1);
  });
  it('still drops the run when a different save takes over', async () => {
    const p = halfFought();
    await p.attach(cloud(), 'bob');
    expect(p.currentWave(gauntlet.index)).toBe(0);
  });
});
