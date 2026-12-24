// Play a friend: make a room or type a friend's code, then wait in the room until both are ready. The dialog lies over
// the fighter select; main.ts owns the match (net/onlineMatch.ts) and tells it here how the room goes.
import { PLAYABLE_FIGHTERS, ROSTER, type FighterId, type PlayableFighterId } from './core';
import type { CallHub } from './net/hubCalls';
import { PASSING, type RoomPick, type RoomPlan, type RoomView } from './net/duelRoom';
import { forgetRoom, saveRoom, type RoomNote } from './net/roomStore';
import { CODE_ALPHABET, CODE_LENGTH, codeProblem, plainCode, roomTextOr } from './net/roomTexts';
import { SIM_VERSION } from './net/simVersion';
import { portraitThumb } from './portraits';
import type { createPressGuard } from './pressGuard';
import { uiSound } from './uiSounds';

export interface FriendHooks {
  call: CallHub;
  userId(): string;
  /** The fighter and the stage of the fighter select. */
  pick(): { fighter: PlayableFighterId; stage: string };
  choose(fighter: PlayableFighterId): void;
  canPlay(id: PlayableFighterId): boolean;
  /** Go into this room, say Ready in it, and out of it again. */
  enter(plan: RoomPlan): void;
  ready(pick: RoomPick): void;
  leave(): void;
  /** The player holds a controller: it cannot type, so the letters are there as buttons. */
  usesPad(): boolean;
  guard: ReturnType<typeof createPressGuard>;
}

export interface RoomState { note: RoomNote; view: RoomView; entered: boolean; ready: boolean }
const WAIT_S = 600, JOIN_S = 120;
/** Between two questions about the code. The first one waits as well: the hub ends a code just after its friend has come in. */
const CODE_CHECK_MS = 1500;

const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** What the room page says: what is going on, and how long it can go on. `name` is the friend's, once known. */
export function roomWords(room: RoomState, name: string, now: number): { status: string; time: string } {
  const { note, view, entered, ready } = room, friend = name || 'Your friend', them = name || 'your friend';
  // The hub closes the room a little after these: it counts from when it saw the friend.
  const time = note.friendAt === null
    ? `The code works for ${clock(note.madeAt + WAIT_S * 1000 - now)} ${note.sooner ? 'or less' : 'more'}, for one friend.`
    : `The room closes in ${clock(note.friendAt + JOIN_S * 1000 - now)}${note.sooner ? ' or sooner' : ''}, unless you are both ready before.`;
  // Nobody can tell a lost connection from a friend who has left for good, so both are named.
  const away = `${note.role === 'host' && note.sooner && !name ? 'Your friend came in while you were away, and has used up the code. They are' : `${friend} is`} not in the room now. After a lost connection they come back by themselves. If they left, leave this room and make a new one.`;
  const status = !view.inside ? (entered ? `The connection was lost. Going back into the room…${ready ? ' You are still ready.' : ''}` : 'Going into the room…')
    : note.friendAt === null ? 'Send this code to your friend. Waiting for them to type it…'
      : view.other === null ? `${ready ? 'You are ready. ' : ''}${away}`
        : ready ? `You are ready. The fight starts as soon as ${them} is ready too.`
          : `${friend} is here. Press Ready to fight: it can start at any moment then.`;
  return { status, time };
}

