import {PLAYABLE_FIGHTERS,ROSTER,type FighterId,type PlayableFighterId} from './core';
import {portraitThumb,portraitLarge} from './portraits';
import {MenuRepeat,PAD,menuDirection,type PadLike} from './gamepad';
import {menuKeyDirection} from './localInput';
import {uiSound} from './uiSounds';

export function createPartnerPicker(canPlay:(id:PlayableFighterId)=>boolean){
    const screen=document.getElementById('partner-picker')!;
    screen.innerHTML=`
        <div class="selection-heading"><span class="heading-rule"></span><h1 id="partner-picker-title">PARTNER <em>SELECT</em></h1><span class="heading-rule"></span></div>
        <div class="partner-lineup">
            <div><img alt="" data-fighter-preview><span>Fighter</span><strong data-fighter-name></strong></div>
            <div><img alt="" data-partner-preview><span>Team Special partner</span><strong data-partner-name aria-live="polite"></strong></div>
        </div>
        <div class="partner-actions">
            <button class="quiet" type="button" id="partner-back">Back</button>
            <div class="system-menu" role="group" aria-label="Menu options"><button class="quiet" type="button" id="partner-main-menu">Main menu</button><button class="quiet" type="button" id="partner-controls">Controller settings</button><button class="quiet" type="button" id="partner-fullscreen">Full screen: Off</button><button class="quiet" type="button" id="partner-sign-in" hidden>Sign in</button><button class="quiet" type="button" id="partner-hub">Return to hub</button></div>
            <button class="start-fight" type="button" id="partner-confirm">Continue</button>
        </div>
        <section class="selection-roster" aria-label="Choose your partner">
            <div class="selection-grid" role="group" aria-label="Partner portraits"></div>
        </section>`;
    const grid=screen.querySelector('.selection-grid')!;
    const confirm=screen.querySelector<HTMLButtonElement>('#partner-confirm')!;
    const back=screen.querySelector<HTMLButtonElement>('#partner-back')!;
    const fighterView=document.getElementById('selection-view')!;
    const fightView=document.getElementById('fight-view')!;
    const nav=document.querySelector<HTMLElement>('.top-navigation')!;
    const buttons=new Map<FighterId,HTMLButtonElement>();
    let selected:FighterId;
    let close:((partner:FighterId|null)=>void)|undefined;
    const repeat=new MenuRepeat();

    function pick(id:FighterId){
        selected=id;
        screen.querySelector<HTMLImageElement>('[data-partner-preview]')!.src=portraitLarge(id);
        screen.querySelector('[data-partner-name]')!.textContent=ROSTER[id].name;
        for(const [key,button]of buttons){
            button.setAttribute('aria-pressed',String(key===id));
            button.tabIndex=key===id?0:-1;
        }
    }

    function move(direction:string){
        uiSound('ui_cursor',{legacy:'menuMove'});
        const entries=[...buttons.values()];
        const current=entries.indexOf(document.activeElement as HTMLButtonElement);
        if(current<0){
            // The action row: Back, the menu options (Main menu, Controller settings, Full screen, hub), Continue.
            const row=Array.from(screen.querySelectorAll<HTMLButtonElement>('.partner-actions button')).filter(button=>!button.hidden&&!button.disabled);
            if(direction==='down')buttons.get(selected)?.focus();
            else if(direction==='left'||direction==='right'){
                const at=row.indexOf(document.activeElement as HTMLButtonElement);
                row[at<0?0:(at+(direction==='left'?-1:1)+row.length)%row.length]?.focus();
            }
            return;
        }
        const first=entries[0].offsetTop;
        const columns=entries.filter(button=>button.offsetTop===first).length;
        if(direction==='up'&&current<columns){confirm.focus();return;}
        const delta=direction==='left'?-1:direction==='right'?1:direction==='up'?-columns:columns;
        entries[(current+delta+entries.length)%entries.length]?.focus();
    }

    confirm.onclick=()=>{if(close)uiSound('ui_lock_in');close?.(selected);};
    back.onclick=()=>{if(close)uiSound('ui_back',{legacy:'menuBack'});close?.(null);};
    function onKey(event:KeyboardEvent){
        const direction=event.ctrlKey||event.metaKey||event.altKey?'':menuKeyDirection(event.code);
        if(event.key==='Escape'){event.preventDefault();event.stopPropagation();back.click();}
        else if(direction){
            event.preventDefault();
            move(direction);
        }
    }
    screen.addEventListener('keydown',onKey);
    // A click on an empty part of the screen leaves nothing focused, so keys go to the body, not the
    // screen; the game's own key handler ignores them while the picker is open. Pick them up here.
    document.addEventListener('keydown',event=>{
        if(screen.hidden||(event.target!==document.body&&event.target!==document.documentElement))return;
        onKey(event);
    });

    return {
        get isOpen(){return !screen.hidden;},
        /** A picks the focused partner or button, Start continues, B goes back. */
        pollPad(pad:PadLike,buttons:readonly number[],previous:readonly number[]){
            const direction=menuDirection(buttons,pad.axes);
            if(repeat.next(direction,performance.now()))move(direction);
            if(buttons[PAD.b]&&!previous[PAD.b])back.click();
            else if(buttons[PAD.start]&&!previous[PAD.start])confirm.click();
            else if(buttons[PAD.a]&&!previous[PAD.a]&&document.activeElement instanceof HTMLButtonElement)
                document.activeElement.click();
        },
        choose(fighter:PlayableFighterId,prior?:FighterId){
            if(!screen.hidden)return Promise.resolve(null);
            const usual=ROSTER[fighter].partner;
            const options=PLAYABLE_FIGHTERS.filter(id=>id!==fighter&&id!==usual&&canPlay(id));
            options.sort((left,right)=>ROSTER[left].name.localeCompare(ROSTER[right].name));
            buttons.clear();
            grid.replaceChildren();
            for(const id of [usual,...options]){
                const button=document.createElement('button');
                button.type='button';
                button.className='portrait-choice';
                button.dataset.partner=id;
                button.innerHTML=`<img src="${portraitThumb(id)}" alt="" loading="lazy" decoding="async"><span class="portrait-name"></span>`;
                const name=ROSTER[id].name+(id===usual?' (default)':'');
                button.querySelector('span')!.textContent=name;
                button.onclick=()=>pick(id);
                grid.append(button);
                buttons.set(id,button);
            }
            screen.querySelector<HTMLImageElement>('[data-fighter-preview]')!.src=portraitLarge(fighter);
            screen.querySelector('[data-fighter-name]')!.textContent=ROSTER[fighter].name;
            pick(prior&&buttons.has(prior)?prior:usual);
            const focus=document.activeElement;
            const scroll=window.scrollY;
            const previousViews=[fighterView.hidden,fightView.hidden];
            fighterView.hidden=true;fightView.hidden=true;nav.inert=true;
            screen.hidden=false;
            repeat.reset();
            confirm.focus({preventScroll:true});
            window.scrollTo(0,0);
            return new Promise<FighterId|null>(resolve=>{
                close=partner=>{
                    close=undefined;
                    screen.hidden=true;
                    [fighterView.hidden,fightView.hidden]=previousViews;
                    nav.inert=false;
                    window.scrollTo(0,scroll);
                    if(focus instanceof HTMLElement)focus.focus({preventScroll:true});
                    resolve(partner);
                };
            });
        },
    };
}
