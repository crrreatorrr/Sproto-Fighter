/** Resolve public art under the build's HTML base; Node/diagnostic fixtures use root paths. */
const asset=(path:string)=>{
 const base=typeof document==='undefined'?'/':(document.querySelector?.('meta[name="sproto-asset-base"]') as HTMLMetaElement|null)?.content||'/';
 return base+path.replace(/^\/+/, '');
};
import {campaignMapMarkerLayout,campaignMapPaths,campaignMapPoints} from './campaignMapLayout';
import {campaignMapViewport} from './campaignMapViewport';
import {ROSTER} from './core';
import {menuKeyDirection} from './localInput';
import {portraitThumb} from './portraits';
import {STAGES} from './stage';
import {STORY_ENCOUNTERS,isStoryRecruitable,type Encounter,type StoryProgress} from './storyProgress';
import {storyLocationForEncounter} from './stageVariants';
import {CAMPAIGN_MAP_TITLE} from './storyDialogue';
import {uiSound} from './uiSounds';

/** A finger this close (CSS pixels) to an encounter still means it: the numbers on the map are smaller than a fingertip. */
const TAP_REACH=34;
/** The encounter nearest to a tap, given every encounter's centre in the same pixels. Beyond `reach` it is no encounter at all; Infinity takes the nearest. */
export function nearestEncounter(x:number,y:number,centres:readonly (readonly [number,number])[],reach:number):number|null{
 let best:number|null=null,nearest=reach;
 for(const [i,[cx,cy]] of centres.entries()){const distance=Math.hypot(cx-x,cy-y);if(distance<nearest){nearest=distance;best=i;}}
 return best;
}
/** One button per actual encounter; artwork never defines save order or adds rivals. */
export function mountCampaignMap(parent:HTMLElement,progress:StoryProgress,choose:(encounter:Encounter)=>void){
 const save=progress.snapshot(),points=campaignMapPoints(STORY_ENCOUNTERS),root=document.createElement('section');root.className='campaign is-overview';
 const markerLayout=campaignMapMarkerLayout(points),legend=' Gold is next, green is cleared, grey is locked.'+(save.openRoute?' God Mode: violet encounters are open too.':'');
 const touch=!!globalThis.matchMedia?.('(pointer: coarse)').matches;
 root.innerHTML='<div class="campaign-toolbar"><strong>'+CAMPAIGN_MAP_TITLE+'</strong><button class="quiet campaign-current">Find next fight</button><button class="quiet campaign-fit">Fit map</button><label>Map zoom <input class="campaign-zoom" type="range" min="100" max="800" step="25" value="100"><output class="campaign-zoom-value">Fit</output></label></div><p class="campaign-help"></p><div class="campaign-regions" aria-label="Jump to a map region"></div><div class="campaign-window" tabindex="0" aria-label="Scrollable campaign map"><div class="campaign-land"><img class="campaign-art" src="'+asset('/story/campaign-map-250.webp')+'" alt="Expanded pixel world: trench villages, neon city, Bitcoin yacht marina, castle, Sproto Ranch, HPOS10i Club, a separate alien Hatchery island and the final Verse portal." draggable="false"><svg class="campaign-trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg><div class="campaign-nodes" role="group"></div></div></div><div class="campaign-rival" aria-live="polite"></div>';
 parent.append(root);
 const chapters=parent.querySelector<HTMLElement>('.campaign-chapter-list');if(chapters)chapters.hidden=true;
 const viewport=root.querySelector<HTMLElement>('.campaign-window')!;
 const land=root.querySelector<HTMLElement>('.campaign-land')!,rival=root.querySelector<HTMLElement>('.campaign-rival')!,nodes=root.querySelector<HTMLElement>('.campaign-nodes')!;
 nodes.setAttribute('aria-label',`${STORY_ENCOUNTERS.length} story encounters`);
 const regionBar=root.querySelector<HTMLElement>('.campaign-regions')!,zoom=root.querySelector<HTMLInputElement>('.campaign-zoom')!;
 const zoomValue=root.querySelector<HTMLOutputElement>('.campaign-zoom-value')!,help=root.querySelector<HTMLElement>('.campaign-help')!;
 const trail=root.querySelector<SVGElement>('.campaign-trail')!;
 trail.innerHTML=campaignMapPaths(STORY_ENCOUNTERS).map(path=>`<polyline points="${path.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#0c1428" stroke-width=".28"/><polyline points="${path.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#f9d987" stroke-width=".09" stroke-dasharray=".22 .16"/>`).join('');
 const helpText=(fit:boolean)=>(touch?(fit?'Tap the map or a region to zoom in.':'Drag to explore, tap a rival to choose it.'):fit?'The full map is visible. Select a rival or region to zoom in. Arrow keys move between rivals; Enter selects.':'Scroll to explore. Arrow keys move between rivals; Enter selects. Fit map shows the whole world.')+legend;
 help.textContent=helpText(true);
 let selected=save.nextIndex??0;
 const buttons:HTMLButtonElement[]=[];
 const pan=()=>viewport.scrollTo({left:points[selected][0]*land.clientWidth/100-viewport.clientWidth/2,top:points[selected][1]*land.clientHeight/100-viewport.clientHeight/2});
 function resize(centerSelected=true){
  if(!root.isConnected||!viewport.clientWidth||!viewport.clientHeight)return;
  const size=campaignMapViewport(viewport.clientWidth,viewport.clientHeight,Number(zoom.value));
  zoom.max=String(size.maxZoom);zoom.value=String(size.zoom);
  land.style.width=size.width+'px';land.style.height=size.height+'px';
  const nodeSize=size.width*markerLayout.nodeRatio;
  land.style.setProperty('--map-node-size',nodeSize+'px');land.style.setProperty('--map-node-font',Math.max(8,Math.min(size.nodeFont,nodeSize/2.4))+'px');
  root.classList.toggle('is-overview',size.overview||size.width*markerLayout.minGapRatio<24);
  zoomValue.value=size.zoom===100?'Fit':size.zoom+'%';zoom.setAttribute('aria-valuetext',size.zoom===100?'Entire map':size.zoom+' percent');
  help.textContent=helpText(size.zoom===100);
  if(size.zoom===100)viewport.scrollTo({left:0,top:0});else if(centerSelected)pan();
 }
 function detail(){
  const size=campaignMapViewport(viewport.clientWidth,viewport.clientHeight,Number(zoom.value));
  if(size.width<markerLayout.detailWidth){zoom.value=String(Math.min(size.maxZoom,Math.ceil(markerLayout.detailWidth/size.fitWidth*4)*25));resize(false);}
 }
 const select=(index:number,showDetail=false)=>{selected=Math.max(0,Math.min(STORY_ENCOUNTERS.length-1,index));for(const [i,b] of buttons.entries()){b.tabIndex=i===selected?0:-1;b.setAttribute('aria-pressed',String(i===selected));}if(showDetail)detail();if(Number(zoom.value)>100)pan();preview();};
 // Click, arrows, region and Find next fight: the cue goes before focus() so main's generic focus click is chained into it.
 const focus=(index:number)=>{uiSound('ui_map_node_select');select(index,true);buttons[selected].focus({preventScroll:true});};
 function preview(){
  const encounter=STORY_ENCOUNTERS[selected],level=STAGES.find(s=>s.id===encounter.stage)!,locations=encounter.opponents.map((_,bout)=>storyLocationForEncounter(encounter,STORY_ENCOUNTERS,bout)).filter(location=>location!==null),available=progress.canPlay(selected),cleared=progress.isCleared(selected);
  const names=encounter.opponents.map(id=>ROSTER[id].name),portraits=document.createElement('div');portraits.className='campaign-rival-portraits';
  rival.replaceChildren();for(const id of encounter.opponents){const portrait=document.createElement('img');portrait.src=portraitThumb(id);portrait.alt=ROSTER[id].name;portrait.dataset.fighter=id;portraits.append(portrait);}
  const copy=document.createElement('div'),heading=document.createElement('h3');heading.textContent=`${String(selected+1).padStart(3,'0')} / ${names.join(' → ')}`;
  const info=document.createElement('p');info.textContent=`${level.name}${locations.length?' · '+[...new Set(locations.map(location=>location.title))].join(' → '):''} · ${cleared?(encounter.opponents.every(isStoryRecruitable)?'RECRUITED':'CLEARED'):available?'READY TO CHALLENGE':'LOCKED'}`;
  const note=document.createElement('p');note.textContent=encounter.opponents.length>1?`Gauntlet: defeat ${names.join(', then ')}. Health refills between bouts. Win both without leaving or losing.`:available?(encounter.opponents.every(isStoryRecruitable)?'Victory recruits this fighter and opens the next encounter, including in God Mode.':'Relic guardian: victory opens the next encounter. Player selection still requires the matching Hub Relic.'):'Clear preceding encounters to unlock this fight.';
  if(available&&!cleared&&!progress.isOnRoute(selected))note.textContent='GOD MODE: open route. '+note.textContent.replace(' and opens the next encounter, including in God Mode','').replace(': victory opens the next encounter',': victory clears this encounter');
  copy.append(heading,info,note);const start=document.createElement('button');start.className='primary';start.disabled=!available;start.textContent=available?(cleared?'Replay encounter':encounter.opponents.length>1?'Challenge gauntlet':'Challenge rival'):'Locked';start.onclick=()=>choose(encounter);rival.append(portraits,copy,start);
 }
 for(const [i,encounter] of STORY_ENCOUNTERS.entries()){
  const b=document.createElement('button'),cleared=progress.isCleared(i),available=progress.canPlay(i);b.className='campaign-node '+(cleared?'cleared':available?'available':'locked');if(available&&!cleared&&!progress.isOnRoute(i))b.classList.add('god-open');
  const names=encounter.opponents.map(id=>ROSTER[id].name).join(' then ');
  b.style.left=points[i][0]+'%';b.style.top=points[i][1]+'%';b.dataset.encounter=encounter.id;b.textContent=String(i+1);b.title=names;
  b.setAttribute('aria-label',`Encounter ${i+1}: ${names}, ${cleared?'cleared':available?'available':'locked'}`);b.tabIndex=i===selected?0:-1;b.setAttribute('aria-pressed',String(i===selected));
  b.onclick=()=>focus(i);b.onfocus=()=>select(i,true);b.onkeydown=e=>{const direction=e.ctrlKey||e.metaKey||e.altKey?'':menuKeyDirection(e.code),delta=direction==='right'||direction==='down'?1:direction==='left'||direction==='up'?-1:0;if(delta){e.preventDefault();e.stopPropagation();focus(i+delta);}};nodes.append(b);buttons.push(b);
 }
 const regionLabels:Record<string,string>={trenches:'Trenches',circuit:'City',yacht:'Marina',ranch:'Sproto Ranch',throne:'Castle'};
 for(const stage of [...new Set(STORY_ENCOUNTERS.map(e=>e.stage))]){const b=document.createElement('button');b.className='quiet';b.textContent=regionLabels[stage]??STAGES.find(s=>s.id===stage)!.name;b.onclick=()=>focus(STORY_ENCOUNTERS.findIndex(e=>e.stage===stage));regionBar.append(b);}
 // A finger that misses the small numbers still chooses the nearest one; on the whole map, where they are only dots, it zooms in there.
 let finger=false;
 viewport.addEventListener('pointerdown',event=>{finger=event.pointerType==='touch';});
 viewport.addEventListener('click',event=>{
  if(!finger||(event.target instanceof Element&&event.target.closest('.campaign-node')&&!root.classList.contains('is-overview')))return;
  const box=land.getBoundingClientRect();
  const index=nearestEncounter(event.clientX-box.left,event.clientY-box.top,points.map(([x,y])=>[x*box.width/100,y*box.height/100] as const),root.classList.contains('is-overview')?Infinity:TAP_REACH);
  if(index!==null){event.stopPropagation();focus(index);}
 },true);
 zoom.oninput=()=>resize();
 root.querySelector<HTMLButtonElement>('.campaign-fit')!.onclick=()=>{zoom.value='100';resize();};
 root.querySelector<HTMLButtonElement>('.campaign-current')!.onclick=()=>focus(progress.snapshot().nextIndex??0);
 preview();requestAnimationFrame(()=>resize());
 // Closing/reopening starts at fit again; resizing preserves the user's current zoom.
 const observer=new ResizeObserver(()=>{if(root.isConnected)resize();else observer.disconnect();});observer.observe(viewport);
}