const PAGE = `<div class="dialog-top"><div><div class="eyebrow">ONLINE / PLAY A FRIEND</div><h2 id="friend-title" data-part="title" tabindex="-1"></h2></div><button type="button" class="quiet" data-part="close"></button></div>
<p id="friend-status" data-part="status" role="status"></p>
<section data-page="home">
 <form data-part="form" novalidate><label for="friend-code">Your friend’s code</label>
  <div class="friend-row"><input id="friend-code" data-part="field" type="text" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" maxlength="24"><button type="submit" class="primary" data-part="join">Join</button></div>
  <div class="friend-keys" data-part="keys" data-grid role="group" aria-label="Letters and numbers" hidden></div></form>
 <div class="friend-row friend-or"><span>No code yet? Make one for your friend.</span><button type="button" class="quiet" data-part="create">Create a room</button></div>
</section>
<section data-page="room">
 <div class="friend-row friend-share" data-part="share"><strong class="friend-code" data-part="code"></strong><button type="button" class="quiet" data-part="copy">Copy code</button></div>
 <p data-part="time"></p>
 <p data-part="stay">Keep this page open. If nobody is in the room for 2 minutes, it closes and the code stops working.</p>
 <div class="friend-row friend-pick"><img data-part="portrait" alt="" width="56" height="56"><span data-part="you"></span><button type="button" class="quiet" data-part="change">Change fighter</button></div>
 <div class="friend-row friend-actions"><button type="button" class="primary" data-part="ready">Ready</button><button type="button" class="quiet" data-part="leave"></button></div>
</section>
<section data-page="fighters"><div class="friend-fighters" data-part="fighters" data-grid role="group" aria-label="Fighters"></div></section>`;

