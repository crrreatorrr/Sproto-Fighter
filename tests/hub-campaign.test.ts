import {describe,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {STORY_ENCOUNTERS,STORY_SAVE_KEY,createStoryProgress} from '../src/storyProgress';
import {BELT_OPPONENT,BELT_WORLD} from '../src/hub/config';
import {planFighterWin} from '../src/hub/report';

// Execute the actual main-loop integration function, with network I/O replaced.
const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
const file=ts.createSourceFile('main.ts',source,ts.ScriptTarget.Latest,true);
const declaration=file.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='reportRound')!;
const code=ts.transpileModule(declaration.getText(file),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
/** A new bout: restart() clears roundReported, then the bout ends. */
const BOUT='roundReported=false;reportRound()';
describe('expanded campaign hub reporting',()=>{
 it('awards the Belt event for the first story fight only, without waiting for the chapter',()=>{
  const belt=STORY_ENCOUNTERS.find(e=>e.opponent===BELT_OPPONENT)!;
  expect(belt).toBe(STORY_ENCOUNTERS[0]);
  // The first fight and the one after it, on a new save.
  const firstChapter=STORY_ENCOUNTERS.filter(e=>e.chapter===belt.chapter&&e.index<=belt.index+1);
  const saved=new Map([[STORY_SAVE_KEY,JSON.stringify({version:3,cleared:STORY_ENCOUNTERS.slice(0,firstChapter[0].index).map(e=>e.id),unlocked:[]})]]);
  const progress=createStoryProgress({getItem:(key:string)=>saved.get(key)??null,setItem:(key:string,value:string)=>{saved.set(key,value);}}),onRoundEnd=vi.fn();
  expect(firstChapter.length).toBeGreaterThan(1);
  let active=firstChapter[0];
  const context={hubLink:{then:(use:(link:unknown)=>unknown)=>use({onRoundEnd})},roundReported:false,state:{winner:0,fighters:[{id:'highsproto'},{id:BELT_OPPONENT}]},mode:'cpu',chosen:'highsproto',matchGodMode:false,godModeChanges:[],matchCpuSkill:3,matchFirstClear:true,
   story:{snapshot:()=>({encounter:active,active:active.stage,wave:active.opponents.length-1})},
   storyProgress:progress,STORY_ENCOUNTERS,BELT_OPPONENT,BELT_WORLD,selection:{getSetup:()=>({stage:'ranch'})},hubToast(){}};
  vm.createContext(context);vm.runInContext(code,context);
  for(const encounter of firstChapter){
   active=encounter;context.state.fighters[1].id=encounter.opponents.at(-1)!;expect(progress.begin(encounter.index)).toBe(true);
   for(let wave=0;wave<encounter.opponents.length;wave++)expect(progress.win(encounter.index,wave)).toBe(true);
   vm.runInContext(BOUT,context);
   const win=onRoundEnd.mock.lastCall![0];
   expect(win.storyWorld).toBe(encounter===belt?1:null);
   expect(win.storyRival).toBe(encounter.opponents.at(-1));expect(win.chapter).toBe(belt.chapter);expect(win.skill).toBe(3);expect(win.firstClear).toBe(true);
   expect(planFighterWin({...win,matchId:encounter.id}).map(call=>call.eventId)).toEqual(encounter===belt?['fighter.story_level_complete']:[]);
  }
  // A save from before the Belt moved here gets it by replaying the fight.
  active=belt;context.state.fighters[1].id=BELT_OPPONENT;context.matchFirstClear=false;vm.runInContext(BOUT,context);
  expect(planFighterWin({...onRoundEnd.mock.lastCall![0],matchId:'replay'}).map(call=>call.eventId)).toEqual(['fighter.story_level_complete']);
  context.matchGodMode=true;vm.runInContext(BOUT,context);
  expect(onRoundEnd.mock.lastCall?.[0].assisted).toBe(true);
  // Reported at the KO save, then again at the result screen: one report per bout.
  const count=onRoundEnd.mock.calls.length;vm.runInContext('reportRound()',context);
  expect(onRoundEnd).toHaveBeenCalledTimes(count);
 });
 it('does not report a Belt event for a loss, draw, assisted win, or free play',()=>{
  const onRoundEnd=vi.fn(),encounter=STORY_ENCOUNTERS.find(e=>e.opponent===BELT_OPPONENT)!;
  const context={hubLink:{then:(use:(link:unknown)=>unknown)=>use({onRoundEnd})},roundReported:false,state:{winner:0 as number|null,fighters:[{id:'highsproto'},{id:BELT_OPPONENT}]},mode:'cpu',chosen:'highsproto',matchGodMode:false,godModeChanges:[] as {enabled:boolean}[],matchCpuSkill:4,matchFirstClear:false,
   story:{snapshot:()=>({encounter:encounter as typeof encounter|null,active:encounter.stage,wave:0})},
   BELT_OPPONENT,BELT_WORLD,selection:{getSetup:()=>({stage:'ranch'})},hubToast(){}};
  vm.createContext(context);vm.runInContext(code,context);
  const events=()=>{
   vm.runInContext(BOUT,context);
   return planFighterWin({...onRoundEnd.mock.lastCall![0],matchId:'first'}).filter(call=>call.kind==='event');
  };
  for(const winner of [1,2]){context.state.winner=winner;expect(events()).toEqual([]);}
  context.state.winner=0;context.matchGodMode=true;expect(events()).toEqual([]);
  context.matchGodMode=false;context.godModeChanges=[{enabled:true}];expect(events()).toEqual([]);
  context.godModeChanges=[];context.story.snapshot=()=>({encounter:null,active:encounter.stage,wave:0});expect(events()).toEqual([]);
  context.state.winner=null;const count=onRoundEnd.mock.calls.length;vm.runInContext(BOUT,context);expect(onRoundEnd).toHaveBeenCalledTimes(count);
 });
 it('reports each story boss of a gauntlet as it falls, and never a free-play win over the same fighter',()=>{
  const onRoundEnd=vi.fn(),finale=STORY_ENCOUNTERS.find(e=>e.gauntlet==='final')!;
  expect(finale.opponents).toEqual(['vela','vaudream']);
  const context={hubLink:{then:(use:(link:unknown)=>unknown)=>use({onRoundEnd})},roundReported:false,state:{winner:0,fighters:[{id:'highsproto'},{id:'vela'}]},mode:'cpu',chosen:'highsproto',matchGodMode:false,godModeChanges:[],matchCpuSkill:10,matchFirstClear:true,
   story:{snapshot:()=>({encounter:finale as typeof finale|null,active:finale.stage,wave:1})},
   BELT_OPPONENT,BELT_WORLD,selection:{getSetup:()=>({stage:'ranch'})},hubToast(){}};
  vm.createContext(context);vm.runInContext(code,context);
  const sent=()=>{vm.runInContext(BOUT,context);return planFighterWin({...onRoundEnd.mock.lastCall![0],matchId:'m'}).map(call=>call.data.boss);};
  expect(sent()).toEqual(['vela']);
  context.state.fighters[1].id='vaudream';expect(sent()).toEqual(['vaudream']);
  context.story.snapshot=()=>({encounter:null,active:finale.stage,wave:0});expect(sent()).toEqual([]);
 });
});
