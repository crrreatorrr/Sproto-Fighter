// WP4 UI cues (docs/audio/SOUND_ARCHITECTURE.md §4.6, §7): ids, trigger files and the event channel.
import {afterEach,describe,expect,it,vi} from 'vitest';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SOUND_IDS,type AudioEngineV2,type SoundId} from '../src/audioTypes';
import {UI_SOUND_EVENT,UI_SOUND_EXCEPTIONS,UI_SOUND_IDS,installUiSounds,uiSound,type UiSoundDetail} from '../src/uiSounds';

const root=new URL('../',import.meta.url);
const read=(path:string)=>readFileSync(new URL(path,root),'utf8');
const manifest=JSON.parse(read('docs/audio/sound_manifest.json')) as {sounds:{id:string;bus:string}[]};
const bus=new Map(manifest.sounds.map(sound=>[sound.id,sound.bus]));
const sources=(dir:string):string[]=>readdirSync(dir).flatMap(name=>{const path=join(dir,name);return statSync(path).isDirectory()?sources(path):/\.tsx?$/.test(name)?[path]:[];});
const srcDir=fileURLToPath(new URL('../src',import.meta.url));

afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

describe('UI sound ids',()=>{
 it('every UI_SOUND_IDS id is a catalog id on the ui bus, or a listed music / voice exception',()=>{
  const ids:readonly SoundId[]=UI_SOUND_IDS;
  for(const id of ids){
   expect(SOUND_IDS,id).toContain(id);
   if(UI_SOUND_EXCEPTIONS.includes(id as never))expect(['music','voice'],id).toContain(bus.get(id));
   else expect(bus.get(id),id).toBe('ui');
  }
  expect(UI_SOUND_EXCEPTIONS).toEqual(['mus_stinger_chapter_clear']);
 });
 it('covers every ui-bus manifest id except ui_select (main.ts\'s generic focus click) and the synth placeholders',()=>{
  const uiBus=manifest.sounds.filter(sound=>sound.bus==='ui').map(sound=>sound.id).filter(id=>id!=='ui_select'&&!id.startsWith('synth_'));
  expect([...uiBus].sort()).toEqual(UI_SOUND_IDS.filter(id=>!UI_SOUND_EXCEPTIONS.includes(id)).sort());
 });
 it('uiSounds.ts imports nothing, so the menu files and their node harnesses never load the audio graph',()=>{
  expect(read('src/uiSounds.ts')).not.toMatch(/^\s*import\b/m);
 });
 it('an AudioEngineV2 is accepted as the sink',()=>{
  const engine:Pick<AudioEngineV2,'playId'>={playId:()=>{}};
  expect(typeof installUiSounds(engine,()=>true)).toBe('function');
 });
});