export function createFriendDialog(dialog: HTMLDialogElement, hooks: FriendHooks) {
  dialog.innerHTML = PAGE;
  dialog.setAttribute('aria-labelledby', 'friend-title');
  const part = <T extends HTMLElement = HTMLElement>(name: string) => dialog.querySelector<T>(`[data-part="${name}"]`)!;
  const button = (name: string) => part<HTMLButtonElement>(name);
  const field = part<HTMLInputElement>('field'), keys = part('keys'), grid = part('fighters');
  let page: 'home' | 'room' | 'fighters' = 'home';
  let room: RoomState | null = null, friendName = '';
  /** The answer to Create or Join is on its way. A new number drops an older answer. */
  let busy: 'create' | 'join' | '' = '', request = 0;
  /** Why the last room or the last try ended, until the next one. */
  let notice = '';
  /** Choosing for a rematch: no room behind it, and the dialog closes afterwards. */
  let onlyFighter: (() => void) | null = null;
  let timer = 0, copied = 0, buttonsNow = '', codeCheck = 0;

  /** Another page: what was meant for the last one must not press this one. */
  function show(next: typeof page, focus: HTMLElement = part('title')) {
    page = next;
    hooks.guard.hold();
    draw();
    dialog.scrollTop = 0;
    focus.focus();
  }
  function draw() {
    if (!dialog.open) return;
    dialog.querySelectorAll<HTMLElement>('[data-page]').forEach(section => { section.hidden = section.dataset.page !== page; });
    button('close').hidden = page === 'room';
    say(button('close'), page === 'fighters' ? 'Back' : 'Close');
    if (page === 'home') {
      say(part('title'), 'Play a friend');
      say(part('status'), busy === 'create' ? 'Making a room…' : busy === 'join' ? 'Looking for the room…' : notice || 'One of you creates a room and sends its code. The other one types it here.');
      button('join').disabled = button('create').disabled = !!busy;
      field.readOnly = !!busy;
      if (hooks.usesPad()) keys.hidden = false;
    } else if (page === 'fighters') say(part('title'), 'Choose your fighter');
    if (room) drawRoom(room);
    else if (page === 'fighters') say(part('status'), 'You fight the rematch as the one you choose.');
    part('status').classList.toggle('friend-notice', page === 'home' && !!notice && !busy);
  }
  function drawRoom(now: RoomState) {
    const { fighter } = hooks.pick(), words = roomWords(now, friendName, Date.now()), alone = now.note.friendAt === null, stood = button('leave').offsetTop;
    if (page === 'room') say(part('title'), now.note.role === 'host' ? 'Your room' : 'Your friend’s room');
    say(part('status'), words.status);
    say(part('time'), words.time);
    part('share').hidden = part('stay').hidden = !alone;
    say(part('code'), now.note.code);
    part('code').setAttribute('aria-label', `Code ${[...now.note.code].join(' ')}`);
    if (!copied) say(button('copy'), 'Copy code');
    say(part('you'), `You fight as ${ROSTER[fighter].name}.${now.note.role === 'friend' ? ' Your friend chose the stage.' : ''}`);
    const portrait = part<HTMLImageElement>('portrait'), source = portraitThumb(fighter);
    if (portrait.getAttribute('src') !== source) portrait.src = source;
    // Once Ready is said the hub may start the fight with this fighter, so there is no change after it.
    button('change').hidden = now.ready;
    button('ready').hidden = now.ready || alone;
    button('ready').disabled = !now.view.inside;
    say(button('leave'), alone && now.note.role === 'host' ? 'Cancel' : 'Leave the room');
    // The buttons change when the friend arrives and when Ready is said, and they move with the length of the words above them.
    // A press meant for the old place must not land on another one.
    const buttons = `${alone} ${now.ready}`;
    if (buttons !== buttonsNow || button('leave').offsetTop !== stood) { buttonsNow = buttons; if (page === 'room') hooks.guard.hold(); }
  }
  /** Only what changed: a status that is written again each second would be read out again. */
  function say(element: HTMLElement, text: string) { if (element.textContent !== text) element.textContent = text; }

  function open(next: typeof page = 'home') {
    if (!dialog.open) dialog.showModal();
    clearInterval(timer);
    timer = window.setInterval(draw, 500);
    show(next, next === 'home' && hooks.usesPad() ? button('create') : undefined);
  }
  function close() {
    request++; busy = ''; notice = ''; onlyFighter = null;
    clearInterval(timer);
    page = 'home';
    keys.hidden = true;
    hooks.guard.hold();
    if (dialog.open) dialog.close();
  }

  /** `fresh`: this page has just made the room or used its code. After a reload nobody knows when this player first came in. */
  function enter(note: RoomNote, fresh: boolean) {
    room = { note, view: { inside: false, other: null }, entered: false, ready: false };
    friendName = '';
    saveRoom(note);
    show('room');
    const mine = room;
    let firstTry = fresh;
    hooks.enter({
      matchId: note.matchId,
      // Once the friend has been in the room, their place is theirs and the code has ended.
      renew: note.role === 'friend' && note.friendAt === null ? () => { firstTry = false; return useCode(note.code); } : undefined,
      onRoom: view => {
        if (room !== mine) return;
        const before = room.view, back = view.inside && !before.inside, arrived = view.other !== null && before.other === null;
        // Only who was in the room all the time knows when the friend came, or that nobody did.
        const unsure = back && note.friendAt === null;
        if (view.other) friendName = view.other;
        room.view = view;
        if (view.inside) room.entered = true;
        if (note.friendAt === null && (note.role === 'friend' ? view.inside : view.other !== null)) friendCame(note, note.role === 'friend' ? !firstTry : back);
        if (unsure && view.other === null) void askAboutCode(mine);
        if (arrived && note.role === 'host') uiSound('ui_match_found');
        draw();
      },
    });
  }
  const useCode = (code: string) => hooks.call('fighter.room_join', { code, sim: SIM_VERSION });
  function friendCame(note: RoomNote, sooner: boolean) { note.friendAt = Date.now(); note.sooner = sooner; saveRoom(note); }
  /**
   * Alone in the room, and not sure why. The code tells: it ends with the friend's arrival, and until then it lets its own
   * maker in. So a host whose code has ended had a visitor while away, and a friend whose code still works is in a room of
   * their own account, with the code typed on a second device.
   */
  async function askAboutCode(mine: RoomState) {
    const { note } = mine, check = ++codeCheck;
    const over = () => room !== mine || check !== codeCheck || mine.view.other !== null || (note.role === 'host' && note.friendAt !== null);
    for (;;) {
      await new Promise(resolve => setTimeout(resolve, CODE_CHECK_MS));
      if (over()) return;
      if (!mine.view.inside) continue;
      const answer = await useCode(note.code);
      if (over()) return;
      if (answer.ok) {
        if (note.role === 'host') return;
        Object.assign(note, { role: 'host', friendAt: null, sooner: true });
        saveRoom(note);
      } else if (answer.error === 'room_not_found') {
        // A code that has run out says nothing about a friend, and its room ends in the same moment.
        if (note.role === 'friend' || Date.now() > note.madeAt + WAIT_S * 1000) return;
        friendCame(note, true);
      } else if (PASSING.includes(answer.error)) continue;
      else return;
      draw();
      return;
    }
  }
  async function ask(kind: 'create' | 'join', code = '') {
    if (busy) return;
    busy = kind; notice = '';
    const mine = ++request;
    draw();
    const answer = await (kind === 'create' ? hooks.call('fighter.room_create', { sim: SIM_VERSION }) : useCode(code));
    if (mine !== request) return;
    busy = '';
    const matchId = answer.ok ? answer.body.matchId : null, made = answer.ok && kind === 'create' ? answer.body.code : code;
    if (!answer.ok || typeof matchId !== 'string' || typeof made !== 'string') { refuse(answer.ok ? 'bad_answer' : answer.error, answer.ok ? null : answer.retryAt); return; }
    field.value = '';
    enter({ matchId, code: made, role: kind === 'create' ? 'host' : 'friend', userId: hooks.userId(), madeAt: Date.now(), friendAt: null, sooner: false, ...hooks.pick() }, true);
    if (kind === 'create') button('copy').focus();
  }
  function refuse(reason: string, retryAt: number | null) {
    notice = roomTextOr(reason, { retryAt });
    uiSound('ui_connection_lost');
    show('home');
  }
  function join() {
    if (busy) return;
    const problem = codeProblem(field.value);
    if (problem) { notice = problem; draw(); field.focus(); return; }
    // The phone keyboard goes away with the focus, and what it covered can be seen.
    part('title').focus();
    void ask('join', plainCode(field.value));
  }
  function leave() {
    room = null;
    forgetRoom();
    hooks.leave();
    if (dialog.open) show('home');
  }
  /** Escape and the controller's B: one step back. Out of a room only from its own button, so that one press too many keeps it. */
  function back() {
    if (hooks.guard.held()) return;
    uiSound('ui_back', { legacy: 'menuBack' });
    if (page === 'fighters') backFromFighters();
    else if (page === 'home') close();
    else if (document.activeElement === button('leave')) leave();
    else button('leave').focus();
  }
  function backFromFighters() {
    const done = onlyFighter;
    if (!done) { show('room', button('change')); return; }
    close();
    done();
  }

  async function copy() {
    const code = room?.note.code ?? '';
    let done = false;
    try { await navigator.clipboard.writeText(code); done = true; } catch { done = copyByHand(code); }
    clearTimeout(copied);
    say(button('copy'), done ? 'Copied' : 'Copy it by hand');
    copied = window.setTimeout(() => { copied = 0; draw(); }, 2500);
  }
  /** For a browser that keeps its clipboard from the page. */
  function copyByHand(code: string): boolean {
    const spare = document.createElement('textarea'), active = document.activeElement;
    spare.value = code; spare.readOnly = true; spare.className = 'friend-spare';
    dialog.append(spare);
    spare.select();
    let done = false;
    try { done = document.execCommand('copy'); } catch { /* not allowed either */ }
    spare.remove();
    if (active instanceof HTMLElement) active.focus();
    return done;
  }

  function chooseFighter() {
    const mine = hooks.pick().fighter;
    grid.replaceChildren(...PLAYABLE_FIGHTERS.filter(id => hooks.canPlay(id)).sort((a, b) => ROSTER[a].name.localeCompare(ROSTER[b].name, 'en', { sensitivity: 'base', numeric: true })).map(id => {
      const choice = document.createElement('button'), face = document.createElement('img'), name = document.createElement('span');
      choice.type = 'button'; choice.className = 'friend-fighter'; choice.dataset.fighter = id;
      choice.setAttribute('aria-pressed', String(id === mine));
      face.src = portraitThumb(id as FighterId); face.alt = ''; face.loading = 'lazy'; face.decoding = 'async';
      name.textContent = ROSTER[id].name;
      choice.append(face, name);
      choice.onclick = () => {
        uiSound('ui_lock_in');
        hooks.choose(id);
        if (room) { Object.assign(room.note, hooks.pick()); saveRoom(room.note); }
        backFromFighters();
      };
      return choice;
    }));
  }
  function openFighters() {
    chooseFighter();
    if (!dialog.open) open('fighters'); else show('fighters');
    const chosen = grid.querySelector<HTMLElement>('[aria-pressed=true]') ?? grid.querySelector<HTMLElement>('button');
    chosen?.focus();
    chosen?.scrollIntoView({ block: 'nearest' });
  }

  for (const letter of CODE_ALPHABET) {
    const key = document.createElement('button');
    key.type = 'button'; key.textContent = letter;
    key.onclick = () => {
      if (busy || plainCode(field.value).length >= CODE_LENGTH) return;
      field.value = plainCode(field.value) + letter;
      // The last letter leads to Join. The same press must not press it.
      if (field.value.length === CODE_LENGTH) { hooks.guard.hold(); button('join').focus(); }
    };
    keys.append(key);
  }
  const erase = document.createElement('button');
  erase.type = 'button'; erase.textContent = 'Delete'; erase.className = 'friend-erase';
  erase.onclick = () => { if (!busy) field.value = plainCode(field.value).slice(0, -1); };
  keys.append(erase);

  part<HTMLFormElement>('form').onsubmit = event => { event.preventDefault(); join(); };
  // The page's own key handling turns W, A, S and D into arrows and hears Escape: in the field only the arrows that leave it get through.
  field.onkeydown = event => { if (event.key !== 'Escape' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') event.stopPropagation(); };
  field.oninput = () => { if (notice) { notice = ''; draw(); } };
  button('create').onclick = () => void ask('create');
  button('close').onclick = () => (page === 'fighters' ? backFromFighters() : close());
  button('copy').onclick = () => void copy();
  button('change').onclick = openFighters;
  button('leave').onclick = leave;
  button('ready').onclick = () => {
    if (!room || room.ready) return;
    room.ready = true;
    hooks.ready(hooks.pick());
    draw();
    // Its button is gone. The title keeps the focus, so that another press does not leave the room.
    part('title').focus();
  };
  // Not the browser's own Escape: it closes a dialog for good when it is pressed twice.
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation();
    if (!event.repeat) back();
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); back(); });
  // A phone's own Back can close it all the same.
  dialog.addEventListener('close', () => { if (dialog.open || (!room && page === 'home' && !busy)) return; if (room) leave(); close(); });
  // The phone keyboard lies over the page without making it smaller: the dialog keeps to what can be seen.
  const seen = window.visualViewport;
  const fit = () => {
    if (!seen || !dialog.open) return;
    const typing = document.activeElement === field && seen.height < window.innerHeight - 100;
    dialog.classList.toggle('typing', typing);
    dialog.style.setProperty('--seen-top', `${Math.max(0, Math.round(seen.offsetTop))}px`);
    dialog.style.setProperty('--seen-height', `${Math.round(seen.height)}px`);
    if (typing) dialog.scrollTop = 0;
  };
  for (const type of ['resize', 'scroll'] as const) seen?.addEventListener(type, fit);
  field.addEventListener('focus', fit);
  field.addEventListener('blur', fit);

  return {
    /** The menu's own button: the room this page is in, or the way to one. */
    open: () => { onlyFighter = null; open(room ? 'room' : 'home'); },
    /** Back into a room after a reload. */
    resume(note: RoomNote) { open('home'); enter(note, false); },
    /** Another fighter for a rematch. `done` runs when the dialog has closed again. */
    changeFighter(done: () => void) { onlyFighter = done; openFighters(); },
    /** The fight starts: the room has done its work. */
    started() { room = null; forgetRoom(); close(); },
    /** The room is over before a fight, for this reason. */
    ended(reason: string | undefined, seat: number | null = null) {
      const last = room;
      if (!last) return;
      room = null;
      forgetRoom();
      busy = '';
      notice = roomTextOr(reason, { friendCame: last.note.friendAt !== null, role: last.note.role, mine: seat === null ? null : seat === (last.note.role === 'host' ? 0 : 1) });
      uiSound('ui_connection_lost');
      if (dialog.open) show('home'); else open('home');
    },
  };
}
