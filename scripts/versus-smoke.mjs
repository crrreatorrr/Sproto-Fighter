// Real versus component and main boundaries with a minimal DOM; browser layout
// and motion are verified separately. No save, controller hardware or art claim.
import { bundledCore } from './lib/load.mjs';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const cu=url(bundledCore()),core=await import(cu),events=await import(url(compile(read('animationEvents.ts'))));
const pu=url(compile(read('portraits.ts')));
const {portraitLarge}=await import(pu);
const gu=url(compile(read('gamepad.ts'))),gamepad=await import(gu);
const localInput=await import(url(compile(read('localInput.ts')).replace("from './core'",`from '${cu}'`).replace("from './gamepad'",`from '${gu}'`)));
const {createVersusScreen}=await import(url(compile(read('versusScreen.ts')).replace("from './core'",`from '${cu}'`).replace("from './portraits'",`from '${pu}'`).replace("from './uiSounds'",`from '${url(compile(read('uiSounds.ts')))}'`)));
const VERSUS_FRAMES=600; // Simulate ten seconds: confirmation must never time out.
const {createFightCountdown,COUNTDOWN_FRAMES,FIGHT_CUE_FRAMES}=await import(url(compile(read('fightCountdown.ts'))));
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.hidden=false;this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,on)=>on?this.classes.add(x):this.classes.delete(x)};}
 append(...els){this.children.push(...els);}setAttribute(k,v){this.attributes[k]=v;}focus(){document.activeElement=this;}
}
globalThis.document={createElement:tag=>new Element(tag)};
let checks=0;const check=(name,fn)=>{fn();checks++;console.log('PASS:',name);};
// Explicit ambient main state for hooks extracted into their own VM context.
// Who a controller drives in local versus is tested in tests/touch-step.test.ts; here each has its usual player.
const padScope={padOwner:{see(){}},padsSwapped:()=>false,touchPlaysP1:()=>false,hasPadP1:false};
const optionalMainState=()=>({bootArtReady:true,leaveGeneration:0,training:null,depthRoundStarts:[],matchDepthOptions:null,cpuSkill:4});
function ui(done=()=>{}){const host=new Element('div'),screen=createVersusScreen(host,done),root=host.children[0],lineup=root.children[1];return {screen,root,cards:[lineup.children[0],lineup.children[2]],button:root.children[2]};}
check('all installed portraits exist and all ordered matchups preserve exact selector names, original images and pair identity',()=>{
 const t=ui();for(const id of core.PLAYABLE_FIGHTERS)assert.ok(existsSync(new URL('../public'+portraitLarge(id),import.meta.url)),id+' versus portrait exists');
 for(const a of core.PLAYABLE_FIGHTERS)for(const b of core.PLAYABLE_FIGHTERS){
  t.screen.show(a,b);assert.ok(t.screen.isOpen);
  [a,b].forEach((id,index)=>{const card=t.cards[index];assert.equal(card.attributes['data-fighter'],id);assert.equal(card.children[1].src,portraitLarge(id));assert.equal(card.children[2].children[0].textContent,core.ROSTER[id].name);assert.equal(card.classes.has('is-paired'),core.isPairedFighter(id));});
 }
});
check('preview waits indefinitely; explicit confirmation is idempotent across matchups and missing images',()=>{
 let finishes=0;const t=ui(()=>finishes++);t.screen.show('guest08','guest09');
 for(let n=0;n<VERSUS_FRAMES-1;n++)assert.ok(t.screen.advance());assert.equal(finishes,0);
 assert.ok(t.screen.advance());assert.equal(finishes,0);assert.ok(t.screen.isOpen);t.screen.skip();assert.equal(finishes,1);assert.equal(t.screen.advance(),false);
 t.screen.show('solanadelray','realityarchitect');t.cards[0].children[1].onerror();assert.ok(t.cards[0].classes.has('portrait-unavailable'));assert.ok(t.screen.isOpen);
 t.button.onclick();assert.equal(finishes,2);t.screen.skip();assert.equal(finishes,2);
 t.screen.show('guest08','guest09');assert.equal(t.cards[0].children[1].hidden,false);t.screen.hide();assert.equal(finishes,2);
});
check('pause suspends previews and countdowns without losing their phase or hiding pause controls',()=>{
 let finishes=0;const t=ui(()=>finishes++);t.screen.show('guest08','guest09');t.screen.suspend(true);
 for(let n=0;n<VERSUS_FRAMES+10;n++)assert.equal(t.screen.advance(),true);
 t.screen.skip();assert.equal(finishes,0);assert.equal(t.root.attributes['aria-hidden'],'true');
 t.screen.suspend(false);assert.equal(t.root.attributes['aria-hidden'],'false');t.screen.skip();assert.equal(finishes,1);
 const host=new Element('div'),timer=createFightCountdown(host);timer.show();for(let n=0;n<60;n++)timer.advance();
 timer.suspend(true);for(let n=0;n<COUNTDOWN_FRAMES;n++)assert.equal(timer.advance(),true);
 assert.equal(host.children[0].children[0].textContent,'2');timer.suspend(false);for(let n=0;n<60;n++)timer.advance();assert.equal(host.children[0].children[0].textContent,'1');
});
const main=ts.createSourceFile('main.ts',read('main.ts'),ts.ScriptTarget.Latest,true);
const fn=name=>main.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(main);
check('actual keyboard accepts a fresh Enter only, rejecting Space, combat keys and repeat',()=>{
 let handler;const {screen}=ui();const c={...optionalMainState(),storyBoss:null,storyBossArt:null,bossStarts:[],godModeChanges:[],storyAnimation:{active:null,reset(){},clear(){},start(){return false;},replaceDefeat:false},online:null,window:{addEventListener(type,fn){handler=fn;}},story:{isOpen:false},dialog:{open:false},selection:{isOpen:false},running:true,blockedKeys:new Set(),versus:screen,menuKeyDirection:localInput.menuKeyDirection};
 vm.createContext(c);const registration=main.statements.find(n=>ts.isExpressionStatement(n)&&n.getText(main).startsWith("window.addEventListener('keydown'"));vm.runInContext(compile(registration.getText(main)),c);
 screen.show('guest08','guest09');for(const [code,repeat] of [['Space',false],['KeyA',false],['Enter',true]]){let prevented=false;handler({code,repeat,preventDefault(){prevented=true;}});assert.ok(prevented);assert.ok(screen.isOpen);}
 handler({code:'Enter',repeat:false,preventDefault(){}});assert.equal(screen.isOpen,false);assert.ok(c.blockedKeys.has('Enter'));
});
function combatFixture(){
 const c={...optionalMainState(),storyBoss:null,storyBossArt:null,bossStarts:[],godModeChanges:[],storyAnimation:{active:null,advanceBossReveal(){},reset(){},clear(){},start(){return false;},replaceDefeat:false},online:null,matchCpuSkill:4,matchDifficultyAssist:false,...core,...events,countdown:{advance:()=>false},state:core.createState('highsproto','dummy','vela'),mode:'dummy',presentation:events.createRoundPresentation(),frames:[],held:new Set(),queued:0,padNeedsRelease:false,qaPanel:null,qaRecord(){},playRetainCallout(){},qaStopAtOutro(){},story:{finishMatch(){},onRoundEnd:()=>false},showOverlay(){}};
 const t=ui(()=>{c.held.clear();c.queued=0;c.padNeedsRelease=true;});c.versus=t.screen;vm.createContext(c);vm.runInContext(compile(fn('advanceRoundFrame')),c);return {c,...t};
}
check('actual main freezes combat, CPU, replay and entrance clock during versus, then retains the full entrance',()=>{
 const {c,screen}=combatFixture();screen.show('highsproto','vela');const before=JSON.stringify(c.state);
 for(let n=0;n<VERSUS_FRAMES;n++)c.advanceRoundFrame(core.A.light|core.A.right);
 assert.equal(JSON.stringify(c.state),before);assert.equal(c.frames.length,0);assert.equal(c.presentation.frame,0);assert.equal(c.padNeedsRelease,false);assert.ok(screen.isOpen);screen.skip();assert.equal(c.padNeedsRelease,true);
 c.advanceRoundFrame(0);assert.equal(c.presentation.frame,1);assert.equal(c.state.frame,0);
 c.advanceRoundFrame(core.A.light);assert.equal(c.state.fighters[0].move.id,'light');assert.equal(c.frames.length,1);
});
check('actual main shows 3/2/1 for one second each, plays entrances without damage, and starts combat on FIGHT',()=>{
 const {c}=combatFixture(),host=new Element('div');c.countdown=createFightCountdown(host);c.countdown.show();
 const word=host.children[0].children[0];assert.equal(word.textContent,'3');
 const state=JSON.stringify(c.state);
 for(let n=1;n<COUNTDOWN_FRAMES;n++){
  c.advanceRoundFrame(core.A.light);assert.equal(c.frames.length,0);assert.equal(JSON.stringify(c.state),state);
  assert.equal(word.textContent,String(3-Math.floor(n/60)));
 }
 assert.equal(c.presentation.phase,'fight','entrance clock completes during countdown');
 c.advanceRoundFrame(core.A.light);assert.equal(word.textContent,'FIGHT!');assert.equal(c.frames.length,1);assert.equal(c.state.fighters[0].move.id,'light');
 for(let n=0;n<FIGHT_CUE_FRAMES;n++)c.advanceRoundFrame(0);assert.equal(c.countdown.isOpen,false);
 c.countdown.show();assert.equal(word.textContent,'3');c.countdown.hide();assert.equal(c.countdown.isOpen,false);
});
check('actual gamepad preview consumes only fresh A, requires neutral after skipping, and never leaks an attack',()=>{
 let current={connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
 const c={...optionalMainState(),storyBoss:null,storyBossArt:null,bossStarts:[],godModeChanges:[],storyAnimation:{active:null,reset(){},clear(){},start(){return false;},replaceDefeat:false},online:null,document:{querySelector:()=>null},...core,...gamepad,padMask:localInput.padMask,padInput:new gamepad.PadInput(),menuRepeat:new gamepad.MenuRepeat(),...padScope,padP2:null,mode:'cpu',noteDevice(){},previousPad2:[],selection:{isOpen:false,pollPad(){}},story:{isOpen:false},dialog:{open:false},running:true,remapping:null,previousPad:[],previousStart:false,padNeedsRelease:false,started:true,presentation:{phase:'intro'},navigator:{getGamepads:()=>[current]},$:()=>({}),padKeys:{light:0},performance:{now:()=>0},start(){throw Error('preview Start leaked');},pause(){throw Error('preview Start paused');}};
 const {screen}=ui(()=>{c.padNeedsRelease=true;});c.versus=screen;vm.createContext(c);vm.runInContext(compile(fn('pollPad')),c);
 c.pollPad();// The pad is already connected, so Start below is a fresh press, not one latched on connect.
 screen.show('guest08','guest09');current.buttons[9].pressed=true;assert.equal(c.pollPad(),0);assert.ok(screen.isOpen,'Start must not confirm');current.buttons[9].pressed=false;c.pollPad();
 screen.show('guest08','guest09');c.padNeedsRelease=true;current.buttons[0].pressed=true;assert.equal(c.pollPad(),0);assert.ok(screen.isOpen,'held A cannot skip a new preview');current.buttons[0].pressed=false;c.pollPad();
 for(const button of [0]){
  screen.show('guest08','guest09');c.padNeedsRelease=false;c.previousPad=[];current.buttons[button].pressed=true;
  assert.equal(c.pollPad(),0);assert.equal(screen.isOpen,false);assert.equal(c.pollPad(),0);
  current.buttons[button].pressed=false;assert.equal(c.pollPad(),0);assert.equal(c.padNeedsRelease,false);
 }
 current.buttons[0].pressed=true;assert.equal(c.pollPad(),core.A.light);
});
check('a resting right stick or axis-reported trigger does not hold the fight controller in its release gate',()=>{
 // Non-standard mappings report triggers as axes resting at -1; a worn right stick can rest past 0.3.
 let current={connected:true,axes:[0,0,.45,-1,-1],buttons:Array.from({length:16},()=>({pressed:false}))};
 const c={...optionalMainState(),storyBoss:null,storyBossArt:null,bossStarts:[],godModeChanges:[],storyAnimation:{active:null,reset(){},clear(){},start(){return false;},replaceDefeat:false},online:null,document:{querySelector:()=>null},...core,...gamepad,padMask:localInput.padMask,padInput:new gamepad.PadInput(),menuRepeat:new gamepad.MenuRepeat(),...padScope,padP2:null,mode:'cpu',noteDevice(){},previousPad2:[],selection:{isOpen:false,pollPad(){}},story:{isOpen:false},dialog:{open:false},running:true,remapping:null,previousPad:[],previousStart:false,padNeedsRelease:true,started:true,presentation:{phase:'fight'},navigator:{getGamepads:()=>[current]},$:()=>({}),padKeys:{light:0},performance:{now:()=>0},start(){},pause(){}};
 const {screen}=ui();c.versus=screen;vm.createContext(c);vm.runInContext(compile(fn('pollPad')),c);
 c.pollPad();assert.equal(c.padNeedsRelease,false,'a neutral left stick and no buttons is a release');
 current.buttons[0].pressed=true;assert.equal(c.pollPad(),core.A.light);
 current.buttons[0].pressed=false;c.pollPad();c.padNeedsRelease=true;current.axes=[.8,0,0,0,0];c.pollPad();
 assert.equal(c.padNeedsRelease,true,'a held left stick still has to be released');
});
check('the button for whose the controller is changes it by touch, keyboard and controller, and Continue has the focus again',()=>{
 let swaps=0,finishes=0,handler;const host=new Element('div'),screen=createVersusScreen(host,()=>finishes++,()=>{swaps++;screen.controllers(`Controller: player ${swaps%2?1:2}.`);}),root=host.children[0],[,,skip,swap]=root.children;
 const pressed=()=>({swaps,finishes,label:swap.textContent,focus:document.activeElement===skip?'Continue':document.activeElement===swap?'Change':'?'});
 screen.show('guest08','guest09');assert.equal(swap.hidden,true);screen.focus('down');assert.equal(document.activeElement,skip,'nothing to go down to without a controller');
 screen.controllers('Controller: player 2.');assert.equal(swap.hidden,false);
 swap.onclick();assert.deepEqual(pressed(),{swaps:1,finishes:0,label:'Controller: player 1. Change',focus:'Continue'});
 // The game's own key handler.
 const keys={...optionalMainState(),online:null,storyBoss:null,window:{addEventListener(type,fn){handler=fn;}},story:{isOpen:false},dialog:{open:false},selection:{isOpen:false},running:true,blockedKeys:new Set(),versus:screen,menuKeyDirection:localInput.menuKeyDirection};
 vm.createContext(keys);vm.runInContext(compile(main.statements.find(n=>ts.isExpressionStatement(n)&&n.getText(main).startsWith("window.addEventListener('keydown'")).getText(main)),keys);
 const press=(code,repeat=false)=>{keys.blockedKeys.clear();handler({code,repeat,preventDefault(){}});};
 press('KeyD');assert.equal(document.activeElement,skip,'a player who already walks does not leave Continue');
 press('ArrowDown');assert.equal(document.activeElement,swap);press('ArrowUp');assert.equal(document.activeElement,skip);
 press('KeyS');press('Enter');press('Enter',true);assert.deepEqual(pressed(),{swaps:2,finishes:0,label:'Controller: player 2. Change',focus:'Continue'});
 // The game's own controller polling: pad down, then A.
 const current={index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))},$=()=>({});
 const c={...optionalMainState(),...padScope,online:null,document:{querySelector:()=>null},...core,...gamepad,padMask:localInput.padMask,padInput:new gamepad.PadInput(),menuRepeat:new gamepad.MenuRepeat(),padP2:null,mode:'versus',noteDevice(){},previousPad2:[],selection:{isOpen:false,pollPad(){}},story:{isOpen:false},dialog:{open:false},running:true,started:true,remapping:null,previousPad:[],previousStart:false,padNeedsRelease:false,presentation:{phase:'intro'},navigator:{getGamepads:()=>[current]},$,padKeys:localInput.PAD_DEFAULTS,padKeys2:localInput.PAD_DEFAULTS,versus:screen};
 vm.createContext(c);vm.runInContext(compile(fn('pollPad')),c);c.pollPad();
 const pad=index=>{current.buttons[index].pressed=true;assert.equal(c.pollPad(),0);current.buttons[index].pressed=false;c.pollPad();};
 pad(13);assert.equal(document.activeElement,swap);pad(0);assert.deepEqual(pressed(),{swaps:3,finishes:0,label:'Controller: player 1. Change',focus:'Continue'});
 screen.focus('down');screen.controllers('');assert.equal(swap.hidden,true);assert.equal(document.activeElement,skip,'a lost controller does not take the focus with it');
 pad(0);assert.deepEqual([finishes,swaps,screen.isOpen],[1,3,false]);
});
check('a direction held through the K.O. waits for its release on the next round’s card, by stick and by key',()=>{
 for(const by of ['stick','key']){
  let swaps=0,finishes=0,handler;const {c}=combatFixture(),host=new Element('div'),screen=createVersusScreen(host,()=>finishes++,()=>swaps++),[,,skip,swap]=host.children[0].children;
  const current={index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.assign(c,padScope,gamepad,{versus:screen,menuKeyDirection:localInput.menuKeyDirection,padMask:localInput.padMask,padInput:new gamepad.PadInput(),menuRepeat:new gamepad.MenuRepeat(),padP2:null,mode:'versus',noteDevice(){},previousPad2:[],selection:{isOpen:false,pollPad(){}},story:{isOpen:false},dialog:{open:false},running:true,started:true,remapping:null,previousPad:[],previousStart:false,navigator:{getGamepads:()=>[current]},document:{querySelector:()=>null},$:()=>({}),keys:{down:'KeyS',light:'KeyJ'},keys2:localInput.P2_KEYS,padKeys:localInput.PAD_DEFAULTS,padKeys2:localInput.PAD_DEFAULTS,blockedKeys:new Set(),queued2:0,window:{addEventListener(type,fn){handler=fn;}},countdown:{hide(){},advance:()=>false},nextMatchRound:()=>true,advanceRoundPresentation(p){p.phase='result';}});
  vm.runInContext(compile(fn('pollPad')),c);vm.runInContext(compile(main.statements.find(n=>ts.isExpressionStatement(n)&&n.getText(main).startsWith("window.addEventListener('keydown'")).getText(main)),c);
  const poll=n=>{for(let i=0;i<n;i++)c.pollPad();},press=(code,repeat=false)=>handler({code,repeat,preventDefault(){}});
  poll(2);
  if(by==='stick'){current.axes[1]=1;poll(3);}else press('KeyS');
  c.presentation={phase:'outro'};c.advanceRoundFrame(0);assert.ok(screen.isOpen,'the next round shows its card');screen.controllers('Controller: player 1.');
  if(by==='stick'){
   poll(3);assert.equal(document.activeElement,skip,'a stick still held down stays on Continue');
   current.buttons[0].pressed=true;poll(2);assert.deepEqual([swaps,finishes],[0,0],'nothing counts before the release');
   current.buttons[0].pressed=false;current.axes[1]=0;poll(2);current.buttons[0].pressed=true;poll(1);
  }else{
   for(let i=0;i<3;i++)press('KeyS',true);assert.equal(document.activeElement,skip,'a key still held down stays on Continue');
   assert.ok(c.blockedKeys.has('KeyS'),'and does nothing until it is let go');press('Enter');
  }
  assert.deepEqual([swaps,finishes],[0,1],by+': Continue continues and changes no controller');
  // A key that is held on the card itself moves the focus once, when it goes down.
  c.blockedKeys.clear();screen.show('guest08','guest09');press('ArrowDown',true);assert.equal(document.activeElement,skip);press('ArrowDown');assert.equal(document.activeElement,swap);
 }
});
check('without a controller button, up and down leave the focus and its click alone',()=>{
 const {screen}=ui();screen.show('guest08','guest09');document.activeElement=null;for(const direction of ['up','down'])screen.focus(direction);assert.equal(document.activeElement,null);
});
check('actual restart refreshes both fighter identities and return to selection removes the preview',()=>{
 const {screen,cards}=ui(),elements=new Map();
 const c={...optionalMainState(),storyBoss:null,storyBossArt:null,bossStarts:[],godModeChanges:[],storyAnimation:{active:null,reset(){},clear(){},start(){return false;},replaceDefeat:false},online:null,matchCpuSkill:4,matchDifficultyAssist:false,...core,...events,countdown:{hide(){}},versus:screen,chosen:'guest08',opponent:'guest09',mode:'dummy',testingGodMode:false,matchEarnedGodMode:false,matchTesting:false,matchGodMode:false,state:core.createState(),presentation:events.createRoundPresentation(),frames:[],qaEvents:[],accumulator:0,held:new Set(),queued:0,started:false,running:false,qaSingleStep:false,resumeAfterSettings:false,resumeAfterJourney:false,story:{leaveStory(){}},selection:{show(){}},updateGodModeLabel(){},start(){},$:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);}};
 vm.createContext(c);vm.runInContext(compile(fn('restart')+'\n'+fn('returnToSelection')),c);c.restart();
 assert.equal(cards[0].children[2].children[0].textContent,'Yoyo');assert.equal(cards[1].children[2].children[0].textContent,'Red Kev');assert.ok(screen.isOpen);
 c.opponent='vaudream';c.restart();assert.equal(cards[1].children[1].src,portraitLarge('vaudream'));
 c.returnToSelection();assert.equal(screen.isOpen,false);
});
console.log(`${checks} versus groups passed; ${core.PLAYABLE_FIGHTERS.length**2} ordered matchup mappings, actual main clock/restart/pad boundaries. No physical controller claim.`);