describe('trigger files',()=>{
 // §4.6 rows whose trigger lives outside main.ts. Pause, match found, connection lost, countdown tick, the generic
 // confirm / back and the hub reward toast are main.ts hooks for the WP2 integration step.
 const triggers:Record<string,readonly string[]>={
  'src/selectionMenu.ts':['ui_cursor','ui_back','ui_confirm','ui_lock_in','ui_random_roll'],
  'src/partnerPicker.ts':['ui_cursor','ui_back','ui_lock_in'],
  'src/versusScreen.ts':['ui_versus_slam'],
  'src/campaignMap.ts':['ui_map_node_select'],
  'src/storyMode.ts':['mus_stinger_chapter_clear','ui_chapter_unlock','ui_result_tally','ui_reward_chime'],
  'src/storyCutscene.ts':['ui_cutscene_swoosh','ui_dialog_blip'],
 };
 for(const [file,ids] of Object.entries(triggers))it(file+' dispatches '+ids.join(', '),()=>{
  const source=read(file);
  for(const id of ids)expect(source,id).toMatch(new RegExp(`uiSound\\('${id}'[,)]`));
  expect(source).toMatch(/import\s*\{\s*uiSound\s*\}\s*from '\.\/uiSounds'/);
 });
 it('every uiSound(\'…\') literal in src/ is a UI sound id',()=>{
  const used=new Set<string>();
  for(const path of sources(srcDir))for(const match of readFileSync(path,'utf8').matchAll(/\buiSound\(\s*'([^']+)'/g))used.add(match[1]);
  expect(used.size).toBeGreaterThan(10);
  for(const id of used)expect(UI_SOUND_IDS as readonly string[],id).toContain(id);
 });
 it('roster and partner cursor moves carry legacy menuMove, so audio-smoke still sees lastSound === "menuMove"',()=>{
  for(const path of sources(srcDir))for(const match of readFileSync(path,'utf8').matchAll(/\buiSound\('ui_cursor'([^)]*)\)/g))
   expect(match[1],path).toMatch(/legacy:\s*'menuMove'/);
  expect(read('src/selectionMenu.ts')).toMatch(/function navigate\(direction:string\)\{uiSound\('ui_cursor',\{legacy:'menuMove'\}\);/);
 });
 it('specific cues go before the focus call that would otherwise play the generic click',()=>{
  const card=read('src/versusScreen.ts'),show=card.slice(card.indexOf('  show(player'),card.indexOf('  /** Always consumes the frame'));
  expect(show).toContain("uiSound('ui_versus_slam')");expect(show.indexOf("uiSound('ui_versus_slam')")).toBeLessThan(show.indexOf('skip.focus('));
  expect(read('src/campaignMap.ts')).toMatch(/const focus=\(index:number\)=>\{uiSound\('ui_map_node_select'\);select\(index,true\);buttons\[selected\]\.focus/);
 });
 it('storyMode leaves the music carry alone',()=>{
  const story=read('src/storyMode.ts');
  const carry=story.slice(story.indexOf('get musicCarry()'),story.indexOf('retryMatch()'));
  expect(carry).not.toContain('uiSound');
 });
});

describe('event channel',()=>{
 const withDocument=()=>{const target=new EventTarget();vi.stubGlobal('document',target);return target;};
 it('uiSound dispatches one CustomEvent with the id and options',()=>{
  const target=withDocument(),seen:UiSoundDetail[]=[];
  target.addEventListener(UI_SOUND_EVENT,event=>seen.push((event as CustomEvent<UiSoundDetail>).detail));
  uiSound('ui_cursor',{legacy:'menuMove'});uiSound('ui_chapter_unlock',{delay:1.2});
  expect(seen).toEqual([{id:'ui_cursor',legacy:'menuMove'},{id:'ui_chapter_unlock',delay:1.2}]);
 });
 it('installUiSounds plays through playId while the gate is open, and uninstalls',()=>{
  withDocument();const played:[string,unknown][]=[];let open=true;
  const engine:Pick<AudioEngineV2,'playId'>={playId:(id,options)=>{played.push([id,options]);}};
  const uninstall=installUiSounds(engine,()=>open);
  uiSound('ui_lock_in');uiSound('ui_cursor',{legacy:'menuMove',volume:.8});
  open=false;uiSound('ui_back');open=true;
  document.dispatchEvent(new CustomEvent(UI_SOUND_EVENT,{detail:{id:'sfx_jump'}}));
  document.dispatchEvent(new CustomEvent(UI_SOUND_EVENT));
  uninstall();uiSound('ui_confirm');
  expect(played).toEqual([['ui_lock_in',{}],['ui_cursor',{legacy:'menuMove',volume:.8}]]);
 });
 it('survives a throwing engine or gate, and drops malformed options',()=>{
  withDocument();const played:[string,unknown][]=[];
  const uninstallBad=installUiSounds({playId(){throw new Error('engine down');}},()=>true);
  const uninstallGate=installUiSounds({playId(){}},()=>{throw new Error('gate');});
  expect(()=>uiSound('ui_confirm')).not.toThrow();
  uninstallBad();uninstallGate();
  const uninstall=installUiSounds({playId:(id,options)=>{played.push([id,options]);}},()=>true);
  uiSound('ui_cursor',{volume:NaN,rate:-1,delay:-2,pan:5,legacy:'nope' as never});
  document.dispatchEvent(new CustomEvent(UI_SOUND_EVENT,{detail:'ui_cursor'}));
  document.dispatchEvent(new CustomEvent(UI_SOUND_EVENT,{detail:{id:'ui_back',volume:9,delay:.1,rate:1.1}}));
  uninstall();
  expect(played).toEqual([['ui_cursor',{pan:1}],['ui_back',{volume:1.5,delay:.1,rate:1.1}]]);
 });
 it('does nothing without a DOM',()=>{
  vi.stubGlobal('document',undefined);
  expect(()=>uiSound('ui_confirm')).not.toThrow();
  expect(()=>installUiSounds({playId(){}},()=>true)()).not.toThrow();
 });
});

describe('cutscene typewriter',()=>{
 class Fake{
  attributes=new Map<string,string>();hidden=false;textContent='';children:unknown[]=[];onclick:(()=>void)|null=null;innerHTML='';parts=new Map<string,Fake>();
  setAttribute(k:string,v:string){this.attributes.set(k,v);}getAttribute(k:string){return this.attributes.get(k)??null;}removeAttribute(k:string){this.attributes.delete(k);}
  replaceChildren(...c:unknown[]){this.children=c;}querySelector(s:string){let part=this.parts.get(s);if(!part)this.parts.set(s,part=new Fake());return part;}
 }
 it('blips at most once per 60 ms, only on typed characters, and swooshes on each panel advance',async()=>{
  vi.useFakeTimers({toFake:['setInterval','clearInterval','setTimeout','clearTimeout','performance','Date']});
  const target=new EventTarget();
  vi.stubGlobal('document',Object.assign(target,{createElement:()=>new Fake(),querySelector:()=>null}));
  vi.stubGlobal('window',globalThis);
  vi.stubGlobal('matchMedia',()=>({matches:false}));
  vi.stubGlobal('Image',class{complete=true;naturalWidth=10;hidden=false;alt='';fetchPriority='';src='';onload=null;onerror=null;});
  const heard:{id:string;at:number}[]=[];
  target.addEventListener(UI_SOUND_EVENT,event=>heard.push({id:(event as CustomEvent<UiSoundDetail>).detail.id,at:performance.now()}));
  const {mountStoryCutscene}=await import('../src/storyCutscene');
  const advance=new Fake(),line='Up the hill we go, rival';let finished=0;
  mountStoryCutscene(new Fake() as never,advance as never,{folder:'x',speaker:'S',panels:[{art:'a',description:'',line},{art:'b',description:'',line:'Done.'}]},()=>{finished++;});
  vi.advanceTimersByTime(38*(line.length+5));
  const blips=heard.filter(h=>h.id==='ui_dialog_blip');
  expect(blips.length).toBeGreaterThan(5);
  expect(blips.length).toBeLessThanOrEqual(Math.ceil(line.length/2));
  for(let i=1;i<blips.length;i++)expect(blips[i].at-blips[i-1].at).toBeGreaterThanOrEqual(60);
  heard.length=0;vi.advanceTimersByTime(500);expect(heard).toEqual([]);
  advance.onclick!();expect(heard.map(h=>h.id)).toEqual(['ui_cutscene_swoosh']);
  vi.advanceTimersByTime(1000);heard.length=0;
  advance.onclick!();expect(finished).toBe(1);expect(heard).toEqual([]);
 });
});
