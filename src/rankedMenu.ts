// Ranked duels in the menus (metaverse-hub docs/sproto-online-duels.md, Ranked): the entry among the online choices, the
// dialog with the player's own rating and the ranked list, and the words on the overlays before and after the fight.
// Nothing of it shows until the hub has said that ranked is on for this player.
import type { FriendHooks } from './friendDialog';
import { pageHub } from './net/hubCalls';
import type { DuelOutcome } from './net/hubDuel';
import { duelsText, endText, listText, MISSED_RESULT, needsSignIn, rankedIsOn, rankedText, readCheck, readRankedList, readRankedRecord, recordWords, type RankedCheck, type RankedList, type RankedRow } from './net/ranked';
import type { SelectionSetup } from './selectionMenu';
import { uiSound } from './uiSounds';
import './ranked.css';

/** Waits before the hub is asked again when it did not answer. */
const ASK_AGAIN_MS = [5_000, 15_000, 60_000];
const LIST_LENGTH = 50;
/** Another try would end the same way: the player has to change something first, or to wait. */
const NO_USE = ['ranked_off', 'version_mismatch', 'sim_mismatch', 'bad_fighter', 'maintenance'];

export interface RankedHooks extends Pick<FriendHooks, 'guard' | 'usesPad'> {
  setup(): SelectionSetup;
  choose(next: Partial<SelectionSetup>): void;
  hubToken(): string | undefined;
  /** Look for an opponent with the fighter and the arena of the menu. */
  search(): void;
  signIn(): void;
  /** "Sign in", or "Create account" for a guest. */
  signInText(): string;
}

