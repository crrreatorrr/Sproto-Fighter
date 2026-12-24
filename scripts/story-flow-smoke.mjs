// Actual campaign controller and main hooks with in-memory saves and stub DOM.
// This is functional integration coverage, not browser or physical-controller QA.
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import ts from 'typescript';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
const temp=mkdtempSync(join(tmpdir(),'sproto-story-flow-'));
let checks=0;
try {
  assert.equal(spawnSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'src/storyProgress.ts','src/storyMode.ts','src/storyRules.ts','src/animationEvents.ts','src/stageVariants.ts','--outDir',temp,'--module','commonjs','--target','ES2022','--skipLibCheck','--resolveJsonModule','--esModuleInterop'],{stdio:'inherit'}).status,0,'compile actual campaign modules');
  const req=createRequire(import.meta.url);
  const progressModule=req(join(temp,'storyProgress.js'));
  const {createStoryProgress,STORY_ENCOUNTERS,STARTER_FIGHTERS,LEGACY_STORY_SAVE_KEY,LEGACY_STORY_OPPONENTS}=progressModule;
  const core=req(join(temp,'core.js'));
  const {ROSTER,PLAYABLE_FIGHTERS,createState,step,A,isFreePlayAddition}=core;
  const {STAGES,STORY_STAGE_IDS}=req(join(temp,'stage.js'));
  const {createStoryMode}=req(join(temp,'storyMode.js'));
  const {storyDifficulty}=req(join(temp,'difficulty.js'));
  const {storyLocationForEncounter}=req(join(temp,'stageVariants.js'));
  const {createRoundPresentation}=req(join(temp,'animationEvents.js'));
  const {storyChapterRule}=req(join(temp,'storyRules.js'));
  const {cutscenes}=req(join(temp,'storyCutsceneCatalog.js'));
  const {gameDialogueJournal}=req(join(temp,'storyDialogue.js'));
  const TOTAL=STORY_ENCOUNTERS.length;
  const ART=STORY_ENCOUNTERS.find(e=>e.gauntlet==='art');
  const NICK_JUICY=STORY_ENCOUNTERS.find(e=>e.gauntlet==='nick-juicy');
  const FINAL=STORY_ENCOUNTERS.find(e=>e.gauntlet==='final');
  const flush=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
  async function check(name,fn){await fn();checks++;console.log('PASS:',name);}
  function storage(initial={}) {
    const values=new Map(Object.entries(initial));
    return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  }
  function clearNode(progress,index) {
    assert.equal(progress.begin(index),true,'begin '+index);
    for(let wave=0;wave<STORY_ENCOUNTERS[index].opponents.length;wave++)assert.equal(progress.win(index,wave),true,`clear ${index}/${wave}`);
  }
  function before(index) {
    const disk=storage(),progress=createStoryProgress(disk);
    for(let i=0;i<index;i++)clearNode(progress,i);
    return disk;
  }
  class Element {
    classList={toggle(){},remove(){}};children=[];open=false;disabled=false;hidden=false;dataset={};textContent='';value='';events={};style={setProperty(){}};
    set innerHTML(value){this.html=value;this.children=[];}
    get innerHTML(){return this.html??'';}
    replaceChildren(...nodes){this.children=nodes;this.html='';}
    append(...nodes){this.children.push(...nodes);}
    querySelector(selector){
      this.selectors??=new Map();
      if(!this.selectors.has(selector))this.selectors.set(selector,new Element());
      return this.selectors.get(selector);
    }
    setAttribute(name,value){this[name]=value;}
    getAttribute(name){return this[name]??null;}
    removeAttribute(name){delete this[name];}
    showModal(){assert.equal(this.open,false);this.open=true;}
    close(){this.open=false;}
    addEventListener(event,fn){this.events[event]=fn;}
    focus(){globalThis.document.activeElement=this;}
  }
  function dom() {
    const elements=new Map([...(read('index.html')+read('src/selectionMenu.ts')).matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
    elements.set('free-levels',new Element());
    const $=id=>{assert.ok(elements.has(id),'missing #'+id);return elements.get(id);};
    globalThis.document={getElementById:$,createElement:()=>new Element(),querySelector:()=>null};
    globalThis.Image=class extends Element {complete=true;naturalWidth=832;};
    globalThis.matchMedia=()=>({matches:true});
    const actions=()=>$('journey-actions').children;
    return {$,pick:i=>$('journey-content').children[0].children[i].onclick(),action:i=>actions()[i].onclick(),
      skipCutscene(){
        const button=actions().find(button=>button.textContent==='Skip cutscene');
        if(!button)return false;
        button.onclick();
        return true;
      },
      escape:()=>$('journey-dialog').events.cancel({preventDefault(){}})};
  }
  function fresh(disk=storage(),hooks={},account={}) {
    const d=dom(),own=createStoryProgress(disk),events=[],progress={...own,snapshot:()=>({...own.snapshot(),...account})};
    let ready=true,launchResult=true,testing=false,mapChoose=null;
    const story=createStoryMode({
      pause:()=>events.push('pause'),resume:()=>events.push('resume'),ready:()=>ready,testing:()=>testing,
      map:(_parent,_progress,choose)=>mapChoose=choose,
      launch:async(stage,isStory,opponent,...rest)=>{
        events.push({stage,story:isStory,opponent,rest});
        return typeof launchResult==='function'?launchResult():launchResult;
      },...hooks,
    },progress);
    return {...d,disk,progress,story,events,setReady:value=>ready=value,setTesting:value=>testing=value,setLaunch:value=>launchResult=value,
      launches:()=>events.filter(event=>typeof event==='object'),
      mapPick:index=>{assert.ok(mapChoose);mapChoose(STORY_ENCOUNTERS[index]);},
      async begin(){d.$('story-worlds').onclick();await d.action(0);if(!d.skipCutscene())await d.action(0);await flush();},
    };
  }
  async function finishWave(t,winner=0) {
    assert.equal(t.story.finishMatch(winner),true);
    assert.equal(t.story.onRoundEnd(winner),true);
    t.skipCutscene();
    await flush();
  }
  const progressView=p=>{const s=p.snapshot();return {cleared:s.cleared,unlocked:s.unlocked,completed:s.completed,godModeUnlocked:s.godModeUnlocked,nextIndex:s.nextIndex};};

  await check('installed campaign exposes three genuine sequential gauntlets and dynamic counts',()=>{
    assert.ok(TOTAL>0);assert.ok(ART);assert.ok(NICK_JUICY);assert.ok(FINAL);
    assert.deepEqual(NICK_JUICY.opponents,['nick','guest07']);assert.equal(NICK_JUICY.stage,'verse');assert.equal(NICK_JUICY.index,FINAL.index-1);
    assert.deepEqual(ART.opponents,['sproto865','sproto943']);assert.deepEqual(FINAL.opponents,['vela','vaudream']);
    assert.equal(ART.stage,'hatchery');assert.equal(FINAL.stage,'verse');
    for(const encounter of STORY_ENCOUNTERS){assert.ok(encounter.opponents.length);assert.equal(encounter.opponent,encounter.opponents[0]);for(const id of encounter.opponents)assert.ok(PLAYABLE_FIGHTERS.includes(id),id);}
    assert.equal(new Set(STORY_ENCOUNTERS.map(e=>e.id)).size,TOTAL);
  });
  await check('initial region gates block jumps while free-play arenas stay available',async()=>{
    const t=fresh();t.$('story-worlds').onclick();const cards=t.$('journey-content').children[0].children;
    assert.equal(globalThis.document.activeElement?.textContent,'Continue story','Continue is the default button');
    assert.equal(cards[0].disabled,false);
    for(let i=1;i<cards.length;i++){assert.equal(cards[i].disabled,true);await t.pick(i);}
    assert.equal(t.launches().length,0);
    t.$('free-levels').onclick();for(const card of t.$('journey-content').children[0].children)assert.equal(card.disabled,false);
  });
  await check('the story says where progress goes, also once the hub session is over',()=>{
    const account={owner:'account',cloud:'synced'};let stopped=null;
    const t=fresh(undefined,{savesStopped:()=>stopped,canSignIn:()=>true},account);t.$('story-worlds').onclick();
    // The line behind the dialog, and the one in it.
    const status=()=>{t.story.refreshStatus();const line=t.$('journey-status').textContent,note=line.slice('FREE PLAY / '.length);assert.ok(t.$('journey-copy').textContent.includes(note),t.$('journey-copy').textContent);return line;};
    assert.match(status(),/saves to your hub account and loads on any device/);
    for(const cloud of ['offline','error']){account.cloud=cloud;assert.match(status(),/will sync when the hub is reachable/);assert.doesNotMatch(status(),/sign in/i);}
    stopped='Your hub session has ended. SIGN-IN TEXT';
    for(const cloud of ['synced','error']){account.cloud=cloud;assert.ok(status().endsWith(stopped));assert.doesNotMatch(t.$('journey-copy').textContent,/any device|reachable/);}
  });
  await check('the story names Sign in only where there is one',()=>{
    for(const [canSignIn,note] of [[()=>true,/on this browser\. Sign in to save it to your account\./],[()=>false,/on this browser\. Play from the hub to save it to your account\./],[undefined,/Play from the hub/]]){
      const t=fresh(undefined,{canSignIn});t.$('story-worlds').onclick();
      assert.match(t.$('journey-copy').textContent,note);assert.match(t.$('journey-status').textContent,note);
    }
  });
  await check('the note in the open dialog follows the progress, where there is a Sign in',()=>{
    // Without one (hub SDK 0.16.1) the dialog keeps the words it opened with, as before.
    for(const [canSignIn,now] of [[()=>true,/sync when the hub is reachable/],[()=>false,/loads on any device/]]){
      const account={owner:'account',cloud:'synced'},t=fresh(undefined,{canSignIn},account);t.$('story-worlds').onclick();
      account.cloud='offline';t.progress.abandonRun();
      assert.match(t.$('journey-status').textContent,/sync when the hub is reachable/);assert.match(t.$('journey-copy').textContent,now);
    }
  });
  await check('the hub may speak on the map and on a result, not over a scene or a cutscene',async()=>{
    const t=fresh();assert.equal(t.story.isResting,false,'closed');
    t.$('story-worlds').onclick();assert.equal(t.story.isResting,true,'the map');
    await t.action(0);assert.equal(t.story.isOpen&&t.story.isResting,false,'the opening');
    if(!t.skipCutscene())await t.action(0);await flush();
    t.story.finishMatch(1);t.story.onRoundEnd(1);await flush();
    assert.match(t.$('journey-title').textContent,/Retry/);assert.equal(t.story.isResting,true,'a result');
  });
  await check('the fourth Trenches panel starts Yannix’s fight directly from the campaign',async()=>{
    const t=fresh();
    const before=progressView(t.progress);
    t.$('story-worlds').onclick();
    t.action(0);
    const query=selector=>t.$('journey-content').children[0].querySelector(selector);
    const panel=()=>query('.story-cutscene-count').textContent;
    assert.equal(query('.story-cutscene-speaker').textContent,ROSTER.highsproto.name);
    for(let i=1;i<=4;i++){
      assert.equal(panel(),i+' / 4');
      if(i===3){
        const line=query('.story-cutscene-typed').textContent;
        const alt=query('.story-cutscene-image').children[0].alt;
        assert.ok(line.includes(ROSTER.mox.name));
        assert.match(alt,/four magenta-eyed fighters/);
      }
      if(i===4)assert.match(query('.story-cutscene-typed').textContent,/I don’t want to hurt you/);
      assert.equal(globalThis.document.activeElement?.textContent,'Next');
      assert.equal(t.launches().length,0);
      t.action(0);
    }
    await flush();
    assert.equal(t.story.isOpen,false);
    assert.equal(t.story.snapshot().opponent,'mox');
    assert.equal(t.launches()[0].rest[1],true,'the cutscene hands off to the countdown');
    assert.deepEqual(progressView(t.progress),before);
  });
  await check('the cutscene viewer lists all 28 scenes after the keepsakes unlock and never starts a fight or advances the route',async()=>{
    let t=fresh();const initial=progressView(t.progress);
    t.$('story-worlds').onclick();
    assert.equal(t.$('journey-actions').children[1].textContent,'Cutscene viewer');
    t.action(1);
    assert.equal(t.story.snapshot().view,'cutscenes');
    const cards=()=>t.$('journey-content').children[0].children;
    const titles=cards().map(card=>card.children[1].textContent);
    assert.equal(titles.length,27);
    assert.ok(!titles.includes('What They Remember'));
    const journal=gameDialogueJournal();
    for(const [opponent,item] of [['guest10','Bar Matchbook'],['zephyr','Burnt Lantern']]){
      const encounter=STORY_ENCOUNTERS.find(e=>e.opponent===opponent);
      const journey=fresh(before(encounter.index));await journey.begin();
      assert.ok(!journal.hasKnowledge(item));
      assert.ok(journey.story.finishMatch(0));
      assert.ok(journal.hasKnowledge(item),'earned at KO before opening the victory cutscene');
    }
    // Reopen our map after the separate campaigns swapped the stub document.
    t=fresh();t.$('story-worlds').onclick();t.action(1);

    const library=Object.values(cutscenes);
    assert.equal(library.length,28);
    assert.deepEqual(cards().map(card=>card.children[1].textContent),library.map(scene=>scene.title));
    for(const [index,scene] of library.entries()){
      cards()[index].onclick();
      assert.equal(t.$('journey-title').textContent,scene.title);
      assert.equal(t.launches().length,0);
      const panelCount=scene.script.panels.length;
      const count=()=>t.$('journey-content').children[0].querySelector('.story-cutscene-count').textContent;
      for(let panel=1;panel<=panelCount;panel++){
        assert.equal(count(),`${panel} / ${panelCount}`);
        t.action(0);
      }
      assert.equal(t.story.snapshot().view,'cutscenes');
    }
    t.escape();
    assert.equal(t.story.snapshot().view,'worlds');
    assert.equal(t.launches().length,0);
    assert.deepEqual(progressView(t.progress),initial);
  });
  await check('Yannix joins after a win and leaves the floodgate',async()=>{
    const t=fresh();await t.begin();
    assert.equal(t.story.onRoundEnd(1),true);
    assert.equal(t.$('journey-title').textContent,'Retry this encounter.');
    await t.action(0);await flush();
    assert.equal(t.story.onRoundEnd(0),true);
    assert.equal(t.$('journey-title').textContent,'First Quiet');
    assert.ok(t.progress.isUnlocked('mox'));
    const read=part=>t.$('journey-content').children[0].querySelector('.story-cutscene-'+part).textContent;
    assert.equal(read('speaker'),ROSTER.mox.name);
    assert.match(read('typed'),/forgot I had legs/);
    t.action(0);
    assert.match(read('typed'),/Reach is mine again/);
    t.action(0);
    assert.match(read('typed'),/quiet for the rest/);
    t.action(0);
    assert.match(t.$('journey-actions').children[0].textContent,/^Next:/);
  });
  await check('leaving a victory cutscene returns to the route with the win saved',async()=>{
    const t=fresh();await t.begin();
    t.story.onRoundEnd(0);
    assert.equal(t.$('journey-title').textContent,'First Quiet');
    t.escape();
    assert.equal(t.story.snapshot().view,'worlds');
    assert.equal(t.progress.isCleared(0),true);
  });
  await check('Sprotel’s win leads through the Hatchery arrival to its first fight',async()=>{
    const lastClub=STORY_ENCOUNTERS.find(e=>e.id==='story-v1-guest10');
    const t=fresh(before(lastClub.index));await t.begin();
    t.story.onRoundEnd(0);
    assert.equal(t.$('journey-title').textContent,'I Pour');
    t.skipCutscene();
    assert.equal(t.$('journey-title').textContent,'Waiting to Be Born');
    t.skipCutscene();
    assert.match(t.$('journey-actions').children[0].textContent,/^Fight /);
    t.action(0);await flush();
    assert.equal(t.story.snapshot().opponent,'guest12');
  });
  await check('normal and God Mode controller wins persist identical recruitment and continuation',async()=>{
    const outcomes=[];
    for(const testing of [false,true]){
      const t=fresh();t.setTesting(testing);await t.begin();await finishWave(t);
      const restored=createStoryProgress(t.disk);assert.ok(restored.isUnlocked(STORY_ENCOUNTERS[0].opponent));assert.ok(restored.isCleared(0));assert.equal(restored.snapshot().nextIndex,1);
      assert.match(t.$('journey-title').textContent,/recruited/i);
      assert.equal(globalThis.document.activeElement,t.$('journey-actions').children[0],'Next opponent is the default button');assert.match(globalThis.document.activeElement.textContent,/^Next: /);
      await t.action(0);await flush();assert.equal(t.story.snapshot().encounter.index,1);
      await finishWave(t);outcomes.push(progressView(createStoryProgress(t.disk)));
    }
    assert.deepEqual(outcomes[0],outcomes[1]);
  });
  await check('defeat, draw and duplicate result notifications do not advance ordinary encounters',async()=>{
    for(const winner of [1,2]){
      const t=fresh();await t.begin();const saved=progressView(t.progress);await finishWave(t,winner);
      assert.deepEqual(progressView(t.progress),saved);assert.match(t.$('journey-title').textContent,winner===2?/Draw/:/Retry/);
      assert.equal(globalThis.document.activeElement?.textContent,'Retry match','Retry is the default button');
      await t.action(0);await flush();assert.equal(t.story.snapshot().encounter.index,0);
      assert.equal(t.story.finishMatch(0),true);assert.equal(t.story.finishMatch(0),false);assert.equal(t.story.onRoundEnd(0),true);assert.equal(t.story.onRoundEnd(0),false);
      assert.equal(createStoryProgress(t.disk).snapshot().nextIndex,1);
    }
  });
  await check('the campaign opens at skill two and three losses there offer a real easier retry',async()=>{
    const t=fresh();await t.begin();const saved=progressView(t.progress);
    assert.equal(t.launches().at(-1).rest[0].skill,2);
    for(let loss=1;loss<=3;loss++){
      await finishWave(t,1);
      const labels=t.$('journey-actions').children.map(button=>button.textContent);
      assert.equal(labels.some(label=>/easier CPU/i.test(label)),loss===3,'offer only after three straight losses; the first rival is no longer at the skill floor');
      assert.deepEqual(progressView(t.progress),saved,'losses do not change recruitment or progression');
      if(loss<3){await t.action(0);await flush();}
    }
    await t.action(0);await flush();
    assert.deepEqual(t.launches().at(-1).rest[0],{skill:2,assisted:false},'a plain retry keeps the published skill');
  });
  await check('a reducible fractional encounter offers optional easier CPU without promising an exact one-skill drop',async()=>{
    const encounter=STORY_ENCOUNTERS.find(e=>{const skill=storyDifficulty(e,STORY_ENCOUNTERS);return skill>2&&skill<3;});
    assert.ok(encounter,'installed route has a fractional opening difficulty');
    const t=fresh(before(encounter.index));await t.begin();const saved=progressView(t.progress),base=storyDifficulty(encounter,STORY_ENCOUNTERS);
    for(let loss=1;loss<=3;loss++){
      await finishWave(t,1);
      const labels=t.$('journey-actions').children.map(button=>button.textContent);
      assert.equal(labels.includes('Retry with easier CPU'),loss===3,'offer only after three straight losses');
      if(loss<3){await t.action(0);await flush();}
    }
    assert.doesNotMatch(t.$('journey-copy').textContent,/reduced by one|−1 skill/);
    assert.deepEqual(progressView(t.progress),saved);
    // The ordinary retry remains available and does not activate help.
    await t.action(0);await flush();assert.deepEqual(t.launches().at(-1).rest[0],{skill:base,assisted:false});
    await finishWave(t,1);
    const help=t.$('journey-actions').children.findIndex(button=>button.textContent==='Retry with easier CPU');assert.ok(help>=0);
    await t.action(help);await flush();
    const selected=t.launches().at(-1).rest[0],easier=storyDifficulty(encounter,STORY_ENCOUNTERS,true);assert.equal(easier,base-1,'help is exactly one skill lower');assert.deepEqual(selected,{skill:easier,assisted:true});
    assert.ok(selected.skill>1,'the campaign opens at skill two, so help on a later rival never reaches the skill-1 floor');
    assert.equal(t.story.snapshot().assisted,true);assert.equal(t.story.snapshot().cpuSkill,easier);
    assert.deepEqual(progressView(t.progress),saved,'taking help itself grants no progression/recruit');
  });
  await check('restart of a settled ordinary round accepts a new outcome once',async()=>{
    const t=fresh();await t.begin();t.story.finishMatch(1);assert.equal(t.story.retryMatch(),true);await flush();t.story.finishMatch(0);assert.ok(t.progress.isCleared(0));
  });
  await check('all three gauntlets recruit wave one but save no halfway checkpoint; wave two follows',async()=>{
    for(const encounter of [ART,NICK_JUICY,FINAL]){
      const t=fresh(before(encounter.index));await t.begin();assert.equal(t.launches().at(-1).opponent,encounter.opponents[0]);
      assert.equal(t.story.finishMatch(0),true);
      assert.equal(t.story.finishMatch(0),false,'duplicate KO must not recruit wave two');
      const restored=createStoryProgress(t.disk);assert.ok(restored.isUnlocked(encounter.opponents[0]));assert.equal(restored.isCleared(encounter.index),false);assert.equal(restored.snapshot().nextIndex,encounter.index);
      assert.equal(t.story.onRoundEnd(0),true);assert.equal(t.story.onRoundEnd(0),false,'duplicate outro must not skip to the next bout');t.skipCutscene();await flush();assert.equal(t.launches().at(-1).opponent,encounter.opponents[1]);assert.equal(t.story.snapshot().encounter.index,encounter.index);
      await finishWave(t);assert.ok(createStoryProgress(t.disk).isCleared(encounter.index));assert.ok(t.progress.isUnlocked(encounter.opponents[1]));
    }
  });
  await check('Artchick challenges the player between bouts and reveals Nick and Juicy only after victory',async()=>{
    const t=fresh(before(ART.index));await t.begin();
    const panel=selector=>t.$('journey-content').children[0].querySelector('.story-cutscene-'+selector).textContent;
    const plays=()=>t.launches().map(launch=>launch.opponent);
    assert.deepEqual(plays(),[ART.opponents[0]]);
    assert.equal(t.story.onRoundEnd(0),true);
    assert.equal(t.$('journey-title').textContent,'The Sketchbook');
    assert.equal(panel('speaker'),ROSTER.sproto865.name);
    assert.match(panel('typed'),/I don’t do origins/);
    t.action(0);
    assert.match(panel('typed'),/every sketch/);
    t.action(0);
    assert.match(panel('typed'),/show you the sketch/);
    assert.doesNotMatch(panel('typed'),/Nick|Juicy/);
    assert.deepEqual(plays(),[ART.opponents[0]]);
    assert.equal(t.progress.isCleared(ART.index),false);
    t.action(0);await flush();
    assert.deepEqual(plays(),ART.opponents);
    assert.equal(t.launches().at(-1).rest[1],true);
    assert.equal(t.story.snapshot().wave,1);
    assert.equal(t.story.onRoundEnd(0),true);
    assert.equal(t.progress.isCleared(ART.index),true);
    assert.equal(t.$('journey-title').textContent,'Only a Copy');
    assert.match(panel('typed'),/Keep the sketch/);
    t.action(0);
    assert.match(panel('typed'),/I only copy/);
    t.action(0);
    assert.match(panel('typed'),/Nick and Juicy drew these lines/);
    t.action(0);
    assert.equal(t.$('journey-title').textContent,'Little Guys');

    const leaving=fresh(before(ART.index));await leaving.begin();
    assert.equal(leaving.story.onRoundEnd(0),true);
    leaving.escape();
    assert.equal(leaving.progress.currentWave(ART.index),0,'leaving the cutscene abandons the unsaved second bout');
    await leaving.begin();
    assert.equal(leaving.story.snapshot().wave,0);
  });
  await check('Nick and Juicy send the player to Morelight only after both bouts',async()=>{
    const t=fresh(before(NICK_JUICY.index));
    const read=part=>t.$('journey-content').children[0].querySelector('.story-cutscene-'+part).textContent;
    t.$('story-worlds').onclick();t.action(0);
    assert.equal(t.$('journey-title').textContent,'Little Guys');
    assert.equal(read('speaker'),'');
    assert.match(read('typed'),/door, or there isn’t/);
    t.action(0);
    assert.equal(read('speaker'),ROSTER.nick.name);
    assert.match(read('typed'),/Took you long enough/);
    t.action(0);
    assert.equal(read('speaker'),ROSTER.nick.name);
    assert.match(read('typed'),/little guys/);
    t.action(0);
    assert.match(read('typed'),/I’ll go first/);
    assert.equal(t.launches().length,0);
    t.action(0);await flush();
    assert.equal(t.story.snapshot().opponent,'nick');
    assert.equal(t.launches()[0].rest[1],true);
    assert.equal(t.story.onRoundEnd(0),true);await flush();
    assert.equal(t.story.snapshot().opponent,'guest07');
    assert.equal(t.story.isOpen,false);
    assert.equal(t.progress.isCleared(NICK_JUICY.index),false);
    assert.equal(t.story.onRoundEnd(0),true);
    assert.equal(t.$('journey-title').textContent,'Not You');
    assert.equal(read('speaker'),ROSTER.nick.name);
    t.action(0);
    assert.match(read('typed'),/We drew the gremlins/);
    t.action(0);
    assert.equal(read('speaker'),ROSTER.guest07.name);
    assert.match(read('typed'),/It’s Morelight/);
    t.action(0);
    assert.equal(t.$('journey-actions').children[0].textContent,'Next: Morelight');
    t.action(0);
    assert.equal(t.$('journey-title').textContent,'Loud Enough');
    t.action(0);
    assert.match(read('typed'),/WHO YOU ARE/);
    t.action(0);
    assert.match(read('typed'),/FIND OUT THE FUN WAY/);
    assert.equal(t.launches().length,2);
    t.action(0);await flush();
    assert.equal(t.story.snapshot().opponent,'vela');
    assert.equal(t.launches()[2].rest[1],true);
  });
  await check('Morelight’s defeat dialogue waits for the victory and releases the ejection once',async()=>{
    const t=fresh(before(FINAL.index));await t.begin();
    let ejections=0;
    const playOutro=()=>ejections++;
    assert.equal(t.story.beforeBossOutro('mecha',playOutro),false);
    assert.equal(t.story.finishMatch(0),true);
    assert.equal(t.story.beforeBossOutro('mecha',playOutro),true);
    assert.equal(t.$('journey-title').textContent,'Here to Have Fun');
    assert.equal(t.story.snapshot().opponent,'vela');
    assert.equal(t.progress.isCleared(FINAL.index),false);
    const read=()=>t.$('journey-content').children[0].querySelector('.story-cutscene-typed').textContent;
    assert.equal(ejections,0);
    t.action(0);
    assert.match(read(),/not the real Morelight.*here to have fun/);
    t.action(0);
    assert.match(read(),/See you later/);
    assert.equal(ejections,0);
    t.action(0);
    assert.equal(ejections,1);
    assert.equal(t.story.isOpen,false);
    assert.equal(t.story.onRoundEnd(0),true);
    assert.equal(t.$('journey-title').textContent,'Not in This Build');
    assert.equal(t.launches().length,1,'VMU waits for all three dialogue panels');
    assert.match(read(),/Not in this build/);
    t.action(0);
    assert.match(read(),/half the walls/);
    t.action(0);
    assert.match(read(),/Including the door/);
    assert.equal(t.progress.isCleared(FINAL.index),false);
    t.action(0);
    await flush();
    assert.equal(t.story.snapshot().opponent,'vaudream');
    assert.equal(t.launches().at(-1).rest[1],true);
  });
  await check('finishing or skipping VMU’s defeat dialogue releases the teleport, with the victory already saved at the KO',async()=>{
    for(const exit of ['next','skip','escape']){
      const t=fresh(before(FINAL.index));await t.begin();
      let teleports=0;
      const playOutro=()=>teleports++;
      assert.equal(t.story.beforeBossOutro('vmu',playOutro),false);
      await finishWave(t);
      assert.equal(t.story.beforeBossOutro('vmu',playOutro),false,'not before the KO');
      // The win is saved first and the scenes keep their order. It used to be saved after them, so a
      // reload or Main menu during the scenes lost the final clear and God Mode.
      assert.equal(t.story.finishMatch(0),true);
      assert.equal(createStoryProgress(t.disk).snapshot().completed,true);
      assert.equal(t.story.beforeBossOutro('vmu',playOutro),true);
      assert.equal(t.$('journey-title').textContent,'The Gate Splits');
      const read=part=>t.$('journey-content').children[0].querySelector('.story-cutscene-'+part).textContent;
      assert.equal(read('typed'),'I’m tired.');
      assert.equal(teleports,0);
      if(exit==='skip')assert.equal(t.skipCutscene(),true);
      else if(exit==='escape')t.escape();
      else{
        for(let panel=1;panel<=3;panel++){
          assert.equal(read('count'),`${panel} / 3`);
          assert.equal(teleports,0);
          t.action(0);
        }
      }
      assert.equal(t.story.isOpen,false);
      assert.equal(teleports,1);
      assert.equal(t.story.finishMatch(0),false,'saved once');
      assert.equal(t.story.onRoundEnd(0),true);
      assert.equal(t.progress.snapshot().completed,true);
    }
  });
  await check('loss and draw in either wave retry each gauntlet from its first opponent',async()=>{
    for(const encounter of [ART,NICK_JUICY,FINAL])for(const wave of [0,1])for(const winner of [1,2]){
      const t=fresh(before(encounter.index));await t.begin();if(wave===1)await finishWave(t);
      assert.equal(t.launches().at(-1).opponent,encounter.opponents[wave]);await finishWave(t,winner);
      assert.equal(t.progress.isCleared(encounter.index),false);assert.equal(t.progress.snapshot().nextIndex,encounter.index);
      await t.action(0);await flush();assert.equal(t.launches().at(-1).opponent,encounter.opponents[0]);
    }
  });
  await check('reload, leaving, restart and route re-entry restart all three gauntlets from wave one',async()=>{
    for(const encounter of [ART,NICK_JUICY,FINAL])for(const operation of ['reload','leave','restart','back']){
      let t=fresh(before(encounter.index));await t.begin();await finishWave(t);assert.equal(t.launches().at(-1).opponent,encounter.opponents[1]);
      if(operation==='reload'){t=fresh(t.disk);await t.begin();}
      else if(operation==='leave'){t.story.leaveStory();assert.equal(t.story.finishMatch(0),false);await t.begin();}
      else if(operation==='restart'){assert.equal(t.story.retryMatch(),true);await flush();}
      else {t.$('story-worlds').onclick();t.escape();assert.equal(t.story.isOpen,false);await t.begin();}
      assert.equal(t.launches().at(-1).opponent,encounter.opponents[0],`${encounter.gauntlet}/${operation}`);
      assert.equal(t.progress.isCleared(encounter.index),false);assert.ok(t.progress.isUnlocked(encounter.opponents[0]));
    }
  });
  await check('readiness and launch failures keep progress unchanged and allow a clean retry',async()=>{
    const t=fresh();t.setReady(false);await t.begin();assert.equal(t.launches().length,0);assert.match(t.$('journey-copy').textContent,/loading/);
    t.setReady(true);t.setLaunch(false);const warn=console.warn;console.warn=()=>{};try{await t.action(0);await flush();}finally{console.warn=warn;}
    assert.equal(t.story.isActive,false);assert.equal(t.story.isOpen,true);assert.equal(t.progress.snapshot().nextIndex,0);
    t.setLaunch(true);await t.action(0);await flush();assert.equal(t.story.isActive,true);
  });
  await check('failed second-wave loading resets each gauntlet rather than granting its next fight',async()=>{
    for(const encounter of [ART,NICK_JUICY,FINAL]){
      const t=fresh(before(encounter.index));await t.begin();t.setLaunch(false);const warn=console.warn;console.warn=()=>{};try{await finishWave(t);}finally{console.warn=warn;}
      assert.equal(t.story.isOpen,true);assert.equal(t.progress.isCleared(encounter.index),false);
      t.setLaunch(true);await t.action(0);await flush();assert.equal(t.launches().at(-1).opponent,encounter.opponents[0]);
    }
  });
  await check('double-clicked encounter launch submits once while assets load',async()=>{
    const t=fresh();let release;t.setLaunch(()=>new Promise(resolve=>release=resolve));
    t.$('story-worlds').onclick();await t.action(0);t.skipCutscene();t.action(0);t.action(0);assert.equal(t.launches().length,1);assert.equal(t.story.snapshot().launching,true);
    release(true);await flush();assert.equal(t.story.snapshot().launching,false);assert.equal(t.story.snapshot().encounter.index,0);
  });
  await check('leaving while an encounter loads does not start it afterwards or report a load failure',async()=>{
    for(const ok of [true,false]){
      const t=fresh();let release;t.setLaunch(()=>new Promise(resolve=>release=resolve));
      t.$('story-worlds').onclick();await t.action(0);t.skipCutscene();t.action(0);assert.equal(t.story.snapshot().launching,true);
      t.story.leaveStory();
      const warn=console.warn;console.warn=()=>{};try{release(ok);await flush();}finally{console.warn=warn;}
      assert.equal(t.story.snapshot().launching,false);assert.equal(t.story.isActive,false,'the abandoned encounter must not become the active run');
      assert.equal(t.story.isOpen,false,'no "could not load" panel for a launch the player left');
      assert.equal(t.progress.snapshot().cleared.length,0);
    }
  });
  await check('free play, Back and Escape do not award story progress',async()=>{
    const t=fresh();await t.begin();t.story.leaveStory();assert.equal(t.story.finishMatch(0),false);
    t.$('free-levels').onclick();await t.pick(STAGES.findIndex(s=>s.id==='ranch'));await flush();assert.equal(t.story.onRoundEnd(0),false);assert.equal(t.progress.snapshot().cleared.length,0);
    t.$('story-worlds').onclick();await t.pick(0);t.escape();assert.equal(t.story.snapshot().view,'worlds');t.escape();assert.equal(t.story.isOpen,false);
  });
  await check('preserved gaps drive Continue, map inspection and regional entry by first uncleared node',async()=>{
    let disk=storage({[LEGACY_STORY_SAVE_KEY]:JSON.stringify({version:1,cleared:LEGACY_STORY_OPPONENTS.map(id=>'story-v1-'+id),unlocked:['rivet','bront',...LEGACY_STORY_OPPONENTS]})});
    // Expanded builds get actual migration gaps. Baseline builds use a valid
    // v3 noncontiguous record to exercise the same controller cursor behavior.
    const migrated=createStoryProgress(disk).snapshot();
    if(migrated.completed)disk=storage({[progressModule.STORY_SAVE_KEY]:JSON.stringify({version:3,cleared:migrated.cleared.filter(id=>id!==STORY_ENCOUNTERS[2].id),unlocked:migrated.unlocked,godModeUnlocked:true})});
    const t=fresh(disk),next=t.progress.snapshot().nextIndex;
    assert.notEqual(next,null);assert.ok(t.progress.snapshot().cleared.length>next,'migration retains later clears instead of truncating them');
    await t.begin();assert.equal(t.story.snapshot().encounter.index,next);
    t.story.leaveStory();t.$('story-worlds').onclick();const stage=STORY_ENCOUNTERS[next].stage;
    await t.pick(STORY_STAGE_IDS.indexOf(stage));await t.action(0);await flush();assert.equal(t.story.snapshot().encounter.index,next);
    t.story.leaveStory();t.$('story-worlds').onclick();t.mapPick(next);await t.action(0);await flush();assert.equal(t.story.snapshot().encounter.index,next);
    for(let wave=0;wave<STORY_ENCOUNTERS[next].opponents.length;wave++)await finishWave(t);
    const after=t.progress.snapshot().nextIndex;assert.ok(after===null||after>next);
    if(after!==null){await t.action(0);await flush();assert.equal(t.story.snapshot().encounter.index,after,'continuation skips preserved clears');}
  });
  await check('every bonus recruit is announced, including at a region boundary',async()=>{
    const t=fresh();await t.begin();const missed=[];let bonuses=0;
    for(const encounter of STORY_ENCOUNTERS){
      for(let wave=0;wave<encounter.opponents.length;wave++){
        assert.equal(t.story.finishMatch(0),true);
        const bonus=wave===encounter.opponents.length-1?t.progress.lastBonus():null;
        assert.equal(t.story.onRoundEnd(0),true);
        const line=bonus&&`Bonus recruit: ${ROSTER[bonus].name}`;
        let seen=!!bonus&&t.$('journey-copy').textContent.includes(line);
        // A region boundary can play more than one cutscene (an ending, then the next region's arrival).
        for(let i=0;i<4&&t.skipCutscene();i++){await flush();seen||=!!bonus&&t.$('journey-copy').textContent.includes(line);}
        await flush();
        if(bonus){bonuses++;seen||=t.$('journey-copy').textContent.includes(line);if(!seen)missed.push(`${encounter.index+1}:${bonus}`);}
      }
      if(encounter.index<TOTAL-1){if(!t.skipCutscene()){await t.action(0);t.skipCutscene();}await flush();}
    }
    assert.ok(bonuses>0);assert.deepEqual(missed,[]);
  });
  await check('full installed route in normal and God Mode follows every wave and ends with a durable reward',async()=>{
    const outcomes=[];
    for(const testing of [false,true]){
      const t=fresh();t.setTesting(testing);await t.begin();
      for(const encounter of STORY_ENCOUNTERS){
        for(const opponent of encounter.opponents){assert.equal(t.story.snapshot().encounter.index,encounter.index);assert.equal(t.launches().at(-1).opponent,opponent);assert.equal(t.launches().at(-1).stage,encounter.stage);await finishWave(t);}
        assert.ok(t.progress.isCleared(encounter.index));if(encounter.index<TOTAL-1){if(t.skipCutscene())await flush();
          if(!t.story.isActive){await t.action(0);t.skipCutscene();await flush();}}
      }
      const restored=createStoryProgress(t.disk);assert.equal(restored.snapshot().completed,true);assert.equal(restored.snapshot().nextIndex,null);assert.equal(restored.snapshot().godModeUnlocked,true);
      for(const id of STORY_ENCOUNTERS.flatMap(e=>e.opponents))assert.equal(restored.isUnlocked(id),progressModule.isStoryRecruitable(id),id);
      outcomes.push(progressView(restored));
      const completed=progressView(t.progress);await t.begin();assert.equal(t.story.snapshot().encounter.index,0);await finishWave(t);
      assert.deepEqual(progressView(t.progress),completed,'replaying a cleared encounter retains the completion reward and all recruits');
    }
    assert.deepEqual(outcomes[0],outcomes[1]);
  });

  // Extract the real main hooks. Only browser/canvas/asset I/O is substituted.
  function integration({disk=storage(),clearCount=0,depth=false}={}) {
    const d=dom(),progress=createStoryProgress(disk);
    for(let i=0;i<clearCount;i++)clearNode(progress,i);
    const main=read('src/main.ts'),parsed=ts.createSourceFile('main.ts',main,ts.ScriptTarget.Latest,true);
    const names=['launchSelection','updateStage','returnToSelection','restart','updateGodModeLabel','setTestingGodMode','applyGodMode','closeSettings','storyQuote'];
    const functions=parsed.statements.filter(node=>ts.isFunctionDeclaration(node)&&names.includes(node.name?.text));
    assert.equal(functions.length,names.length,'all requested actual main hooks found');
    const start=main.indexOf('let resumeAfterJourney ='),end=main.indexOf("$('start').onclick = ",start);
    assert.ok(start>=0&&end>start,'actual createStoryMode hook block found');
    const code=compile(functions.map(node=>node.getText(parsed)).join('\n')+'\n'+main.slice(start,end));
    const fixture=new Function('dependencies',`
      const {createStoryMode,storyProgress,STAGES,ROSTER,$,createRoundPresentation,createState,STORY_ENCOUNTERS,STORY_OPPONENTS,storyLocationForEncounter,isFreePlayAddition,depthEnabled,enableMatchDepth,storyChapterRule,PLAYABLE_FIGHTERS,COMBAT_STYLES}=dependencies;
      const ONE_LOGIN=false,canPlayFighter=id=>storyProgress.isUnlocked(id),lockedFighter=()=> 'Defeat this fighter in story mode to recruit them.';
      let setup={fighter:'highsproto',opponent:'vela',stage:'ranch',mode:'guard',godMode:false};
      let online=null,queued2=0,storyBoss=null,storyBossArt=null,bootArtReady=true,leaveGeneration=0,overlayAction=null;const noteMissingControls=()=>{},beginPads=()=>{};const bossStarts=[],godModeChanges=[];const stopHiddenClock=()=>{};const audio={prepareFighters(){},prepareBed(){}};
      let matchCpuSkill=4,matchDifficultyAssist=false,matchFirstClear=false;
      let mode='guard',running=false,started=false,chosen='highsproto',opponent='vela',matchGodMode=false,matchEarnedGodMode=false,testingGodMode=false,matchTesting=false;
      const depthModifier='none',depthRoundStarts=[];let matchDepthOptions=null;
      const trainingFlag=false,trainingRecorder={stop(){}},tutorialCoach={begin(){}},menuSound=()=>{},noteMenuCue=()=>{};let training=null,koSlow=0,koSeen=false;
      let state=createState(),presentation=createRoundPresentation(),accumulator=0,queued=0,qaSingleStep=false,resumeAfterSettings=false,remapping=null;
      let selectedStage='ranch',selectedLocation=null,assetFailure=false,mapChoose=null;
      const held=new Set(),frames=[],qaEvents=[],assetRequests=[],versusCalls=[];let skippedVersus=0;
      const countdown={hide(){}};
      const storyAnimation={load:async()=>{},reset(){},clear(){},active:null};
      // The five transformed bosses keep their own rules; every other chapter-end rival now carries its chapter's modifier.
      const BOSS_FORMS=['nick','guest07','sproto943','vela','vaudream'];
      const storyAnimationPlan=(id,story)=>({intro:[],outro:[],...(story&&BOSS_FORMS.includes(id)?{form:'boss'}:{})});const loadStoryBossArt=async()=>null;
      const versus={show:(...ids)=>versusCalls.push(ids),hide(){},skip(){skippedVersus++;}};
      const dialogueJournal={mark:()=>false},hubUnlockLine=()=>null;
      const ensurePoseAtlases=async(ids)=>{assetRequests.push([...ids]);if(assetFailure)throw Error('asset failure');},ensurePowerArt=async()=>{};
      const setStage=id=>selectedStage=id,setActiveStoryLocation=value=>selectedLocation=value,loadStoryLocation=async()=>{};
      // updateStage now tells the pause-menu song pick the stage changed. This harness does not play audio.
      const fightSongs={movedTo(){},bedFor(){return 'synth';}};
      const stageRequests=[],stageErrors={};
      const loadStageArt=async(ids)=>{stageRequests.push([...ids]);},getStageArtStatus=()=>({errors:stageErrors});
      const partnerPicker={isOpen:false,choose:async id=>ROSTER[id].partner};
      const selection={isOpen:true,getSetup:()=>({...setup}),setSetup:next=>setup={...setup,...next},hide(){this.isOpen=false;},show(){this.isOpen=true;},setReady(){}};
      const mountCampaignMap=(_parent,_progress,choose)=>mapChoose=choose;
      const dialog=$('controls-dialog'),updateControls=()=>{};
      const start=()=>{if(dialog.open)return;running=true;started=true;$('overlay').hidden=true;};
      const showOverlay=()=>{running=false;$('overlay').hidden=false;};
      ${code}
      return {story,launchSelection,returnToSelection,restart,setTestingGodMode,closeSettings,
        setSelectedFighter(id){setup.fighter=id;},setSelectedGodMode(value){setup.godMode=value;},
        failStage(id,value=true){if(value)stageErrors[id]='load failure';else delete stageErrors[id];},
        setReady(value){$('start').disabled=!value;},failAssets(value=true){assetFailure=value;},
        openSettings(){resumeAfterSettings=running;running=false;dialog.open=true;},
        openResultSettings(){running=false;presentation.phase='result';dialog.open=true;resumeAfterSettings=false;$('overlay').hidden=false;},
        mapPick(index){if(!mapChoose)throw Error('Map not mounted');mapChoose(STORY_ENCOUNTERS[index]);},
        goOnline(){online={};leaveGeneration++;story.leaveStory();},
        inspect:()=>({started,overlayAction,setup,mode,matchDepthOptions,running,matchGodMode,matchTesting,state,selectedStage,selectedLocation,stageRequests,assetRequests,versusCalls,skippedVersus,selectionOpen:selection.isOpen})};
    `)({createStoryMode:hooks=>createStoryMode(hooks,progress),storyProgress:progress,STAGES,ROSTER,$:d.$,createRoundPresentation,createState,
      STORY_ENCOUNTERS,STORY_OPPONENTS:progressModule.STORY_OPPONENTS,storyLocationForEncounter,isFreePlayAddition,depthEnabled:depth,enableMatchDepth:core.enableMatchDepth,storyChapterRule,PLAYABLE_FIGHTERS,COMBAT_STYLES:core.COMBAT_STYLES});
    return {...d,...fixture,progress,disk,async begin(){d.$('story-worlds').onclick();await flush();await d.action(0);if(!d.skipCutscene())await d.action(0);await flush();}};
  }
  await check('failed launch preserves the active experimental match and replay options',async()=>{
    const t=integration({depth:true});
    assert.equal(await t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'ranch',mode:'cpu'}),true);
    const before=t.inspect(),options=before.matchDepthOptions;
    assert.ok(before.state.matchDepth);assert.deepEqual(options,{rounds:true,modifier:'none'});
    assert.equal(await t.launchSelection({fighter:STORY_ENCOUNTERS[1].opponent,opponent:'vela',stage:'bar',mode:'dummy'}),false);
    assert.equal(t.inspect().state,before.state);assert.equal(t.inspect().matchDepthOptions,options);
    t.failAssets();const savedError=console.error;console.error=()=>{};
    try{assert.equal(await t.launchSelection({fighter:'bront',opponent:'vela',stage:'bar',mode:'guard'}),false);}finally{console.error=savedError;}
    assert.equal(t.inspect().state,before.state);assert.equal(t.inspect().matchDepthOptions,options);
  });
  await check('actual main does not start a fight that finished loading after the player went back to the menu',async()=>{
    const t=integration(),before=t.inspect().state;
    const pending=t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'ranch',mode:'cpu'});
    t.returnToSelection();
    assert.equal(await pending,false);
    assert.equal(t.inspect().state,before,'no new round was set up');assert.equal(t.inspect().running,false);assert.equal(t.inspect().selectionOpen,true);
    assert.equal(await t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'ranch',mode:'cpu'}),true,'the next launch still works');
  });
  await check('a newer fight or an online match drops an older launch that is still loading',async()=>{
    let t=integration();
    const slow=t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'ranch',mode:'cpu'});
    const newer=t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'bar',mode:'dummy'});
    assert.equal(await slow,false);assert.equal(await newer,true);
    assert.equal(t.inspect().selectedStage,'bar');assert.equal(t.inspect().mode,'dummy');
    t=integration();const before=t.inspect().state;
    const local=t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'ranch',mode:'cpu'});t.goOnline();
    assert.equal(await local,false);assert.equal(t.inspect().state,before,'the online match keeps the screen');
    // The same for a story fight, which also must not open its load-failure screen over the match.
    t=integration();t.$('story-worlds').onclick();await flush();void t.action(0);if(!t.skipCutscene())void t.action(0);
    assert.equal(t.story.isLaunching,true);t.goOnline();await flush();
    assert.equal(t.story.isActive,false);assert.equal(t.story.isOpen,false);assert.equal(t.story.isLaunching,false);
  });
  await check('Settings opened while a fight loads starts the fight when it closes',async()=>{
    const t=integration(),loading=t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'ranch',mode:'cpu'});
    t.openSettings();assert.equal(await loading,true);assert.equal(t.inspect().running,false);
    t.closeSettings();assert.equal(t.inspect().running,true);
  });
  await check('leaving a story result never resumes a bout that cannot count',async()=>{
    for(const winner of [0,1]){
      const t=integration();await t.begin();await finishWave(t,winner);
      while(t.story.isOpen&&!t.$('journey-kicker').textContent.includes('ENCOUNTERS CLEARED'))t.escape();
      t.escape();assert.equal(t.story.isOpen,false);assert.equal(t.story.isActive,false);
      assert.equal(t.story.roundOver,winner===0?'won':'retry');assert.equal(t.inspect().running,false);
      const action=t.inspect().overlayAction;assert.equal(typeof action,'function');action();await flush();
      if(winner===0)assert.equal(t.story.isOpen,true,'back on the map');
      else{assert.equal(t.story.isActive,true);await finishWave(t);assert.ok(t.progress.isCleared(0),'the retry counts');}
    }
    // Esc twice in the cutscene between the two final bouts.
    const t=integration({disk:before(FINAL.index)});await t.begin();
    t.story.finishMatch(0);t.story.onRoundEnd(0);t.escape();t.escape();
    assert.equal(t.story.isOpen,false);assert.equal(t.story.roundOver,'retry');
    t.inspect().overlayAction();await flush();assert.equal(t.story.snapshot().opponent,FINAL.opponents[0]);
    t.returnToSelection();assert.equal(t.story.roundOver,null);
  });
  await check('a replay after the campaign is finished shows a normal win and leads to the next encounter',async()=>{
    const t=fresh(before(TOTAL));assert.equal(t.progress.snapshot().completed,true);
    await t.begin();await finishWave(t);
    assert.doesNotMatch(t.$('journey-title').textContent,/You beat Sproto Arena/);
    assert.ok(t.$('journey-actions').children[0].textContent.includes(ROSTER[STORY_ENCOUNTERS[1].opponent].name));
  });
  await check('an unreadable or newer save is kept aside before the first win replaces it',()=>{
    const KEY=progressModule.STORY_SAVE_KEY;
    for(const raw of ['{"version":3,"cleared":["story',JSON.stringify({version:5,cleared:['x']})]){
      const disk=storage({[KEY]:raw,[KEY+':backup']:'an earlier copy'}),p=createStoryProgress(disk);
      assert.equal(p.snapshot().setAside,true);assert.equal(disk.getItem(KEY),raw,'loading changes nothing');
      clearNode(p,0);clearNode(p,1);
      assert.equal(disk.getItem(KEY+':backup'),'an earlier copy');assert.equal(disk.getItem(KEY+':backup-2'),raw);assert.equal(disk.getItem(KEY+':backup-3'),null);
      assert.ok(createStoryProgress(disk).isCleared(1));
    }
    const clean=storage(),p=createStoryProgress(clean);clearNode(p,0);clearNode(p,1);
    assert.equal(p.snapshot().setAside,false);assert.equal(clean.getItem(KEY+':backup'),null);
  });
  await check('actual main rejects every unrecruited campaign P1 including former free-play additions',async()=>{
    const t=integration(),original=t.inspect().state;
    for(const id of progressModule.STORY_OPPONENTS){
      assert.equal(t.progress.isUnlocked(id),false,id+' starts locked');
      assert.equal(await t.launchSelection({fighter:id,opponent:'vela',stage:'ranch',mode:'cpu'}),false,id+' free-play launch gate');
      assert.equal(await t.launchSelection({fighter:id,opponent:'vela',stage:'ranch',mode:'cpu'},true),false,id+' story launch gate');
      assert.equal(t.inspect().state,original,'rejected launch must not replace the current state');
    }
  });
  await check('actual normal and God Mode wins recruit playable P1 fighters immediately and after reload',async()=>{
    for(const testing of [false,true]){
      const t=integration();if(testing)t.setTestingGodMode(true);await t.begin();await finishWave(t);t.returnToSelection();
      const recruit=STORY_ENCOUNTERS[0].opponent;assert.ok(t.progress.isUnlocked(recruit));
      assert.equal(await t.launchSelection({fighter:recruit,opponent:'vela',stage:'bar',mode:'cpu'}),true);
      assert.equal(t.inspect().state.fighters[0].id,recruit);assert.equal(!!t.inspect().state.godMode,testing);
      const restored=integration({disk:t.disk});assert.equal(await restored.launchSelection({fighter:recruit,opponent:'vela',stage:'bar',mode:'cpu'}),true);
      assert.equal(restored.inspect().state.fighters[0].id,recruit);
    }
  });
  await check('actual main refreshes stale saves before P1 launch without granting the next locked fighter',async()=>{
    const t=integration(),otherTab=createStoryProgress(t.disk);clearNode(otherTab,0);const recruit=STORY_ENCOUNTERS[0].opponent;
    assert.equal(t.progress.isUnlocked(recruit),false,'fixture starts stale');
    assert.equal(await t.launchSelection({fighter:recruit,opponent:'vela',stage:'bar',mode:'cpu'}),true);
    const before=t.inspect().state;assert.equal(await t.launchSelection({fighter:STORY_ENCOUNTERS[1].opponent,opponent:'vela',stage:'bar',mode:'cpu'}),false);assert.equal(t.inspect().state,before);
    assert.match(t.$('selection-announcement').textContent,/not recruited for P1/);
  });
  await check('actual story hook keeps locked previews open with useful recruitment feedback',async()=>{
    const t=integration(),locked=STORY_ENCOUNTERS[3].opponent,prior=t.inspect().state;
    t.setTestingGodMode(true);t.setSelectedFighter(locked);await t.begin();
    assert.equal(t.story.isOpen,true);assert.equal(t.story.isActive,false);assert.equal(t.inspect().state,prior);assert.equal(t.progress.snapshot().nextIndex,0);
    assert.match(t.$('journey-copy').textContent,/locked P1 preview/);assert.ok(t.$('journey-copy').textContent.includes(ROSTER[locked].name));
    t.setSelectedFighter(STARTER_FIGHTERS[0]);await t.action(0);await flush();assert.equal(t.story.isActive,true);assert.equal(t.inspect().state.fighters[0].id,'highsproto');assert.equal(t.inspect().state.godMode,true);
  });
  await check('actual main refills health, preserves hero and selects the correct regional scenery for each boss bout',async()=>{
    for(const encounter of [ART,NICK_JUICY,FINAL]){
      const t=integration({disk:before(encounter.index)});await t.begin();assert.equal(t.inspect().mode,'cpu');
      assert.equal(t.inspect().state.fighters[1].id,encounter.opponents[0]);
      assert.deepEqual(t.inspect().versusCalls.at(-1).slice(0,2),[t.inspect().state.fighters[0].id,encounter.opponents[0]]);
      assert.ok(t.inspect().versusCalls.at(-1).length<3||typeof t.inspect().versusCalls.at(-1)[2]==='string');
      const hero=t.inspect().state.fighters[0].id,location=t.inspect().selectedLocation?.id??null;
      t.inspect().state.fighters[0].hp=17;t.inspect().state.fighters[0].pips=2;
      await finishWave(t);
      assert.equal(t.inspect().state.fighters[1].id,encounter.opponents[1]);assert.equal(t.inspect().state.fighters[0].id,hero);
      assert.deepEqual(t.inspect().versusCalls.at(-1).slice(0,2),[hero,encounter.opponents[1]],'second bout gets its own correct versus portraits');
      assert.equal(t.inspect().state.fighters[0].hp,1000);assert.equal(t.inspect().state.fighters[0].pips,0);assert.equal(t.inspect().state.winner,null);
      assert.equal(t.inspect().selectedStage,encounter.stage);assert.equal(t.inspect().selectedLocation?.id??null,storyLocationForEncounter(encounter,STORY_ENCOUNTERS,1)?.id??null,'second wave uses its own regional scenery');
      assert.equal(t.progress.isCleared(encounter.index),false);assert.match(t.$('mode-label').textContent,/HEALTH REFILLED/);
      assert.ok(t.inspect().assetRequests[0].includes(encounter.opponents[0]));assert.ok(t.inspect().assetRequests[0].includes(encounter.opponents[1]),'preload both opponents');
      await finishWave(t);assert.ok(createStoryProgress(t.disk).isCleared(encounter.index));
    }
  });
  await check('Settings God Mode during any second wave preserves that bout and both wins still count',async()=>{
    for(const encounter of [ART,NICK_JUICY,FINAL]){
      const t=integration({disk:before(encounter.index)});await t.begin();await finishWave(t);
      assert.equal(t.inspect().state.fighters[1].id,encounter.opponents[1]);t.openSettings();t.setTestingGodMode(true);await flush();
      assert.equal(t.inspect().running,false,'do not simulate behind Settings');assert.equal(t.inspect().state.fighters[1].id,encounter.opponents[1]);assert.equal(t.inspect().state.godMode,true);
      t.closeSettings();assert.equal(t.inspect().running,true);assert.equal(t.$('overlay').hidden,true);
      await finishWave(t);assert.ok(createStoryProgress(t.disk).isCleared(encounter.index));
    }
  });
  await check('earned God Mode survives campaign gaps and works in story and free play',async()=>{
    let disk=storage({[LEGACY_STORY_SAVE_KEY]:JSON.stringify({version:1,cleared:LEGACY_STORY_OPPONENTS.map(id=>'story-v1-'+id),unlocked:['rivet','bront',...LEGACY_STORY_OPPONENTS]})});
    // A baseline roster has no inserted rivals. Give its earned v3 reward
    // an explicit new-route gap, while the expanded roster uses real migration.
    const migrated=createStoryProgress(disk).snapshot();
    if(migrated.completed)disk=storage({[progressModule.STORY_SAVE_KEY]:JSON.stringify({version:3,cleared:migrated.cleared.filter(id=>id!==STORY_ENCOUNTERS[0].id),unlocked:migrated.unlocked,godModeUnlocked:true})});
    const t=integration({disk});assert.equal(t.progress.snapshot().completed,false);assert.equal(t.progress.snapshot().godModeUnlocked,true);
    t.setSelectedGodMode(true);await t.begin();assert.equal(t.inspect().state.godMode,true);assert.equal(t.inspect().state.fighters[0].pips,3);
    const saved=progressView(t.progress);t.$('free-levels').onclick();await t.pick(STAGES.findIndex(s=>s.id==='ranch'));await flush();
    assert.equal(t.inspect().mode,'guard');assert.equal(t.inspect().state.godMode,true);assert.equal(t.story.finishMatch(0),false);assert.deepEqual(progressView(t.progress),saved);
  });
  await check('actual main story scenery follows the node and standalone arenas clear the variant',async()=>{
    const t=integration();await t.begin();const expected=storyLocationForEncounter(STORY_ENCOUNTERS[0],STORY_ENCOUNTERS);
    assert.equal(t.inspect().selectedLocation?.id,expected.id);assert.ok(t.$('stage-subtitle').textContent.includes(expected.title.toUpperCase()));
    assert.equal(t.inspect().skippedVersus,1,'the opening starts the countdown after launch');
    await t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'bar',mode:'dummy'});
    assert.equal(t.inspect().selectedLocation,null);assert.equal(t.inspect().selectedStage,'bar');assert.equal(t.story.isActive,false);
    assert.equal(t.inspect().skippedVersus,1,'standalone matches still show the versus preview');
  });
  await check('actual main asset failure preserves the current state and premature God Mode remains gated',async()=>{
    const t=integration();assert.equal(await t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'ranch',mode:'cpu',godMode:true}),true);
    assert.equal(t.inspect().matchGodMode,false);const prior=t.inspect().state;t.failAssets();
    const error=console.error;console.error=()=>{};try{assert.equal(await t.launchSelection({fighter:'bront',opponent:'vela',stage:'bar',mode:'guard'}),false);}finally{console.error=error;}
    assert.equal(t.inspect().state,prior);t.returnToSelection();assert.equal(t.story.isActive,false);
  });
  await check('all free-play catalogue entries launch their exact arena and clear story overrides',async()=>{
    const t=integration();await t.begin();const saved=progressView(t.progress);
    for(const entry of STAGES){
      assert.equal(await t.launchSelection({fighter:'highsproto',opponent:'vela',stage:entry.id,mode:'dummy'}),true,entry.id);
      assert.equal(t.inspect().selectedStage,entry.id);assert.equal(t.inspect().selectedLocation,null);
      assert.deepEqual(t.inspect().stageRequests.at(-1),[entry.id]);
      assert.equal(t.$('stage-title').textContent,entry.name.toUpperCase());
    }
    assert.deepEqual(progressView(t.progress),saved);
    const id='21-ranch-lantern-lit-barn',prior=t.inspect().state;
    t.failStage(id);assert.equal(await t.launchSelection({fighter:'highsproto',opponent:'vela',stage:id,mode:'cpu'}),false);
    assert.equal(t.inspect().state,prior);assert.match(t.$('selection-loading').textContent,/stage art could not load/);
    t.failStage(id,false);assert.equal(await t.launchSelection({fighter:'highsproto',opponent:'vela',stage:id,mode:'cpu'}),true);
    assert.equal(t.inspect().selectedStage,id);
  });
  await check('Settings testing toggle is immediate and preserves the fight and its result',async()=>{
    const t=integration();t.setTestingGodMode(true);await t.begin();assert.equal(t.inspect().state.godMode,true);assert.equal(t.inspect().state.fighters[0].pips,3);assert.match(t.$('mode-label').textContent,/GOD MODE TEST/);
    t.inspect().state.fighters[0].hp=30;t.openSettings();t.setTestingGodMode(false);await flush();assert.equal(t.inspect().running,false);
    t.closeSettings();assert.equal(t.inspect().state.fighters[0].hp,30);assert.equal(!!t.inspect().state.godMode,false);assert.equal(t.inspect().running,true);
    assert.doesNotMatch(t.$('mode-label').textContent,/GOD MODE/);
    t.returnToSelection();await t.launchSelection({fighter:'highsproto',opponent:'vela',stage:'bar',mode:'cpu'});
    t.openResultSettings();t.setTestingGodMode(true);assert.equal(t.inspect().running,false);t.closeSettings();assert.equal(t.inspect().running,false);assert.equal(t.$('overlay').hidden,false);assert.equal(t.inspect().state.fighters[0].hp,1000);
  });

  await check('God Mode prevents melee, spit and throw damage while normal combat remains vulnerable',()=>{
    for(const attack of ['light','bolt','grab'])for(const godMode of [false,true]){
      const state=createState('rivet','cpu','bront');if(godMode)state.godMode=true;
      state.fighters[0].x=500;state.fighters[1].x=attack==='bolt'?690:550;
      for(let frame=0;frame<180;frame++)step(state,[0,frame===0?A[attack]:0]);
      if(godMode){assert.equal(state.fighters[0].hp,1000,attack);assert.equal(state.fighters[0].pips,3);}else assert.ok(state.fighters[0].hp<1000,attack+' normal damage');
    }
    const state=createState('rivet','cpu','vela');state.godMode=true;state.fighters[0].pips=3;step(state,[A.special,0]);assert.equal(state.fighters[0].move?.id,'special');assert.equal(state.fighters[0].pips,3);
  });
  await check('God Mode permits enemy KO and deterministic frame-indexed replay',()=>{
    const a=createState('rivet','cpu','vela');a.godMode=true;a.fighters[0].pips=3;const b=structuredClone(a),inputs=[];
    for(let frame=0;frame<6000&&a.winner===null;frame++){const input=[frame%60===0?A.bolt:0,0];inputs.push(input);step(a,input);}
    for(const input of inputs)step(b,input);assert.deepEqual(a,b);assert.equal(a.winner,0);assert.equal(a.fighters[0].hp,1000);
  });
  console.log(`${checks} campaign/controller/main integration checks passed for ${TOTAL} nodes / ${STORY_ENCOUNTERS.flatMap(e=>e.opponents).length} opponents. Stub DOM and in-memory saves only.`);
} finally {
  rmSync(temp,{recursive:true,force:true});
}
