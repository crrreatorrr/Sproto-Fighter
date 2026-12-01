// Pulls the approved story script into src/storyDialogueData.ts.
// Source is the writer document; this does not invent lines.
import {readFileSync, writeFileSync} from 'node:fs';

const source = process.argv[2] ?? '/home/ubuntu/.cursor/projects/agent-repos-Sproto-Fighter/uploads/sproto-fighter_03c5.md';
const raw = readFileSync(source, 'utf8');
const lines = raw.split(/\n/);

const quoteLine = /^- \*\*(.+?)\*\*(?: \*\((.+?)\)\*)?\s*:\s*"(.*)"\s*$/;
const boldQuote = /^\*\*(.+?):\*\*\s*"(.*)"\s*$|^\*\*(.+?)\*\*:\s*"(.*)"\s*$/;
const onScreen = /^\*\*ON SCREEN:\*\*\s*(.+?)\s*$/;
const encounterId = /`(story-(?:v1-[a-z0-9_-]+|v3-gauntlet-[a-z0-9_+\-]+))`/;
const pickup = /Pickup(?: \([^)]*\))?:\s*([^*]+)/i;

function emptyBout(label) {
  return {
    label,
    preFight: [],
    exchange: [],
    barks: [],
    win: null,
    lose: null,
    loseP1: null,
    after: [],
    onScreen: [],
    pickups: [],
    dave: [],
  };
}

function readBold(line) {
  const match = boldQuote.exec(line);
  if (!match) return null;
  return {label: (match[1] ?? match[3]).trim(), text: match[2] ?? match[4]};
}

function spoken(speaker, text, aside) {
  const line = {speaker: speaker.trim(), text: text.trim()};
  if (aside) line.aside = aside.trim();
  return line;
}

function addPickup(bout, text) {
  const clipped = text.split('.')[0];
  for (const part of clipped.split(/\s*(?:\/|,| and )\s*/)) {
    const name = part.replace(/[.]+$/, '').trim();
    if (name && name.length < 48 && !bout.pickups.includes(name)) bout.pickups.push(name);
  }
}

function classifyBold(label) {
  const lower = label.toLowerCase();
  if (lower.startsWith('on screen')) return 'onscreen';
  if (lower.startsWith('win quote')) return 'win';
  if (lower.startsWith('lose quote') && /high sproto|fat head dave/.test(lower)) return 'loseP1';
  if (lower.startsWith('lose quote')) return 'lose';
  if (lower.startsWith('pre-fight') || lower.startsWith('versus card') || lower.startsWith('controlled intro') || lower.startsWith('opening')) return 'pre';
  if (lower.startsWith('exchange')) return 'exchange';
  if (lower.startsWith('in-fight')) return 'barks';
  if (lower.startsWith('aftermath') || lower.startsWith('after bout') || lower.startsWith('after (')) return 'after';
  if (lower.startsWith('branch')) return 'dave';
  if (lower.startsWith('return')) return 'return';
  return null;
}

const encounters = [];
const beats = [];
const proposed = [];
const pools = {
  controlledIntro: [],
  chapterIntro: {},
  highPre: [],
  highWin: [],
  freedWin: [],
  duoFreed: '',
  grippedLose: [],
  chapterLose: {},
  highLose: [],
  davePre: [],
  daveWin: [],
  daveLose: [],
};

let section = null; // encounter | beat | proposed | pools
let current = null;
let bout = null;
let mode = 'other';
let poolMode = null;
let chapterColor = null;
let proposedBanner = false;

function startEncounter(title, id) {
  current = {id, title, bouts: [emptyBout('')]};
  bout = current.bouts[0];
  encounters.push(current);
  section = 'encounter';
  mode = 'other';
}

function startBeat(id, title) {
  current = {id, title, lines: [], returnLines: [], onScreen: [], dave: []};
  beats.push(current);
  section = 'beat';
  mode = 'lines';
  bout = null;
}

