// Browser check for src/audio.ts: no audio context exists before the player does anything,
// the first input unlocks it, menu feedback then plays, the recorded menu theme loops
// for 57.6s without restarting when options opens, and the volume sliders save.
// The Trenches fight theme is a recorded loop. This checks that it starts, wraps on the
// musical length, and stops when the player leaves. It cannot tell how anything sounds.
// Engine v2 (docs/audio/SOUND_ARCHITECTURE.md §8): decoded catalog-clip memory (clipMB) at boot, in a fight, on the
// story map and in a story boss fight; the zone ambience in a fight and gone after it; a hidden tab suspends the
// context; the music director keeps the intensity layer off at FIGHT! in a classic fight; and the fight bed still
// follows the music slider times its trim (the director's ducks are separate nodes).
// Integration (src/main.ts, src/audioGuard.ts): a keydown alone unlocks sound; Mute in settings persists across a
// reload and survives a slider move; pausing a fight plays ui_pause_open once and low-passes and ducks the bed,
// resuming plays ui_pause_close once and lifts both; no audio error was caught by the guard.
// Slow devices: with 40 ms of work before every focus move, one press (pausing, resuming, Escape in Settings, opening the
// story map from the partner screen) still plays one sound, and a cursor move straight after a slow pause plays its own.
import {chromium} from 'playwright';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
// No HMR: a source edit during the run must not reload the page under the checks.
const server=process.env.BASE_URL?null:await createServer({server:{host:'127.0.0.1',port:Number(process.env.QA_PORT)||0,strictPort:!!process.env.QA_PORT,hmr:false},logLevel:'error'});
if(server)await server.listen();
const base=process.env.BASE_URL||'http://127.0.0.1:'+server.httpServer.address().port+'/';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined}).catch(async error=>{await server?.close();throw error;});
const page=await browser.newPage({viewport:{width:1400,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
let checks=0;const check=(name,ok)=>{assert.ok(ok,name);checks++;console.log('PASS:',name);};
// Decoded catalog-clip ceilings in MB (lead overrides of §8). Boot and story grew by the boot-scope movement, crowd,
// timer and UI clips (~5.3 MB of PCM for the 2026-12-14 batch, ~1.7 MB more when the rest of the UI set lands).
const CLIP_MB={boot:16,fight:52,boss:64,story:40};
const ready=()=>page.waitForFunction(()=>window.neonRelay&&document.querySelector('#start-fight')?.disabled===false,null,{timeout:60000});
/** Pretend the tab was hidden or shown: the page reads document.hidden in its visibilitychange listener. */
/** Press Escape inside one task, so the played count before and after covers only what the pause handler itself played. */
const escapeOnce=()=>page.evaluate(()=>{
 const before=window.neonRelay.audioStatus().played;
 (document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));
 (document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keyup',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));
 const after=window.neonRelay.audioStatus();
 return {played:after.played-before,lastId:after.lastId};
});
/** Act like a slow phone: every focus the page moves comes after this many milliseconds of work. 0 puts it back. */
const slowFocus=ms=>page.evaluate(ms=>{
 const proto=HTMLElement.prototype,real=window.__realFocus??=proto.focus;
 proto.focus=ms?function(options){const until=performance.now()+ms;while(performance.now()<until);return real.call(this,options);}:real;
},ms);
/** What one real event of the player's plays, from before the page's first listener hears it to after its last one. */
const heardDuring=async(type,act)=>{
 await page.evaluate(type=>{
  window.__heard=null;let before=0;
  window.addEventListener(type,()=>{before=window.neonRelay.audioStatus().played;},{capture:true,once:true});
  window.addEventListener(type,()=>{const after=window.neonRelay.audioStatus();window.__heard={played:after.played-before,lastId:after.lastId};},{once:true});
 },type);
 await act();
 return (await page.waitForFunction(()=>window.__heard,null,{timeout:5000})).jsonValue();
};
const setHidden=hidden=>page.evaluate(hidden=>{
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});
 Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>hidden?'hidden':'visible'});
 document.dispatchEvent(new Event('visibilitychange'));
},hidden);
try{
 await page.goto(base);
 await page.waitForFunction(()=>window.neonRelay&&document.querySelector('#start-fight')?.disabled===false,null,{timeout:60000});
 const status=()=>page.evaluate(()=>window.neonRelay.audioStatus());
 const before=await status();
 check('no audio context is created before the first input',before.context==='none'&&before.played===0);
 check('the menu loop is already selected, waiting for the unlock',before.track==='menu');
 await page.keyboard.press('ArrowRight');
 await page.waitForFunction(()=>window.neonRelay.audioStatus().unlocked,null,{timeout:5000});
 check('the first keydown alone (no click or tap) unlocks the context',(await status()).context==='running');
 await page.waitForFunction(()=>{const s=window.neonRelay.audioStatus();return s.combatSharedClips>=10&&s.combatShared===s.combatSharedClips;},null,{timeout:15000});
 check('shared combat clips are decoded before a fight so hits are not late',(await status()).combatShared===(await status()).combatSharedClips);
 check('fight themes are not downloaded at boot',(await status()).bedsHeld===0);
 const boot=await status();
 check(`boot holds at most ${CLIP_MB.boot} MB of decoded clips (${boot.clipMB} MB) and no zone scope`,boot.clipMB<=CLIP_MB.boot&&!boot.scopes.some(scope=>scope.startsWith('zone:')));
 const unlocked=(await status()).played;
 await page.focus('#start-fight');await page.waitForTimeout(120);
 await page.keyboard.press('ArrowUp');await page.waitForTimeout(120);
 const moved=await status();
 check('menu movement plays feedback once unlocked',moved.played>unlocked&&moved.lastSound==='menuMove');
 const burstAt=(await status()).played;
 for(let i=0;i<4;i++){await page.keyboard.press('ArrowDown');await page.waitForTimeout(40);}
 check('fast menu moves each retrigger the click',(await status()).played>=burstAt+4);
 await page.waitForFunction(()=>{
  const loop=window.neonRelay.audioStatus().menuLoop;
  return !!loop&&Math.abs(loop.end-loop.start-57.6)<0.001;
 },null,{timeout:8000});
 const looped=await status();
 check('the menu theme loops for 30 bars with encoder padding trimmed',Math.abs(looped.menuLoop.end-looped.menuLoop.start-57.6)<0.001&&looped.menuStarts>=1);
 await page.click('#settings');
 await page.waitForSelector('#controls-dialog[open]');
 const duringOptions=await status();
 check('opening options does not restart the menu theme',duringOptions.track==='menu'&&duringOptions.menuStarts===looped.menuStarts);
 check('settings has a labelled Mute checkbox next to the sliders, off by default',await page.$eval('#volume-muted',box=>box.type==='checkbox'&&!box.checked&&!!box.closest('label')?.textContent?.includes('Mute')&&!!box.closest('.sound-settings')));
 await page.click('#volume-muted');
 check('Mute is saved on this browser',(await page.evaluate(()=>JSON.parse(localStorage.getItem('sproto-arena-audio')))).muted===true);
 await page.$eval('#volume-music',slider=>{slider.value='20';slider.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.$eval('#volume-sfx',slider=>{slider.value='0';slider.dispatchEvent(new Event('input',{bubbles:true}));});
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('sproto-arena-audio')));
 check('volume sliders save on this browser',saved.music===.2&&saved.sfx===0&&saved.master===.8);
 check('moving a slider while muted keeps mute on',saved.muted===true&&await page.$eval('#volume-muted',box=>box.checked));
 const muted=(await status()).played;
 await page.click('#close-settings');await page.focus('#start-fight');await page.keyboard.press('ArrowUp');await page.waitForTimeout(120);
 check('effects at zero volume play nothing',(await status()).played===muted);
 await page.click('#start-fight');
 await page.waitForSelector('#partner-picker:not([hidden])',{timeout:15000});
 const picking=await status();
 check('partner select keeps the same menu theme',picking.track==='menu'&&picking.menuStarts===looped.menuStarts&&!!picking.menuLoop);
 await page.click('#partner-confirm');
 await page.waitForFunction(()=>{const s=window.neonRelay.audioStatus();return s.track==='fight'&&!s.menuLoop;},null,{timeout:30000});
 check('starting a fight fades the menu theme out',true);
 await page.reload();
 await page.waitForFunction(()=>window.neonRelay&&document.querySelector('#start-fight')?.disabled===false,null,{timeout:60000});
 check('saved volumes are restored after a reload',await page.$eval('#volume-music',slider=>slider.value)==='20');
 check('Mute is still on after a reload',await page.$eval('#volume-muted',box=>box.checked)&&(await page.evaluate(()=>JSON.parse(localStorage.getItem('sproto-arena-audio')))).muted===true);
 // Unmute, and bring effects back so the pause cues below are heard (and counted).
 await page.click('#settings');await page.waitForSelector('#controls-dialog[open]');
 await page.click('#volume-muted');
 await page.$eval('#volume-sfx',slider=>{slider.value='70';slider.dispatchEvent(new Event('input',{bubbles:true}));});
 check('unmuting is saved',await page.evaluate(()=>JSON.parse(localStorage.getItem('sproto-arena-audio')).muted!==true));
 await page.click('#close-settings');
 await page.keyboard.press('ArrowRight');
 await page.waitForFunction(()=>window.neonRelay.audioStatus().unlocked,null,{timeout:5000});
 await page.click('#zone-rail button[data-zone="trenches"]');
 const duringMenu=await status();
 check('choosing Trenches does not start the fight theme while the menu is open',duringMenu.track==='menu'&&duringMenu.fightLoop===null);
 await page.click('#start-fight');
 await page.waitForSelector('#partner-confirm',{timeout:15000});
 check('the partner screen is still the menu, so the fight theme stays stopped',(await status()).track==='menu');
 await page.click('#partner-confirm');
 await page.waitForFunction(()=>{
  const audio=window.neonRelay.audioStatus();
  return audio.track==='fight'&&audio.fightBed==='trenches'&&audio.fightLoop&&audio.fightLoop.end>audio.fightLoop.start;
 },null,{timeout:60000});
 const playing=await status();
 check('a fight holds at most its own theme and one other in memory',playing.fightBedLoaded&&playing.bedsHeld<=2);
 await page.waitForFunction(()=>{const s=window.neonRelay.audioStatus();return s.combatClips>s.combatSharedClips&&s.combatReady===s.combatClips;},null,{timeout:15000});
 check('the fighters\' own Team Special clips are loaded and decoded during their fight',true);
 const span=playing.fightLoop.end-playing.fightLoop.start;
 check('a Trenches fight plays the recorded loop for the musical length',playing.fightLoop.start===0&&Math.abs(span-360)<1e-3&&playing.fightStarts===1);
 const seam=await page.evaluate(async()=>{
  const loop=window.neonRelay.audioStatus().fightLoop;
  const ctx=new AudioContext({sampleRate:loop.rate});
  const buf=await ctx.decodeAudioData(await (await fetch('audio/music/trenches_fight_loop_6min.mp3')).arrayBuffer());
  const channel=buf.getChannelData(0);
  const start=Math.round(loop.start*buf.sampleRate), end=Math.round(loop.end*buf.sampleRate);
  const deltas=[];
  for(let i=Math.max(1,end-400);i<end;i++)deltas.push(Math.abs(channel[i]-channel[i-1]));
  deltas.sort((a,b)=>a-b);
  const p95=deltas[Math.floor(deltas.length*0.95)]||0;
  const jump=Math.abs(channel[end-1]-channel[start]);
  await ctx.close();
  return {samples:buf.length,start,end,jump,p95,rate:buf.sampleRate};
 });
 check('the loop points sit inside the decoded buffer',seam.samples===playing.fightLoop.samples&&seam.end<=seam.samples&&seam.end>seam.start);
 check('the wrap is no louder than a normal sample step',seam.jump<=seam.p95*2.5+1e-4);
 await page.$eval('#volume-music',slider=>{slider.value='0';slider.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.waitForFunction(()=>{const level=window.neonRelay.audioStatus().fightMusic;return level!==null&&level<0.02;},null,{timeout:2000});
 check('the music slider mutes the Trenches theme',(await status()).fightMusic<0.02);
 await page.$eval('#volume-music',slider=>{slider.value='20';slider.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.waitForFunction(()=>Math.abs(window.neonRelay.audioStatus().fightMusic-.2)<.02,null,{timeout:2000}).catch(()=>undefined);
 check('the director leaves the fight level to the slider and trim (Trenches trim 1)',Math.abs((await status()).fightMusic-.2)<.02);
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('.versus-screen')?.hidden!==false,null,{timeout:5000});
 const afterIntro=await status();
 check('the matchup screen does not restart the Trenches loop',afterIntro.track==='fight'&&afterIntro.fightStarts===1&&afterIntro.fightLoop);
 await page.waitForFunction(()=>document.querySelector('.fight-countdown:not([hidden]) strong')?.textContent==='FIGHT!',null,{timeout:10000});
 const atFight=await status();
 check(`a classic fight has no intensity layer at FIGHT! (director ${atFight.director})`,atFight.layer===null&&atFight.director==='fight');
 await page.waitForFunction(()=>window.neonRelay.audioStatus().ambience==='amb_trenches',null,{timeout:15000}).catch(()=>undefined);
 const inFight=await status();
 check('a Trenches fight plays the Trenches ambience under the bed',inFight.ambience==='amb_trenches');
 check(`a Trenches fight requires its zone scope and holds at most ${CLIP_MB.fight} MB of decoded clips (${inFight.clipMB} MB)`,inFight.scopes.includes('zone:trenches')&&inFight.clipMB<=CLIP_MB.fight);
 await page.waitForFunction(()=>window.neonRelay.audioStatus().lowpassHz>15000,null,{timeout:3000}).catch(()=>undefined);
 const paused=await escapeOnce();
 check(`pausing plays ui_pause_open once and nothing else (${paused.played} played, last ${paused.lastId})`,paused.played===1&&paused.lastId==='ui_pause_open');
 await page.waitForFunction(()=>{const s=window.neonRelay.audioStatus();return s.lowpassHz<2500&&s.duckDb.scene<=-4;},null,{timeout:3000}).catch(()=>undefined);
 const whilePaused=await status();
 check(`a paused fight low-passes and ducks the bed (${whilePaused.lowpassHz} Hz, ${whilePaused.duckDb.scene.toFixed(1)} dB)`,whilePaused.lowpassHz<2500&&whilePaused.duckDb.scene<=-4);
 const resumed=await escapeOnce();
 check(`resuming plays ui_pause_close once (${resumed.played} played, last ${resumed.lastId})`,resumed.played===1&&resumed.lastId==='ui_pause_close');
 await page.waitForFunction(()=>{const s=window.neonRelay.audioStatus();return s.lowpassHz>15000&&s.duckDb.scene>-1;},null,{timeout:3000}).catch(()=>undefined);
 const afterResume=await status();
 check(`resuming lifts the low-pass and the duck (${afterResume.lowpassHz} Hz, ${afterResume.duckDb.scene.toFixed(1)} dB)`,afterResume.lowpassHz>15000&&afterResume.duckDb.scene>-1);
 // The same presses on a slow device: whether a sound belongs to the press is not a question of time.
 const once=(name,heard,id)=>check(`on a slow device ${name} plays ${id} once and nothing else (${heard.played} played, last ${heard.lastId})`,heard.played===1&&heard.lastId===id);
 await slowFocus(40);
 once('pausing with Escape',await escapeOnce(),'ui_pause_open');
 once('a cursor move straight after it',await heardDuring('keydown',()=>page.keyboard.press('ArrowDown')),'ui_select');
 // Back on Resume, where a pause leaves the focus: the click then moves no focus and only its own cue may sound.
 await page.keyboard.press('ArrowUp');await page.waitForFunction(()=>document.activeElement?.id==='start',null,{timeout:2000});
 once('resuming with a click',await heardDuring('click',()=>page.click('#start')),'ui_pause_close');
 await page.focus('#pause');
 once('pausing with the Pause button',await heardDuring('click',()=>page.keyboard.press('Enter')),'ui_pause_open');
 await page.click('#overlay-settings');await page.waitForSelector('#controls-dialog[open]');
 await page.click('#settings-controls');await page.waitForSelector('#controls-back:visible');
 await page.waitForTimeout(120);
 const inControls=(await status()).played;
 await page.keyboard.press('Escape');await page.waitForSelector('#settings-controls:visible');await page.waitForTimeout(120);
 const backOnce=await status();
 once('Escape back to Settings',{played:backOnce.played-inControls,lastId:backOnce.lastId},'ui_back');
 await page.keyboard.press('Escape');await page.waitForSelector('#controls-dialog',{state:'hidden'});
 await slowFocus(0);
 await page.click('#back-select');
 await page.waitForFunction(()=>window.neonRelay.audioStatus().track==='menu'&&window.neonRelay.audioStatus().fightLoop===null,null,{timeout:5000});
 const left=await status();
 check('leaving the fight stops the Trenches theme',left.track==='menu'&&left.fightLoop===null&&left.fightStarts===1);
 await page.waitForFunction(max=>{const s=window.neonRelay.audioStatus();return s.ambience===null&&s.clipMB<=max;},CLIP_MB.boot,{timeout:2000}).catch(()=>undefined);
 const afterLeaving=await status();
 check(`within 2 s of leaving, the ambience stops and decoded clips drop back to ${CLIP_MB.boot} MB or less (${afterLeaving.clipMB} MB, ambience ${afterLeaving.ambience}, scopes ${afterLeaving.scopes.join(' ')})`,afterLeaving.ambience===null&&afterLeaving.clipMB<=CLIP_MB.boot);
 await setHidden(true);
 await page.waitForFunction(()=>window.neonRelay.audioStatus().context==='suspended',null,{timeout:3000}).catch(()=>undefined);
 check('a hidden tab suspends the audio context',(await status()).context==='suspended');
 await setHidden(false);
 await page.waitForFunction(()=>window.neonRelay.audioStatus().context==='running',null,{timeout:3000}).catch(()=>undefined);
 check('showing the tab again resumes it',(await status()).context==='running');
 const grooves=[
  {zone:'yacht',bed:'yacht',seconds:368.64,gain:10**(0.4/20),seam:true,file:'audio/music/yacht_groove_loop_6min.mp3'},
  {zone:'circuit',bed:'city',seconds:368.64,gain:1,seam:true,file:'audio/music/city_house_loop_6min.mp3'},
  {zone:'throne',bed:'castle',seconds:368.64,gain:1,seam:true,file:'audio/music/castle_vampire_loop_6min.mp3'},
  {zone:'verse',bed:'verse',seconds:368.64,gain:1,seam:true,file:'audio/music/verse_alien_loop_6min.mp3'},
  {zone:'bar',bed:'bar',seconds:307.2,gain:1,seam:true,file:'audio/music/bar_rock_loop_5min.mp3'},
  {zone:'ranch',bed:'ranch',seconds:368.64,gain:1,seam:true,file:'audio/music/ranch_country_loop_6min.mp3'},
  {zone:'hatchery',bed:'hatchery',seconds:368.64,gain:10**(-0.5/20),seam:true,file:'audio/music/hatchery_alien_loop_6min.mp3'},
 ];
 for(const spec of grooves){
  await page.click(`#zone-rail button[data-zone="${spec.zone}"]`);
  await page.click('#start-fight');
  await page.waitForSelector('#partner-confirm',{timeout:15000});
  await page.click('#partner-confirm');
  await page.waitForFunction(bed=>{
   const audio=window.neonRelay.audioStatus();
   return audio.track==='fight'&&audio.fightBed===bed&&audio.fightLoop&&audio.fightLoop.end>audio.fightLoop.start;
  },spec.bed,{timeout:60000});
  const playing=await status();
  const span=playing.fightLoop.end-playing.fightLoop.start;
  const musical=Math.min(spec.seconds, playing.fightLoop.samples/playing.fightLoop.rate);
  check(`${spec.bed} loops the trimmed musical length`,Math.abs(span-musical)<1e-4);
  const music=await page.$eval('#volume-music',slider=>Number(slider.value)/100);
  check(`${spec.bed} follows the music slider and its trim`,Math.abs(playing.fightMusic-music*spec.gain)<0.02);
  const seam=await page.evaluate(async file=>{
   const loop=window.neonRelay.audioStatus().fightLoop;
   const ctx=new AudioContext({sampleRate:loop.rate});
   const buf=await ctx.decodeAudioData(await (await fetch(file)).arrayBuffer());
   const channel=buf.getChannelData(0);
   const start=Math.round(loop.start*buf.sampleRate), end=Math.round(loop.end*buf.sampleRate);
   const deltas=[];
   for(let i=Math.max(1,end-400);i<end;i++)deltas.push(Math.abs(channel[i]-channel[i-1]));
   deltas.sort((a,b)=>a-b);
   const p95=deltas[Math.floor(deltas.length*0.95)]||0;
   const jump=Math.abs((end>0?channel[end-1]:0)-(start<channel.length?channel[start]:0));
   await ctx.close();
   return {samples:buf.length,start,end,jump,p95};
  },spec.file);
  const capped=Math.min(spec.seconds, seam.samples/playing.fightLoop.rate);
  check(`${spec.bed} loop points sit inside the decoded buffer`,seam.end<=seam.samples&&seam.end>seam.start&&Math.abs((seam.end-seam.start)/playing.fightLoop.rate-capped)<1e-4);
  if(spec.seam)check(`${spec.bed} wrap is no louder than a normal sample step`,seam.jump<=seam.p95*2.5+1e-4);
  else check(`${spec.bed} keeps the musical length and leaves the encoder tail outside it`,seam.samples>=seam.end&&seam.end-seam.start===Math.round(spec.seconds*playing.fightLoop.rate));
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('.versus-screen')?.hidden!==false,null,{timeout:5000});
  await page.click('#back-select');
  await page.waitForFunction(()=>window.neonRelay.audioStatus().track==='menu'&&window.neonRelay.audioStatus().fightLoop===null,null,{timeout:5000});
  check(`leaving a ${spec.bed} fight stops the theme`,(await status()).track==='menu'&&(await status()).fightLoop===null);
 }
 // Story: the map's recorded loop, then a story guardian (a boss fight). The save clears every encounter before the
 // first Relic guardian, as scripts/story-boss-report-browser.mjs does.
 await page.evaluate(async()=>{
  const {STORY_ENCOUNTERS,STORY_SAVE_KEY}=await import('/src/storyProgress.ts');
  const index=STORY_ENCOUNTERS.findIndex(e=>e.opponent==='sproto3215');
  localStorage.setItem(STORY_SAVE_KEY,JSON.stringify({version:3,cleared:STORY_ENCOUNTERS.slice(0,index).map(e=>e.id),unlocked:['highsproto','bront'],godModeUnlocked:false}));
 });
 await page.reload();
 await ready();
 await page.keyboard.press('ArrowRight');
 await page.waitForFunction(()=>window.neonRelay.audioStatus().unlocked,null,{timeout:5000});
 // The story map: opened from a paused free-play fight (over the fighter select the menu theme wins, by design).
 await page.click('#start-fight');
 await page.waitForSelector('#partner-picker:not([hidden]) #partner-confirm',{timeout:15000});
 await page.click('#partner-confirm');
 await page.waitForFunction(()=>window.neonRelay.audioStatus().track==='fight',null,{timeout:60000});
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('.versus-screen')?.hidden!==false,null,{timeout:5000});
 await page.keyboard.press('Escape');
 await page.waitForSelector('#overlay-story:visible',{timeout:5000});
 await page.click('#overlay-story');
 await page.waitForSelector('#partner-picker:not([hidden]) #partner-confirm',{timeout:15000});
 // The map opens only after Continue's own handler has returned, and building it is slow on any device.
 await slowFocus(40);
 once('Continue on the partner screen, which opens the story map,',await heardDuring('click',()=>page.click('#partner-confirm')),'ui_lock_in');
 check('the story map is open with its first button focused',await page.evaluate(()=>!!document.querySelector('#journey-dialog[open]')&&document.activeElement===document.querySelector('#journey-actions button')));
 once('moving on to its second button straight after it',await heardDuring('focusin',()=>page.keyboard.press('Tab')),'ui_select');
 await slowFocus(0);
 await page.waitForFunction(()=>window.neonRelay.audioStatus().track==='story',null,{timeout:15000});
 await page.waitForFunction(()=>window.neonRelay.audioStatus().storyLoop,null,{timeout:15000}).catch(()=>undefined);
 // The paused fight's zone loops fade for a second before their PCM can go.
 await page.waitForFunction(max=>window.neonRelay.audioStatus().clipMB<=max,CLIP_MB.story,{timeout:4000}).catch(()=>undefined);
 const map=await status();
 check(`the story map requires the story scope and holds at most ${CLIP_MB.story} MB of decoded clips (${map.clipMB} MB, recorded loop ${map.storyLoop?'on':'not decoded'}, scopes ${map.scopes.join(' ')})`,map.scopes.includes('story')&&map.clipMB<=CLIP_MB.story);
 // A story guardian is a boss fight: continue from the map to the next encounter, skipping any cutscene.
 const launched=()=>page.evaluate(()=>{const s=window.neonRelay.storySnapshot();return !!(s.active||s.launching);});
 for(let i=0;i<12&&!(await launched());i++){
  const skip=page.getByRole('button',{name:'Skip cutscene'}),next=page.locator('#journey-actions button:visible').first();
  if(await skip.isVisible().catch(()=>false))await skip.click();
  else if(await next.isVisible().catch(()=>false))await next.click();
  await page.waitForTimeout(400);
 }
 await page.waitForFunction(()=>{const s=window.neonRelay.storySnapshot();return s.opponent==='sproto3215'&&!s.launching&&window.neonRelay.audioStatus().track==='fight';},null,{timeout:120000});
 await page.waitForFunction(()=>window.neonRelay.audioStatus().scopes.includes('boss'),null,{timeout:5000}).catch(()=>undefined);
 // The story map's loop fades out for a moment after the fight track starts before its PCM can go.
 await page.waitForFunction(max=>window.neonRelay.audioStatus().clipMB<=max,CLIP_MB.boss,{timeout:5000}).catch(()=>undefined);
 const guardian=await status();
 check(`a story guardian is a boss fight (director ${guardian.director}) that holds at most ${CLIP_MB.boss} MB of decoded clips (${guardian.clipMB} MB, story loop ${guardian.storyLoop?'decoded':'off'}, scopes ${guardian.scopes.join(' ')})`,guardian.scopes.includes('boss')&&/^boss_/.test(guardian.director??'')&&guardian.clipMB<=CLIP_MB.boss);
 assert.deepEqual(errors,[],'no page errors');
 const guarded=await page.evaluate(()=>window.neonRelay.audioErrors());
 check(`no audio error was caught by the guard (${guarded.errors.join(' | ')||'none'})`,guarded.errors.length===0&&guarded.suppressed===0);
 console.log(`${checks} audio checks passed in headless Chromium. Output quality is for human ears.`);
}finally{await browser.close();await server?.close();}
