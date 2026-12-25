import {ROSTER,isPairedFighter,type PlayableFighterId} from './core';
import {portraitLarge} from './portraits';
import {uiSound} from './uiSounds';

/** A phone or tablet: the words have to work for a finger, and for a controller that may be connected to it. */
const byTouch=()=>!!globalThis.matchMedia?.('(pointer: coarse)').matches;
/** Explicit confirmation only; never enters the deterministic combat/replay stream. */
export function createVersusScreen(host:HTMLElement,onFinish:()=>void,onSwap:()=>void=()=>{}){
 const root=document.createElement('section');root.className='versus-screen';root.hidden=true;
 root.setAttribute('aria-label','Matchup preview');root.setAttribute('aria-live','polite');
 const heading=document.createElement('h2');heading.textContent='NEXT FIGHT';
 const lineup=document.createElement('div');lineup.className='versus-lineup';
 const sides=Array.from({length:2},(_,index)=>{
  const card=document.createElement('figure');card.className=`versus-fighter versus-${index===0?'player':'rival'}`;
  const label=document.createElement('div');label.className='versus-side';label.textContent=index===0?'P1 / YOU':'RIVAL';
  const image=document.createElement('img');image.draggable=false;image.decoding='async';
  const caption=document.createElement('figcaption');const name=document.createElement('h3');caption.append(name);
  image.onerror=()=>{image.hidden=true;card.classList.add('portrait-unavailable');};
  image.onload=()=>{image.hidden=false;card.classList.remove('portrait-unavailable');};
  card.append(label,image,caption);return {card,image,name};
 });
 const versus=document.createElement('strong');versus.className='versus-mark';versus.textContent='VS';versus.setAttribute('aria-hidden','true');
 lineup.append(sides[0].card,versus,sides[1].card);
 const quote=document.createElement('p');quote.className='versus-quote';quote.hidden=true;
 const skip=document.createElement('button');skip.type='button';skip.className='versus-skip';skip.textContent=byTouch()?'Continue':'Continue · Enter / A';
 const hint=document.createElement('p');hint.className='versus-hint';hint.textContent=byTouch()?'Tap Continue, or press A or Enter, when you’re ready':'Press Enter or A when you’re ready · Esc pauses';
 // Under Continue, only while there is a controller to give to the other player (main.ts decides).
 const swap=document.createElement('button');swap.type='button';swap.className='versus-swap';swap.hidden=true;
 root.append(heading,lineup,skip,swap,hint,quote);host.append(root);
 let suspended=false;
 function suspend(value:boolean){suspended=value;root.classList.toggle('is-suspended',value);root.setAttribute('aria-hidden',String(value));}
 function hide(){root.hidden=true;suspend(false);}
 function finish(){if(root.hidden||suspended)return;hide();onFinish();}
 skip.onclick=finish;
 const change=()=>{if(root.hidden||suspended||swap.hidden)return;onSwap();skip.focus({preventScroll:true});};
 swap.onclick=change;
 return {
  get isOpen(){return !root.hidden;},
  /** `worth`: the line says what the fight is worth, so it stands above Continue. */
  show(player:PlayableFighterId,rival:PlayableFighterId,line?:string,worth=false){
   [player,rival].forEach((id,index)=>{
    const side=sides[index];side.name.textContent=ROSTER[id].name;side.card.setAttribute('data-fighter',id);
    side.image.alt=`${ROSTER[id].name} — original profile picture`;
    side.image.hidden=false;side.card.classList.remove('portrait-unavailable');
    side.image.src=portraitLarge(id);side.card.classList.toggle('is-paired',isPairedFighter(id));
   });
   quote.hidden=!line;quote.textContent=line??'';root.classList.toggle('with-worth',worth);
   // Before the focus call, so main's generic focus click is chained into the slam. The director pairs it with mus_stinger_versus.
   uiSound('ui_versus_slam');suspend(false);root.hidden=false;skip.focus({preventScroll:true});
  },
  /** Always consumes the frame in which the preview closes. */
  advance(){return !root.hidden;},
  skip:finish,
  /** Whose the connected controllers are, on a button that changes it; empty hides it. Fine to call every frame. */
  controllers(note:string){
   const label=`${note} Change`;
   if(note&&swap.textContent!==label)swap.textContent=label;
   if(swap.hidden!==!note){if(!note&&document.activeElement===swap)skip.focus({preventScroll:true});swap.hidden=!note;}
  },
  /** Enter or A: the button that has the focus, Continue unless the player moved down. */
  press(){if(!swap.hidden&&document.activeElement===swap)change();else finish();},
  /** Down goes to the controller button and up back to Continue. Sideways is left to a player who already walks. */
  focus(direction:string){if(swap.hidden)return;if(direction==='down')swap.focus({preventScroll:true});else if(direction==='up')skip.focus({preventScroll:true});},
  suspend,
  hide,
 };
}