function startProposed(id, title) {
  current = {id, title, lines: [], onScreen: [], dave: [], returnLines: []};
  proposed.push(current);
  section = 'proposed';
  mode = 'lines';
  bout = null;
}

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (line.startsWith('# Proposed quests') || line.includes('id="proposed-banner"')) {
    proposedBanner = true;
    section = null;
    continue;
  }
  if (/^#{1,2} Notes, gaps/.test(line)) break;

  const heading = /^(#{2,3}) (.+)$/.exec(line);
  if (heading) {
    const level = heading[1].length;
    const title = heading[2].replace(/\{#.*$/, '').trim();
    const idMatch = encounterId.exec(title);
    if (!(section === 'pools' && level === 3)) {
      if (idMatch && !proposedBanner) {
        startEncounter(title, idMatch[1]);
        continue;
      }
      if (level === 3 && /^Bout \d/.test(title) && section === 'encounter' && current) {
        bout = emptyBout(title);
        current.bouts.push(bout);
        mode = 'other';
        continue;
      }
      if (proposedBanner && level === 2) {
        const slug = /^([SXH]-?\d+|P-\d+)/i.exec(title);
        startProposed(slug ? slug[1].toUpperCase() : title.slice(0, 40), title);
        continue;
      }
      if (!proposedBanner && level === 2) {
        const beatId = beatIdFor(title);
        if (beatId) {
          startBeat(beatId, title);
          continue;
        }
        if (title.startsWith('Shared pools')) {
          section = 'pools';
          poolMode = null;
          chapterColor = null;
          current = null;
          continue;
        }
      }
      continue;
    }
  }

  if (section === 'pools') {
    const sub = /^### (.+)/.exec(line);
    if (sub) {
      const name = sub[1].toLowerCase();
      chapterColor = null;
      if (name.startsWith('controlled intro')) poolMode = 'controlledIntro';
      else if (name.startsWith('high sproto pre-fight')) poolMode = 'highPre';
      else if (name.startsWith('win quotes — high')) poolMode = 'highWin';
      else if (name.startsWith('win quotes — freed')) poolMode = 'freedWin';
      else if (name.startsWith('lose quotes — controlled')) poolMode = 'grippedLose';
      else if (name.startsWith('lose quotes — high')) poolMode = 'highLose';
      else if (name.startsWith('fat head dave as p1')) poolMode = 'dave';
      else poolMode = null;
      continue;
    }
    const color = /^\*\*([A-Za-z0-9 ()]+):\*\*\s*(.*)$/.exec(line);
    if (color && (poolMode === 'controlledIntro' || poolMode === 'grippedLose')) {
      chapterColor = color[1].replace(/\s*\(optional.*\)/, '').trim();
      const rest = color[2];
      if (rest) pushPoolQuotes(rest);
      continue;
    }
    if (poolMode === 'dave' || poolMode === 'davePre' || poolMode === 'daveWin' || poolMode === 'daveLose') {
      const daveHead = /^\*\*(Pre-fight|Win|Lose):\*\*\s*(.*)$/.exec(line);
      if (daveHead) {
        poolMode = daveHead[1] === 'Pre-fight' ? 'davePre' : daveHead[1] === 'Win' ? 'daveWin' : 'daveLose';
        pushPoolQuotes(daveHead[2]);
        continue;
      }
    }
    const bullet = /^- "(.+)"\s*$/.exec(line);
    if (bullet && poolMode && poolMode !== 'dave') {
      pushPoolText(bullet[1]);
      continue;
    }
    const colorBullet = /^- \*\*([^*]+):\*\*\s*(.+)$/.exec(line);
    if (colorBullet && (poolMode === 'controlledIntro' || poolMode === 'grippedLose' || poolMode === 'davePre' || poolMode === 'daveWin' || poolMode === 'daveLose')) {
      chapterColor = colorBullet[1].replace(/\s*\(optional.*\)/i, '').trim();
      pushPoolQuotes(colorBullet[2]);
      chapterColor = null;
      continue;
    }
    const numbered = /^\d+\. "(.+)"\s*$/.exec(line);
    if (numbered && poolMode === 'freedWin') {
      pools.freedWin.push(numbered[1]);
      continue;
    }
    const duo = /^\*\*Duo freed fallback:\*\*\s*"(.+)"\s*$/.exec(line);
    if (duo) pools.duoFreed = duo[1];
    continue;
  }

  if (section === 'encounter' && bout) {
    const bold = readBold(line);
    if (bold) {
      const kind = classifyBold(bold.label);
      const text = bold.text;
      if (kind === 'win') bout.win = spoken(speakerFrom(bold.label, current.title), text);
      else if (kind === 'lose') bout.lose = spoken(speakerFrom(bold.label, current.title), text);
      else if (kind === 'loseP1') bout.loseP1 = spoken(/fat head/i.test(bold.label) ? 'Fat Head Dave' : 'High Sproto', text);
      else if (kind) mode = kind;
      continue;
    }
    const screen = onScreen.exec(line);
    if (screen) {
      bout.onScreen.push(screen[1].trim());
      continue;
    }
    const header = /^\*\*([^*]+)\*\*\s*$/.exec(line);
    if (header) {
      const kind = classifyBold(header[1]);
      if (kind) mode = kind;
      continue;
    }
    const got = quoteLine.exec(line);
    if (got) {
      const item = spoken(got[1], got[3], got[2]);
      if (mode === 'dave') bout.dave.push(item);
      else if (mode === 'pre') bout.preFight.push(item);
      else if (mode === 'exchange') bout.exchange.push(item);
      else if (mode === 'barks') bout.barks.push(item);
      else if (mode === 'after') bout.after.push(item);
      else if (mode === 'return') bout.after.push(item);
      continue;
    }
    const found = pickup.exec(line);
    if (found) addPickup(bout, found[1]);
    continue;
  }

  if ((section === 'beat' || section === 'proposed') && current) {
    const screen = onScreen.exec(line);
    if (screen) {
      current.onScreen.push(screen[1].trim());
      continue;
    }
    const header = /^\*\*([^*]+)\*\*\s*$/.exec(line);
    if (header) {
      const kind = classifyBold(header[1]);
      if (kind === 'dave') mode = 'dave';
      else if (kind === 'return') mode = 'return';
      else if (kind === 'lines' || kind === 'pre' || kind === 'after' || kind === 'exchange') mode = 'lines';
      continue;
    }
    const bold = readBold(line);
    if (bold) {
      const kind = classifyBold(bold.label);
      if (kind === 'win' || kind === 'lose' || kind === 'loseP1') {
        const item = spoken(speakerFrom(bold.label, current.title), bold.text);
        if (mode === 'dave') current.dave.push(item);
        else if (mode === 'return') current.returnLines.push(item);
        else current.lines.push(item);
      }
      continue;
    }
    const got = quoteLine.exec(line);
    if (got) {
      const item = spoken(got[1], got[3], got[2]);
      if (mode === 'dave') current.dave.push(item);
      else if (mode === 'return') current.returnLines.push(item);
      else current.lines.push(item);
      continue;
    }
    const found = pickup.exec(line);
    if (found && section === 'beat') {
      current.pickups ??= [];
      addPickup(current, found[1]);
    }
  }
}

function pushPoolText(text) {
  if (chapterColor && (poolMode === 'controlledIntro' || poolMode === 'grippedLose')) {
    const bucket = poolMode === 'controlledIntro' ? pools.chapterIntro : pools.chapterLose;
    bucket[chapterColor] ??= [];
    for (const part of splitSlashes(text)) bucket[chapterColor].push(part);
    return;
  }
  if (poolMode === 'davePre' || poolMode === 'daveWin' || poolMode === 'daveLose') {
    for (const part of splitSlashes(text)) pools[poolMode].push(part);
    return;
  }
  if (poolMode && Array.isArray(pools[poolMode])) pools[poolMode].push(text);
}

function pushPoolQuotes(rest) {
  const found = [...rest.matchAll(/"([^"]+)"/g)].map(m => m[1]);
  for (const text of found) pushPoolText(text);
}

function splitSlashes(text) {
  if (text.includes('"')) return [...text.matchAll(/"([^"]+)"/g)].map(m => m[1]);
  return [text];
}

function speakerFrom(label, title) {
  const named = /(?:Win quote|Lose quote)\s*[—-]\s*([^:(]+)/i.exec(label);
  if (named) return named[1].trim();
  const fromTitle = /—\s*([^(`]+?)(?:\s*\(|\s*—|$)/.exec(title);
  return fromTitle ? fromTitle[1].trim() : 'Rival';
}

function beatIdFor(title) {
  const map = [
    [/Opening —/, 'opening'],
    [/Journey \/ Story route/, 'journey'],
    [/Free-play levels/, 'free-play'],
    [/CPU sparring/, 'cpu'],
    [/Practice \(dummy/, 'practice'],
    [/Local versus/, 'versus'],
    [/God Mode \(earned\)/, 'god-mode'],
    [/Return to hub/, 'return-hub'],
    [/Ch 1 clear/, 'clear:trenches'],
    [/Ch 2 arrival/, 'arrival:circuit'],
    [/Ch 2 clear/, 'clear:circuit'],
    [/Ch 3 arrival/, 'arrival:yacht'],
    [/Ch 3 clear/, 'clear:yacht'],
    [/Ch 4 arrival/, 'arrival:ranch'],
    [/Ch 4 clear/, 'clear:ranch'],
    [/Ch 5 arrival/, 'arrival:throne'],
    [/Ch 5 clear/, 'clear:throne'],
    [/Ch 6 arrival/, 'arrival:bar'],
    [/Ch 6 clear/, 'clear:bar'],
    [/Ch 7 arrival/, 'arrival:hatchery'],
    [/Ch 7 clear/, 'clear:hatchery'],
    [/Ch 8 arrival/, 'arrival:verse'],
    [/Ending —/, 'ending'],
    [/Hub unlock — Yelnacio/, 'hub:captain'],
    [/Hub unlock — Error 333/, 'hub:sproto1870'],
  ];
  for (const [pattern, id] of map) if (pattern.test(title)) return id;
  return null;
}

// Drop the empty leading bout when a gauntlet only filled later bouts.
for (const encounter of encounters) {
  if (encounter.bouts.length > 1 && !encounter.bouts[0].label && isEmpty(encounter.bouts[0])) encounter.bouts.shift();
  for (const item of encounter.bouts) if (!item.win && item.after[0]) {
    /* keep aftermath even when the win quote was parsed into after by a loose header */
  }
}

function isEmpty(item) {
  return !item.preFight.length && !item.exchange.length && !item.barks.length && !item.win && !item.lose && !item.after.length && !item.dave.length;
}

const data = {pools, encounters, beats, proposed};
const missing = encounters.filter(e => e.bouts.some(b => !b.preFight.length || !b.win || !b.lose));
const summary = {
  encounters: encounters.length,
  bouts: encounters.reduce((n, e) => n + e.bouts.length, 0),
  beats: beats.map(b => ({id: b.id, lines: b.lines.length, ret: b.returnLines.length, dave: b.dave.length, screen: b.onScreen.length})),
  proposed: proposed.length,
  thin: missing.map(e => e.id),
  pools: Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v === 'string' ? v.length : Object.keys(v).length])),
};
console.log(JSON.stringify(summary, null, 2));

const body = `// Generated from the approved Sproto Fighter dialogue document. Do not hand-edit.
import type {StoryDialogueData} from './storyDialogueTypes';

export const storyDialogueData: StoryDialogueData = ${JSON.stringify(data)};
`;
writeFileSync(new URL('../src/storyDialogueData.ts', import.meta.url), body);
