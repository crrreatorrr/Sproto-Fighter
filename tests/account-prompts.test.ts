import { describe, expect, it, vi } from 'vitest';
import { IMPORT_TEXT, SESSION_ENDED_TEXT } from '@metaverse/hub-sdk';
import { createAccountPrompts } from '../src/hub/accountPrompts';

const offer = (answer: 'imported' | 'pending' | 'failed' = 'imported') => ({ accountName: 'kenji', summary: ['3 story wins', '12 fighters'], accept: vi.fn(async () => answer), decline: vi.fn(async () => undefined) });
const setup = () => { const hooks = { signIn: vi.fn(), notify: vi.fn() }; return { hooks, prompts: createAccountPrompts(hooks) }; };
const settle = () => new Promise(done => setTimeout(done, 0));

/** The question as the game reads it: `take` runs once a frame, and the store answers in between. */
const shown = async (prompts: ReturnType<typeof createAccountPrompts>) => { prompts.take('select'); await settle(); return prompts.take('select'); };

describe('the hub’s questions in the game', () => {
  it('asks about this device’s progress on the fighter select only, once per visit', async () => {
    const { prompts, hooks } = setup(), question = offer();
    expect(await shown(prompts)).toBeNull();
    prompts.importFrom(async () => question);
    prompts.take(null); prompts.take('result'); await settle();
    expect([prompts.take(null), prompts.take('result')], 'never in a fight, nor on its result').toEqual([null, null]);
    const prompt = (await shown(prompts))!;
    expect(prompt.copy).toBe('Add progress from this device to kenji? 3 story wins, 12 fighters. You can do this once for each game. If you choose Not mine, we will not ask again on this device.');
    expect([prompt.yes, prompt.no, prompt.later], 'three ways out: the last one stores nothing').toEqual(['Add it', 'Not mine', 'Ask me later']);
    expect(await shown(prompts), 'closing it without an answer does not bring it back on this visit').toBeNull();
    expect([question.accept, question.decline].map(f => f.mock.calls.length)).toEqual([0, 0]);
    prompt.accept();
    expect(hooks.notify.mock.calls, 'the hub is asked first, which can take seconds').toEqual([['Progress on this device', 'Adding…']]);
    await settle();
    expect(question.accept).toHaveBeenCalledTimes(1);
    expect(hooks.notify.mock.calls.slice(1)).toEqual([['Progress on this device', IMPORT_TEXT.imported]]);
  });

  it('"Not mine" is told to the store, and says nothing', async () => {
    const { prompts, hooks } = setup(), question = offer();
    prompts.importFrom(async () => question);
    (await shown(prompts))!.decline(); await settle();
    expect(question.decline).toHaveBeenCalledTimes(1);
    expect(question.accept).not.toHaveBeenCalled();
    expect(hooks.notify).not.toHaveBeenCalled();
  });

  it.each(['pending', 'failed'] as const)('says so when the answer is %s', async answer => {
    const { prompts, hooks } = setup();
    prompts.importFrom(async () => offer(answer));
    (await shown(prompts))!.accept(); await settle();
    expect(hooks.notify.mock.calls.at(-1)).toEqual(['Progress on this device', IMPORT_TEXT[answer]]);
  });

  it('waits until the account’s own progress is in, and asks the store once', async () => {
    const { prompts } = setup();
    let synced = false;
    const source = vi.fn(() => synced ? Promise.resolve(offer()) : null);
    prompts.importFrom(source);
    expect(await shown(prompts)).toBeNull();
    synced = true; source.mockClear();
    prompts.take('select'); prompts.take('select');
    expect(await shown(prompts)).not.toBeNull();
    expect(source).toHaveBeenCalledTimes(1);
    const none = vi.fn(async () => null);
    prompts.importFrom(none);
    await shown(prompts); await shown(prompts);
    expect(none, 'nothing to add: the store is left alone').toHaveBeenCalledTimes(1);
  });

  it('asks the store again after a fight: what the account lacks may have changed', async () => {
    const { prompts } = setup();
    const answers = [{ ...offer(), summary: ['3 story wins'] }, { ...offer(), summary: ['1 story win'] }];
    prompts.importFrom(async () => answers.shift() ?? null);
    prompts.take('select');
    prompts.take(null); await settle(); prompts.take(null);
    expect((await shown(prompts))!.copy).toContain('1 story win.');
  });

  it('waits with the ended session until the fight is over, shows it once and leads to Sign in', () => {
    const { prompts, hooks } = setup();
    prompts.sessionEnded(SESSION_ENDED_TEXT.saved);
    expect(prompts.take(null)).toBeNull();
    const prompt = prompts.take('result')!;
    expect([prompt.copy, prompt.yes, prompt.no, prompt.later]).toEqual([SESSION_ENDED_TEXT.saved, 'Sign in', 'Not now', undefined]);
    expect(prompts.take('select')).toBeNull();
    prompt.decline();
    expect(hooks.signIn).not.toHaveBeenCalled();
    prompt.accept();
    expect(hooks.signIn).toHaveBeenCalledTimes(1);
  });

  it.each([['arrived', true, 'saved'], ['did not arrive', false, 'device']] as const)('says "saved" of the last save only when it %s', async (_, arrived, kind) => {
    const { prompts } = setup();
    let answer = (_saved: boolean) => {};
    prompts.sessionEnded(SESSION_ENDED_TEXT.saved, new Promise<boolean>(done => { answer = done; }));
    await settle();
    expect(prompts.take('select'), 'not before that is known').toBeNull();
    answer(arrived); await settle();
    expect(prompts.take('select')!.copy).toBe(SESSION_ENDED_TEXT[kind]);
    expect(prompts.take('select'), 'once').toBeNull();
  });

  it('drops the import question when the session ends first: the next sign-in asks again', async () => {
    const { prompts } = setup();
    prompts.importFrom(async () => offer());
    prompts.take('select');
    prompts.sessionEnded(SESSION_ENDED_TEXT.device); await settle();
    expect(prompts.take('select')!.copy).toBe(SESSION_ENDED_TEXT.device);
    expect(prompts.take('select'), 'nor an answer that was on its way').toBeNull();
    prompts.importFrom(async () => offer());
    expect(await shown(prompts), 'also when the progress came in later').toBeNull();
  });
});