export function createRankedMenu(hooks: RankedHooks) {
  const { call, userId } = pageHub(hooks.hubToken);
  const mode = document.getElementById('mode') as HTMLSelectElement;
  const dialog = document.createElement('dialog');
  dialog.id = 'ranked-dialog';
  dialog.setAttribute('aria-labelledby', 'ranked-title');
  dialog.innerHTML = `<div class="dialog-top"><div><div class="eyebrow" data-part="kicker"></div><h2 id="ranked-title" data-part="title" tabindex="-1"></h2></div><button type="button" class="quiet" data-part="close"></button></div>
<p class="ranked-notice" data-part="notice" role="status"></p>
<section data-part="home"><p data-part="duels"></p><p data-part="way"></p><p data-part="rules">You meet the next player who is waiting. A win raises your rating, a loss lowers it, and beating a stronger player is worth more.</p>
<div class="ranked-actions"><button type="button" class="primary" data-part="search">Find an opponent</button><button type="button" class="primary" data-part="sign-in"></button><button type="button" class="quiet" data-part="again">Try again</button><button type="button" class="quiet" data-part="show-list">Ranked list</button></div></section>
<section data-part="ranks"><p data-part="mine"></p><ol class="ranked-list" data-part="rows"></ol><button type="button" class="quiet" data-part="list-again">Try again</button></section>`;
  document.getElementById('app')!.append(dialog);
  const part = <T extends HTMLElement = HTMLElement>(name: string) => dialog.querySelector<T>(`[data-part="${name}"]`)!;

  let check: RankedCheck | null = null, checking = false, tries = 0;
  let page: 'home' | 'list' = 'home', list: RankedList | null = null, listLoading = false, listFailed = false;

  /** The entry, before the wager: whichever of the online choices the hub has, the order stays the same. */
  function offer(on: boolean) {
    const shown = mode.querySelector('option[value=online-ranked]');
    if (on && !shown) {
      const option = document.createElement('option');
      option.value = 'online-ranked'; option.textContent = 'Online · Ranked duel';
      mode.querySelector('option[value=online-wager]')!.before(option);
    } else if (!on && shown) {
      if (hooks.setup().mode === 'online-ranked') hooks.choose({ mode: 'online' });
      shown.remove();
    }
  }
  async function ask(): Promise<RankedCheck> {
    checking = true;
    draw();
    const next = readCheck(await call('fighter.ranked_check')), on = rankedIsOn(next);
    checking = false;
    // The numbers of the last answer stay when this one has none, except for somebody who has no rating.
    check = { ...next, info: next.info ?? (on === null ? check?.info ?? null : null) };
    // While the dialog is open it says itself that ranked is switched off.
    if (on !== null && !(on === false && dialog.open)) offer(on);
    draw();
    return check;
  }
  async function firstAsk() {
    if (rankedIsOn(await ask()) === null && tries < ASK_AGAIN_MS.length) window.setTimeout(() => void firstAsk(), ASK_AGAIN_MS[tries++]);
  }

  const say = (name: string, text: string) => { const element = part(name); if (element.textContent !== text) element.textContent = text; element.hidden = !text; };
  function draw() {
    if (!dialog.open) return;
    const info = check?.info ?? null, reason = check && !check.open ? check.reason : '', account = needsSignIn(reason), off = reason === 'ranked_off' || reason === 'unknown_call';
    const before = document.activeElement;
    part('home').hidden = page !== 'home';
    part('ranks').hidden = page !== 'list';
    say('kicker', page === 'list' ? 'BEST RATINGS' : 'RANKED DUELS');
    say('close', page === 'list' ? 'Back' : 'Close');
    if (page === 'list') drawList();
    else {
      say('title', info ? `Your rating: ${info.rating}` : checking ? 'Loading…' : account || off || check?.open ? 'Ranked duels' : 'Rating not loaded');
      say('notice', reason && !checking ? rankedText(reason, check!.retryAt) : '');
      say('duels', info ? duelsText(info) : '');
      say('way', info ? listText(info) : '');
      // A phone on its side has no room for both.
      part('rules').hidden = !!part('notice').textContent;
      part('search').hidden = account || off || !!reason;
      part('sign-in').hidden = !account;
      say('sign-in', account ? hooks.signInText() : '');
      part('again').hidden = !reason || account || off;
      part('show-list').hidden = off;
    }
    // A button that has gone leaves its focus to the title: the next press does nothing by itself.
    if (before instanceof HTMLElement && dialog.contains(before) && !before.getClientRects().length) part('title').focus();
  }
  function drawList() {
    say('title', 'Ranked list');
    say('notice', listFailed && !listLoading ? 'The hub did not answer. Check your connection, then try again.' : '');
    const info = check?.info ?? null;
    say('mine', !list ? (listLoading ? 'Loading…' : '') : !list.rows.length ? 'Nobody is on the list yet. Be the first!' : list.me ? `You are number ${list.me.rank} with ${list.me.rating}.` : info ? listText({ ...info, listed: false }) : '');
    part('list-again').hidden = !listFailed || listLoading;
  }
  function drawRows() {
    const me = userId(), line = (row: RankedRow) => {
      const item = document.createElement('li'), rank = document.createElement('em'), name = document.createElement('strong'), rating = document.createElement('span');
      // Something to stop at, so that the arrows and a controller can reach every line.
      item.tabIndex = 0;
      if (row.userId === me) item.dataset.me = '';
      rank.textContent = `${row.rank}.`; name.textContent = row.name; rating.textContent = String(row.rating);
      item.append(rank, name, rating);
      return item;
    };
    part('rows').replaceChildren(...(list?.rows ?? []).map(line));
  }
  async function loadList() {
    if (listLoading) return;
    listLoading = true;
    draw();
    const answer = await call('leaderboard.top', { boardId: 'fighter_rating', limit: LIST_LENGTH }), next = answer.ok ? readRankedList(answer.body) : null;
    listLoading = false; listFailed = !next;
    if (next) list = next;
    drawRows();
    draw();
  }

  function show(next: typeof page, focus: HTMLElement) {
    page = next;
    hooks.guard.hold();
    draw();
    dialog.scrollTop = 0;
    (focus.getClientRects().length ? focus : part('title')).focus();
  }
  function open() {
    if (!dialog.open) dialog.showModal();
    show('home', part(hooks.usesPad() ? 'search' : 'title'));
    void ask();
  }
  function close() {
    hooks.guard.hold();
    if (dialog.open) dialog.close();
    if (check && rankedIsOn(check) === false) offer(false);
  }
  const back = () => { if (page === 'list') show('home', part('show-list')); else close(); };
  part('close').onclick = back;
  part('again').onclick = () => void ask();
  part('list-again').onclick = () => void loadList();
  part('show-list').onclick = () => { show('list', part('title')); void loadList(); };
  part('sign-in').onclick = () => hooks.signIn();
  part('search').onclick = () => { close(); hooks.search(); };
  // Not the browser's own Escape: it closes a dialog for good when it is pressed twice.
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation();
    if (!event.repeat) dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); if (hooks.guard.held()) return; uiSound('ui_back', { legacy: 'menuBack' }); back(); });

  return {
    /** The page knows by now whether it is a hub visit. */
    connect() { if (userId()) void firstAsk(); },
    open,
    /** Asked before each search: '' when the hub lets this player queue, else the reason. */
    async gate() { const { open: free, reason } = await ask(); return free ? '' : reason; },
    /** Why there is no duel, or none with a result, and the way on from there. */
    trouble(reason: string, outcome: DuelOutcome | null): { copy: string; button: string; way: 'sign-in' | 'search' | 'menu' } {
      const way = needsSignIn(reason) ? 'sign-in' : NO_USE.includes(reason) ? 'menu' : 'search';
      return {
        copy: rankedText(reason, check?.retryAt ?? null) + (outcome ? ` ${recordWords(readRankedRecord(outcome.record))}` : ''),
        button: way === 'sign-in' ? hooks.signInText() : way === 'menu' ? 'Back to fighter select' : outcome ? 'Next opponent' : 'Search again', way,
      };
    },
    /** The result's title and words. `seat` is null when this page missed the start, and so does not know who won. A drawn ranked duel has nobody's seat, whatever the hub calls its state. */
    result(outcome: DuelOutcome, seat: number | null): { title: string; copy: string } {
      if (seat === null) return { title: 'The duel is over.', copy: `${MISSED_RESULT} ${recordWords(readRankedRecord(outcome.record))}` };
      const won = typeof outcome.winnerSeat === 'number' ? outcome.winnerSeat === seat : null;
      const title = won ? 'You win.' : won === false ? 'You lose.' : outcome.reason === 'draw' ? 'Double knockout.' : outcome.reason === 'time_up' ? 'A draw.' : 'No result.';
      return { title, copy: `${endText(outcome.reason, won)} ${recordWords(readRankedRecord(outcome.record))}`.trim() };
    },
  };
}
