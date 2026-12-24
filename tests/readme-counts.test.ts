// The README states registry counts. They went stale before (A-4, C12, E17), so each one is compared here.
import {BELT_OPPONENT} from '../src/hub/config';
import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {PLAYABLE_FIGHTERS,ROSTER} from '../src/core';
import {STORY_FINAL_SKILL,STORY_ROUTE_END,STORY_START_SKILL,storyBossEncounter,storyDifficulty} from '../src/difficulty';
import {RELIC_FIGHTERS} from '../src/hub/roster';
import {STAGES} from '../src/stage';
import {STAGE_ZONES,stagesInZone} from '../src/stageGroups';
import {STORY_LOCATIONS,storyLocationForEncounter} from '../src/stageVariants';
import {cutscenes} from '../src/storyCutsceneCatalog';
import {BONUS_RECRUIT_EVERY,CAMPAIGN_RECRUITS,STORY_ENCOUNTERS,STORY_OPPONENTS,createStoryProgress} from '../src/storyProgress';

const file=(path:string)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const readme=file('README.md').replace(/\s+/g,' ');
/** Every number the pattern's first group finds. A sentence that was reworded away fails instead of passing unseen. */
const stated=(pattern:RegExp)=>{const found=[...readme.matchAll(pattern)].map(m=>Number(m[1]));expect(found.length,String(pattern)).toBeGreaterThan(0);return found;};
const allBe=(pattern:RegExp,count:number)=>{for(const n of stated(pattern))expect(n,String(pattern)).toBe(count);};

describe('README counts match the registries',()=>{
 it('fighters, stages and zones',()=>{
  allBe(/\b(\d+) (?:installed|registered) fighters/g,PLAYABLE_FIGHTERS.length);
  allBe(/\b(\d+) (?:selectable arenas|installed backgrounds)/g,STAGES.length);
  expect(STAGE_ZONES).toHaveLength(8);expect(readme).toContain('installed backgrounds** into eight zones');
  const ranch=stagesInZone('ranch').length;
  allBe(/The Ranch now has (\d+) stage choices/g,ranch);
  allBe(/original arena plus (\d+) variations/g,ranch-1);
 });
 it('campaign size, scenery and cutscenes',()=>{
  allBe(/\b(\d+) distinct rivals/g,STORY_OPPONENTS.length);
  allBe(/\b(\d+)(?: |-)encounters?\b(?! markers)(?= ?\*\*| route)/g,STORY_ENCOUNTERS.length);
  allBe(/All (\d+) encounter markers/g,STORY_ENCOUNTERS.length);
  allBe(/one marker for each of the (\d+) encounters/g,STORY_ENCOUNTERS.length);
  const used=new Set(STORY_ENCOUNTERS.flatMap(e=>e.opponents.map((_,bout)=>storyLocationForEncounter(e,STORY_ENCOUNTERS,bout)?.id)));
  allBe(/route uses (\d+) of \d+ story locations/g,used.size);
  allBe(/route uses \d+ of (\d+) story locations/g,STORY_LOCATIONS.length);
  const unused=STORY_LOCATIONS.filter(location=>!used.has(location.id));
  allBe(/The other (\d+) are Verse scenes/g,unused.length);
  expect(new Set(unused.map(location=>location.stage))).toEqual(new Set(['verse']));
  allBe(/The Hatchery chapter has (\d+) encounters/g,STORY_ENCOUNTERS.filter(e=>e.stage==='hatchery').length);
  allBe(/\b(\d+) illustrated cutscenes/g,Object.keys(cutscenes).length);
  const supplied=STORY_ENCOUNTERS.filter(e=>CAMPAIGN_RECRUITS.includes(e.opponent));
  expect(readme).toContain(`Defeat each in the Bar chapter (encounters ${supplied[0].index+1} to ${supplied.at(-1)!.index+1})`);
  expect(new Set(supplied.map(e=>e.stage))).toEqual(new Set(['bar']));
  allBe(/first story fight \(Yannix, encounter (\d+)/g,STORY_ENCOUNTERS.findIndex(e=>e.opponent===BELT_OPPONENT)+1);
 });
 it('CPU skills on the route',()=>{
  const skill=(e:typeof STORY_ENCOUNTERS[number])=>storyDifficulty(e,STORY_ENCOUNTERS);
  const bosses=STORY_ENCOUNTERS.slice(0,-1).filter(e=>storyBossEncounter(e,STORY_ENCOUNTERS)).map(skill);
  const regular=STORY_ENCOUNTERS.filter(e=>!storyBossEncounter(e,STORY_ENCOUNTERS)).map(skill);
  expect([Math.min(...regular),Math.max(...regular)]).toEqual([STORY_START_SKILL,STORY_ROUTE_END]);
  allBe(/first rival plays at CPU skill ([\d.]+)/g,STORY_START_SKILL);
  allBe(/regular fights rise to (\d+\.\d+)/g,STORY_ROUTE_END);
  allBe(/calibrated skill, from (\d+\.\d+) to/g,Number(Math.min(...bosses).toFixed(1)));
  allBe(/calibrated skill, from \d+\.\d+ to (\d+\.\d+)/g,Number(Math.max(...bosses).toFixed(1)));
  allBe(/finale plays at (\d+\.\d+)/g,STORY_FINAL_SKILL);
 });
 it('bonus recruits on a campaign played in order',()=>{
  expect(BONUS_RECRUIT_EVERY).toBe(3);expect(readme).toContain('Every third cleared encounter also recruits');
  const progress=createStoryProgress(undefined);let count=0,last=0;
  for(const encounter of STORY_ENCOUNTERS){
   progress.begin(encounter.index);encounter.opponents.forEach((_,wave)=>progress.win(encounter.index,wave));
   if(progress.lastBonus()){count++;last=encounter.index+1;}
  }
  allBe(/gives (\d+) bonus recruits/g,count);
  allBe(/bonus recruits, the last with encounter (\d+)/g,last);
 });
 it('Relic fighters, the SDK version and the slow checks',()=>{
  expect(readme).toContain(`Archmage's Crown (Sproto Duel) | ${ROSTER[RELIC_FIGHTERS.tinubu_crown].name} |`);
  expect(readme).toContain(`\`@metaverse/hub-sdk\` ${JSON.parse(file('vendor/hub-sdk/package.json')).version} `);
  const slow=/const SLOW = new Set\(\[([^\]]*)\]/.exec(file('scripts/run-all.mjs'))![1].split(',').length;
  expect(slow).toBe(4);
  expect(readme).toContain('without the four slow roster-wide audits');
  expect(file('AGENTS.md')).toContain('adds the four slow roster-wide audits');
 });
});
