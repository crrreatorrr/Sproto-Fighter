import {mountStoryCutscene,storyCutsceneArt} from './storyCutscene';
import {ARTCHICK} from './artchickCutscenes';
import {cutscenes, chapterArrivals, encounterVictories, type Cutscene} from './storyCutsceneCatalog';
import {createDifficultyRetry,storyDifficulty} from './difficulty';
import {storySceneryChoices,setStorySceneryChoice,getStorySceneryChoice} from './stageVariants';
import {STAGES,STORY_STAGE_IDS,stageImageSource,webpCopy,type StageId} from './stage';
import {ROSTER,type PlayableFighterId} from './core';
import {STORY_ENCOUNTERS,STORY_OPPONENTS,isStoryRecruitable,type Encounter,type StoryProgress} from './storyProgress';
import {arrivalDialogue,CAMPAIGN_WIN_TITLE,clearDialogue,endingDialogue,gameDialogueJournal,isFatHeadDave,menuLine,previewLines,resultDialogue,versusQuote,type SpokenLine} from './storyDialogue';
import {storyLineList} from './storyDialogueView';
import {uiSound} from './uiSounds';

type Hooks={beforeStory?:()=>Promise<boolean>;/** What to say once the hub takes no more saves on this visit, else null. */savesStopped?:()=>string|null;/** Whether the menus have a Sign in to point at. */canSignIn?:()=>boolean;pause:()=>void;resume:()=>void;launch:(stage:StageId,story:boolean,opponent?:PlayableFighterId,difficulty?:{skill:number;assisted:boolean},startWithCountdown?:boolean)=>boolean|Promise<boolean>;ready:()=>boolean;testing?:()=>boolean;godMode?:()=>boolean;selectedFighter?:()=>PlayableFighterId;canPlayFighter?:(id:PlayableFighterId)=>boolean;map?:(parent:HTMLElement,progress:StoryProgress,choose:(encounter:Encounter)=>void)=>void};
export function createStoryMode(hooks:Hooks,progress:StoryProgress){
    const $=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
    const modal=$<HTMLDialogElement>('journey-dialog');
    const worlds=STORY_STAGE_IDS.map(id=>STAGES.find(s=>s.id===id)!);
    let active:Encounter|null=null,wave=0,settled:number|null=null,launching=false;
    /** The story encounter whose bout is on the arena screen, kept after that bout ends, and whether it was won outright. */
    let onScreen:Encounter|null=null,onScreenWon=false;
    /** This win cleared the last open encounter, so its result is the campaign's ending. A replay's is not. */
    let completedRoute=false;
    /** Bumped by leaveStory: a launch still loading when the player left must not start its run afterwards. */
    let runGeneration=0;
    let view:'worlds'|'levels'|'cutscenes'|'scene'|'result'='worlds';
    /** Stage of the fight the result screen leads straight into (retry, next bout, next rival). Keeps that zone's song going. */
    let carryStage:StageId|null=null;
    let back:()=>void=()=>{};
    const total=STORY_ENCOUNTERS.length;
    const trenchesOpening=STORY_ENCOUNTERS.find(encounter=>encounter.stage==='trenches'&&encounter.opponent==='mox');
    const difficultyRetry=createDifficultyRetry();
    const journal=gameDialogueJournal();
    let pendingNotice='';
    let rememberedAtKO:string[]=[];
    let card:{rival:string;text:string}|null=null;
    const armCard=(encounter:Encounter,nextWave:number)=>{
        const line=versusQuote(encounter.id,nextWave,encounter.stage).text;
        const notice=pendingNotice;pendingNotice='';
        card={rival:encounter.opponents[nextWave],text:notice?`${line} ${notice}`:line};
    };
    const playerId=()=>hooks.selectedFighter?.()??'highsproto';
    const grantCards=(names:readonly string[])=>names.filter(name=>journal.grant(name)).map(name=>`REMEMBERED: ${name}`);
    let assisted=false;
    /** Every third clear also recruits a fighter from further down the route. */
    const bonusNote=()=>{const bonus=progress.lastBonus();return bonus?`Bonus recruit: ${ROSTER[bonus].name} joins your roster early. `:'';};
    const recruitNote=(encounter:Encounter)=>encounter.opponents.every(isStoryRecruitable)?'Victory recruits each defeated fighter.':'Relic guardian: victory advances the story; player selection still requires the matching Hub Relic.';
    const names=(encounter:Encounter)=>encounter.opponents.map(id=>ROSTER[id].name).join(' → ');
    const gauntletNote=(encounter:Encounter)=>encounter.opponents.length>1?`${names(encounter)}. Health refills between bouts. Beat both without losing, restarting or leaving; the second bout has no saved checkpoint. `:'';
    const storageNote=()=>{
        const save=progress.snapshot();
        if(save.owner==='pending')return 'Connecting to the hub. Your account\'s progress loads in a moment.';
        if(!save.persistent)return 'Browser saving is unavailable. Progress lasts only while this page stays open.';
        if(save.setAside)return 'The story save on this browser could not be read: it is damaged or from a newer version of the game. It is kept, and progress starts fresh.';
        if(save.owner==='account')return hooks.savesStopped?.()??(save.cloud==='offline'||save.cloud==='error'?'Progress saves to your hub account. It will sync when the hub is reachable.':'Progress saves to your hub account and loads on any device.');
        return `Progress saves on this browser. ${hooks.canSignIn?.()?'Sign in':'Play from the hub'} to save it to your account.`;
    };
    /** The note as the open dialog shows it, so that it can be put right while the dialog stays open. */
    let shownNote='';
    const noteLine=()=>shownNote=storageNote();
    const status=()=>{const copy=$('journey-copy'),before=shownNote;if(hooks.canSignIn?.()&&before&&copy.textContent?.includes(before))copy.textContent=copy.textContent.replace(before,noteLine);$('journey-status').textContent=active?`STORY / ${STAGES.find(s=>s.id===active!.stage)!.name.toUpperCase()} / ENCOUNTER ${active.index+1} OF ${total}${active.opponents.length>1?` / BOUT ${wave+1} OF ${active.opponents.length}`:''} / ${progress.snapshot().cleared.length} CLEARED`:'FREE PLAY / '+storageNote();};
    // The first action (Continue, Fight, Next opponent, Retry) is the default: Enter or controller A presses it.
    let primary:HTMLButtonElement|null=null;
    let stopCutscene:(()=>void)|null=null;
    const focusDefault=()=>primary?.focus({preventScroll:true});
    const open=()=>{if(!modal.open){hooks.pause();modal.showModal();}focusDefault();};
    // God Mode (earned or testing) lets the player choose any encounter on the map.
    const syncRoute=()=>{progress.sync();progress.setOpenRoute(!!hooks.godMode?.());};
    const close=()=>{carryStage=null;modal.close();hooks.resume();};
    /** After a settled fight: where the default next fight happens, or null when the run stops here. */
    function nextFightStage(encounter:Encounter,result:number,finishedWave:number):StageId|null{
        if(result!==0||finishedWave+1<encounter.opponents.length)return encounter.stage;
        if(encounter.opponents[finishedWave]==='vaudream')return null;
        return nextEncounter(encounter)?.stage??null;
    }
    /** The fight that follows a won encounter: the next uncleared one, or the next on the route in God Mode or a replay. */
    function nextEncounter(encounter:Encounter):Encounter|null{
        const save=progress.snapshot();
        if(completedRoute)return null;
        return STORY_ENCOUNTERS[save.openRoute||save.nextIndex===null?encounter.index+1:save.nextIndex]??null;
    }
    // Holding Enter must not activate a newly focused action on the next screen.
    const preventRepeatedEnter=(event:KeyboardEvent)=>{
        if(event.key==='Enter'&&event.repeat)event.preventDefault();
    };
    function buttons(actions:{label:string;run?:()=>void}[]){
        stopCutscene?.();stopCutscene=null;
        const area=$('journey-actions');area.replaceChildren();primary=null;
        for(const action of actions){
            const button=document.createElement('button');button.className='quiet';button.textContent=action.label;button.onclick=action.run??null;
            button.onkeydown=preventRepeatedEnter;
            area.append(button);primary??=button;
        }
        focusDefault();
    }
    async function launch(id:StageId,encounter?:Encounter,{nextWave=0,assist=false,startWithCountdown=false}={}){
        if(launching)return;
        if(!hooks.ready()){$('journey-copy').textContent='Fighter sprites are still loading. Try again in a moment.';return;}
        syncRoute();
        const selectedFighter=hooks.selectedFighter?.();
        if(selectedFighter&&!(hooks.canPlayFighter?.(selectedFighter)??progress.isUnlocked(selectedFighter))){
            $('journey-copy').textContent=`${ROSTER[selectedFighter].name} is a locked P1 preview. Return to the arena menu and choose an unlocked P1 fighter. ${isStoryRecruitable(selectedFighter)?'Defeat this fighter in story mode to recruit them.':'Player selection requires this fighter’s Hub Relic.'}`;
            return;
        }
        if(encounter){
            if(!progress.canPlay(encounter.index)){selector(true);$('journey-copy').textContent=`Encounter ${encounter.index+1} is locked. Clear the encounters before it, or turn on God Mode to choose any encounter.`;return;}
            if(nextWave===0){if(!progress.begin(encounter.index))return;difficultyRetry.begin(encounter.id);}
            else if(progress.currentWave(encounter.index)!==nextWave)return;
        }
        launching=true;
        const generation=runGeneration;
        if(stopCutscene){
            stopCutscene();stopCutscene=null;
            $('journey-content').replaceChildren();
        }
        modal.close();
        if(encounter)armCard(encounter,nextWave);else card=null;
        try{
            const launched=await hooks.launch(id,!!encounter,encounter?.opponents[nextWave],encounter?{skill:storyDifficulty(encounter,STORY_ENCOUNTERS,assist),assisted:assist}:undefined,startWithCountdown);
            if(generation!==runGeneration)return;
            if(!launched)throw new Error('Fighter art could not load.');
            active=encounter??null;onScreen=active;onScreenWon=false;wave=nextWave;settled=null;assisted=assist;carryStage=null;status();
        }catch(error){
            // Superseded: the run on screen now is not this one's to clear.
            if(generation!==runGeneration)return;
            progress.abandonRun();active=null;settled=null;wave=0;carryStage=null;
            $('journey-title').textContent='This match could not load.';
            $('journey-copy').textContent=`Your earned progress is unchanged. ${encounter&&encounter.opponents.length>1?'The two-bout encounter restarts from its first opponent. ':''}Try again or choose another destination.`;
            buttons([{label:encounter?'Retry encounter':'Retry match',run:()=>{void launch(id,encounter,{startWithCountdown});}},{label:'Story route',run:()=>selector(true)}]);
            back=()=>selector(true);open();console.warn(error);
        }finally{if(generation===runGeneration)launching=false;}
    }
    function sceneryPicker(encounter:Encounter,parent=$('journey-content')){
        const label=document.createElement('label');label.textContent='Story scenery ';label.className='story-scenery-choice';
        const select=document.createElement('select');select.setAttribute('aria-label','Story scenery');
        for(const item of [{id:'',title:'Follow the story route'},...storySceneryChoices(encounter.stage)]){
            const option=document.createElement('option');option.value=item.id;option.textContent=item.title;select.append(option);
        }
        select.value=getStorySceneryChoice(encounter.stage);select.onchange=()=>setStorySceneryChoice(encounter.stage,select.value);
        label.append(select);parent.append(label);
    }
    function openingFor(encounter:Encounter):Cutscene|undefined{
        if(encounter===trenchesOpening)return cutscenes.trenches;
        if(encounter.gauntlet==='nick-juicy')return cutscenes.nickJuicyBefore;
        if(encounter.gauntlet==='final'&&encounter.opponent==='vela')return cutscenes.morelightBefore;
    }
    function scene(encounter:Encounter,between=false,from?:Encounter){
        const player=playerId();
        const kind=encounter.index===0&&encounter.stage==='trenches'&&!between?'opening':between?'arrival':'return';
        const arrival=arrivalDialogue(encounter.stage,kind,player,progress.isUnlocked);
        const cleared=between&&from?clearDialogue(from.stage):undefined;
        const prior=between&&from?resultDialogue(from.id,from.opponents.length-1,from.stage,'win',player,from.opponents.length>1):undefined;
        const remembered=from ? rememberedAtKO.splice(0) : [];
        // A clear that leads straight into the next region skips the result screen, so its bonus recruit is told here.
        const bonus=between&&from?bonusNote().trim():'';
        if(kind==='opening')journal.mark('opening');
        if(between){journal.mark(`arrival:${encounter.stage}`);if(from)journal.mark(`clear:${from.stage}`);}
        // Chapter cleared, next region opened: the stinger first, the unlock chime on its tail (SOUND_MAP chapter_clear).
        if(between&&from){uiSound('mus_stinger_chapter_clear');uiSound('ui_chapter_unlock',{delay:1.2});}
        const opening=openingFor(encounter);
        if(opening){
            const handoff=[prior?.quotes[0]?.text,...remembered,bonus].filter(Boolean).join(' ');
            if(handoff)pendingNotice=handoff;
            openingCutscene(encounter,opening);return;
        }
        const arrivalScene=firstInRegion(encounter) ? chapterArrivals[encounter.stage] : undefined;
        if(arrivalScene){
            showCutscene(arrivalScene,showSlate,()=>selector(true));
        }else showSlate();

        function showSlate(){
            view='scene';const level=STAGES.find(s=>s.id===encounter.stage)!;
            const lines=[...(prior?.quotes??[]),...(prior?.aftermath??[]),...(cleared?.lines??[]),...arrival.lines];
            const cards=[...(prior?.onScreen??[]),...remembered,...(cleared?.onScreen??[]),...arrival.onScreen];
            $('journey-kicker').textContent=`STORY / ${level.name.toUpperCase()}`;
            $('journey-title').textContent=between?`Next stop: ${level.name}`:encounter.gauntlet==='final'?`Final gauntlet: ${level.name}`:kind==='opening'?'One Way Up':`Return to ${level.name}`;
            $('journey-copy').textContent=`${bonus?bonus+' ':''}${gauntletNote(encounter)}Next: encounter ${encounter.index+1} of ${total} against ${names(encounter)}. ${noteLine()}`;
            const slate=document.createElement('div');slate.className='story-slate';slate.style.setProperty('--stage-accent',level.accent);
            const label=document.createElement('span');label.textContent=`STAGE ${encounter.chapter}`;
            const theme=document.createElement('strong');theme.textContent=level.theme;
            slate.append(label,theme,storyLineList(lines,cards));
            $('journey-content').replaceChildren(slate);
            sceneryPicker(encounter);
            buttons([{label:`Fight ${ROSTER[encounter.opponent].name}`,run:()=>{void launch(encounter.stage,encounter);}},{label:'Story route',run:()=>selector(true)}]);
            back=()=>selector(true);open();
        }
    }
    function encounterPreview(encounter:Encounter,startWithCountdown=false){
        view='result';$('journey-kicker').textContent=`STORY / ENCOUNTER ${encounter.index+1} OF ${total}`;
        $('journey-title').textContent=`Challenge ${names(encounter)}.`;
        const spoken=previewLines(encounter.id,0,encounter.stage,playerId());
        $('journey-copy').textContent=`${gauntletNote(encounter)}${recruitNote(encounter)} Advance toward Verse Gate. ${noteLine()}`;
        $('journey-content').replaceChildren(storyLineList(spoken));sceneryPicker(encounter);
        buttons([{label:'Start encounter',run:()=>{void launch(encounter.stage,encounter,{startWithCountdown});}},{label:'Story route',run:()=>selector(true)}]);back=()=>selector(true);open();
    }
    const firstInRegion=(encounter:Encounter)=>encounter.index===0||STORY_ENCOUNTERS[encounter.index-1].stage!==encounter.stage;
    function openingCutscene(encounter:Encounter,cutscene:Cutscene){
        carryStage=null;
        const finish=()=>{
            if(launching||!modal.open)return;
            // Keep the encounter controls available if the launch gate needs another attempt.
            encounterPreview(encounter,true);
            void launch(encounter.stage,encounter,{startWithCountdown:true});
        };
        showCutscene(cutscene,finish,()=>selector(true),encounter);
    }
    function showCutscene({script,title,location}:Cutscene,finish:()=>void,leave:()=>void,scenery?:Encounter){
        view='scene';modal.classList.remove('story-map-open');
        $('journey-kicker').textContent=`STORY / ${location.toUpperCase()}`;
        $('journey-title').textContent=title;
        $('journey-copy').textContent='';
        buttons([{label:'Next'},{label:'Skip cutscene',run:finish}]);
        if(scenery)sceneryPicker(scenery,$('journey-actions'));
        stopCutscene=mountStoryCutscene($('journey-content'),primary!,script,finish);
        back=leave;open();modal.scrollTop=0;
    }
    function showEncounter(encounter:Encounter,between=false){if(openingFor(encounter)||firstInRegion(encounter))scene(encounter,between);else encounterPreview(encounter);}
    function selector(story:boolean){
        syncRoute();carryStage=null;pendingNotice='';
        view=story?'worlds':'levels';modal.classList.toggle('story-map-open',story);const save=progress.snapshot();
        $('journey-kicker').textContent=story?`STORY / ${save.cleared.length} OF ${total} ENCOUNTERS CLEARED`:'FREE PLAY / LEVEL SELECT';
        $('journey-title').textContent=story?'The road to Verse Gate.':'Pick a place to fight.';
        const routeCopy=`${STORY_OPPONENTS.length} distinct rivals across ${total} encounters. Victories recruit story fighters; the three Relic guardians keep their Hub-only player unlocks. Sproto Ranch is the middle chapter. The final three zones are HPOS10i Club (Bar), The Hatchery, then Verse Gate. The art duo closes the Hatchery; Nick then Juicy lead into the Morelight and VMU finale at Verse Gate. ${noteLine()}`;
        const once=(id:'journey'|'free-play'|'god-mode')=>{const line=menuLine(id);if(!line||journal.seen(id))return '';journal.mark(id);return `${line.speaker}: ${line.text} `;};
        $('journey-copy').textContent=story?`${once('journey')}${save.openRoute?once('god-mode'):''}${routeCopy}`:`${once('free-play')}Standalone matches with your sparring settings. ${noteLine()}`;
        if(story&&save.openRoute)$('journey-copy').textContent=`GOD MODE: every encounter is open. Pick any rival on the map. Wins still save and recruit. ${$('journey-copy').textContent}`;
        const leaving=menuLine('return-hub');
        if(leaving)for(const id of ['return-hub','journey-hub'])document.getElementById(id)?.setAttribute('title',leaving.text);
        const content=$('journey-content');content.replaceChildren();const grid=document.createElement('div');grid.className='world-grid'+(story?' campaign-chapter-list':'');content.append(grid);
        for(const level of story?worlds:STAGES){
            const encounters=STORY_ENCOUNTERS.filter(e=>e.stage===level.id),first=encounters[0],last=encounters.at(-1);
            const available=encounters.find(e=>progress.canPlay(e.index)&&!progress.isCleared(e.index))??encounters.find(e=>progress.canPlay(e.index));
            const locked=story&&!available,done=story&&encounters.every(e=>progress.isCleared(e.index));
            const button=document.createElement('button');button.className='world-card';button.style.setProperty('--stage-accent',level.accent);button.dataset.stage=level.id;button.disabled=locked;
            button.style.backgroundImage=`linear-gradient(90deg,#101a2ce8,#101a2c80),url('${webpCopy(stageImageSource(level.id))}')`;button.style.backgroundSize='cover';button.style.backgroundPosition='center';
            button.innerHTML=`<span>${story?`STAGE ${first.chapter} / ENCOUNTERS ${first.index+1}–${last!.index+1}`:'FREE PLAY ARENA'}${done?' / CLEARED':locked?' / LOCKED':''}</span><strong>${level.name}</strong><small>${level.theme}</small><em>${story?(locked?'CLEAR THE PREVIOUS LOCATION':`${encounters.filter(e=>progress.isCleared(e.index)).length} / ${encounters.length} CLEARED`):'FREE PLAY ARENA'}</em>`;
            button.onclick=()=>{if(locked)return;if(!story){void launch(level.id);return;}showEncounter(available!);};grid.append(button);
        }
        if(story)hooks.map?.(content,progress,encounter=>showEncounter(encounter));
        buttons(story?[
            {label:save.completed?'Replay from the beginning':'Continue story',run:()=>showEncounter(STORY_ENCOUNTERS[save.nextIndex??0],true)},
            {label:'Cutscene viewer',run:cutsceneViewer},
            {label:'Free-play levels',run:()=>selector(false)},{label:'Back to arena',run:close},
        ]:[{label:'Story route',run:()=>selector(true)},{label:'Back to arena',run:close}]);
        back=close;open();
    }
    function cutsceneViewer(){
        view='cutscenes';carryStage=null;modal.classList.remove('story-map-open');
        $('journey-kicker').textContent='STORY';
        $('journey-title').textContent='Cutscene viewer';
        $('journey-copy').textContent='';
        const grid=document.createElement('div');grid.className='story-cutscene-gallery';
        const shelfUnlocked=journal.hasKnowledge('Burnt Lantern') && journal.hasKnowledge('Bar Matchbook');
        const cards=Object.values(cutscenes).filter(scene=>scene!==cutscenes.keepsakes || shelfUnlocked).map(cutscene=>{
            const button=document.createElement('button');button.type='button';button.className='story-cutscene-card';
            const image=document.createElement('img');image.alt='';image.loading='lazy';image.decoding='async';
            image.src=storyCutsceneArt(cutscene.script.folder,cutscene.script.panels[0].art);
            const title=document.createElement('strong');title.textContent=cutscene.title;
            const location=document.createElement('small');location.textContent=cutscene.location;
            button.append(image,title,location);
            button.onclick=()=>showCutscene(cutscene,cutsceneViewer,cutsceneViewer);
            button.onkeydown=preventRepeatedEnter;
            return button;
        });
        grid.append(...cards);$('journey-content').replaceChildren(grid);
        back=()=>selector(true);
        buttons([{label:'Story map',run:back}]);
        primary=cards[0];open();modal.scrollTop=0;
    }
    function beforeBossOutro(form:string|undefined,playOutro:()=>void){
        if(active?.gauntlet!=='final')return false;
        const opponent=active.opponents[wave];
        let cutscene:Cutscene;
        if(form==='mecha'&&opponent==='vela'&&settled===0)cutscene=cutscenes.morelightAfter;
        else if(form==='vmu'&&opponent==='vaudream'&&settled===0)cutscene=cutscenes.vmuAfter;
        else return false;
        const finish=()=>{
            if(!modal.open)return;
            playOutro();close();
        };
        showCutscene(cutscene,finish,finish);
        return true;
    }
    // Save a victory at KO. A second callback cannot award another bout or rival.
    function finishMatch(winner:number){
        if(!active||launching||settled!==null||![0,1,2].includes(winner))return false;
        if(winner===0){
            const completedBefore=progress.snapshot().completed;
            if(!progress.win(active.index,wave))return false;
            completedRoute=!completedBefore&&progress.snapshot().completed;
            // Persist keepsakes with the route clear even if the player reloads during the art.
            const won=resultDialogue(active.id,wave,active.stage,'win',playerId(),active.opponents.length>1);
            const nextStage=nextFightStage(active,winner,wave);
            const clear=nextStage && nextStage!==active.stage ? clearDialogue(active.stage) : undefined;
            const ending=active.opponents[wave]==='vaudream' ? endingDialogue(isFatHeadDave(playerId())) : undefined;
            rememberedAtKO=grantCards([...won.pickups,...(clear?.pickups??[]),...(ending?.pickups??[])]);
        }
        difficultyRetry.record(active.id,winner,wave===active.opponents.length-1);
        settled=winner;if(winner!==0)progress.abandonRun();status();return true;
    }
    function onRoundEnd(winner:number):boolean{
        if(!active||launching)return false;
        if(settled===null&&!finishMatch(winner))return false;
        const encounter=active,result=settled!,finishedWave=wave;active=null;settled=null;
        onScreenWon=result===0&&finishedWave+1===encounter.opponents.length;
        carryStage=nextFightStage(encounter,result,finishedWave);
        if(result===0){
            const nextWave=finishedWave+1;
            if(nextWave<encounter.opponents.length){
                const handoff=resultDialogue(encounter.id,finishedWave,encounter.stage,'win',playerId(),encounter.opponents.length>1);
                const remembered=rememberedAtKO.splice(0);
                pendingNotice=[handoff.quotes[0]?.text,...remembered].filter(Boolean).join(' ');
                const nextOpponent=encounter.opponents[nextWave];
                const intro=encounter.gauntlet==='art'&&nextOpponent===ARTCHICK?cutscenes.artchickBefore
                    :encounter.gauntlet==='final'&&nextOpponent==='vaudream'?cutscenes.vmu:undefined;
                if(intro){
                    showCutscene(intro,
                        ()=>{void launch(encounter.stage,encounter,{nextWave,assist:assisted,startWithCountdown:true});},
                        ()=>{progress.abandonRun();selector(true);});
                }else void launch(encounter.stage,encounter,{nextWave,assist:assisted});
                return true;
            }
            const finish=()=>showResult(encounter,result,finishedWave);
            const leave=()=>selector(true);
            if(encounter.gauntlet==='art'&&encounter.opponents[finishedWave]===ARTCHICK){
                showCutscene(cutscenes.artchickAfter,finish,leave);
                return true;
            }
            if(encounter.gauntlet==='nick-juicy'){
                showCutscene(cutscenes.nickJuicyAfter,finish,leave);
                return true;
            }
            if(encounter.opponents[finishedWave]==='vaudream'){
                showCutscene(cutscenes.whiteStep,finish,finish);
                return true;
            }
            const victoryScene=encounter===trenchesOpening ? cutscenes.yannix : encounterVictories[encounter.id];
            if(victoryScene){
                showCutscene(victoryScene,finish,leave);
                return true;
            }
        }
        showResult(encounter,result,finishedWave);
        return true;
    }
    function showResult(encounter:Encounter,result:number,finishedWave:number){
        view='result';$('journey-content').replaceChildren();$('journey-kicker').textContent=`STORY / ENCOUNTER ${encounter.index+1} OF ${total}`;
        if(result===0){
            const save=progress.snapshot(),next=nextEncounter(encounter);
            const finaleWon=encounter.opponents[finishedWave]==='vaudream',ended=finaleWon||completedRoute;
            if(!finaleWon&&next&&(next.stage!==encounter.stage||next.gauntlet==='nick-juicy')){scene(next,true,encounter);return;}
            const spoken=resultDialogue(encounter.id,finishedWave,encounter.stage,'win',playerId(),encounter.opponents.length>1);
            const ending=finaleWon?endingDialogue(isFatHeadDave(playerId())):undefined;
            const cards=[...spoken.onScreen,...(ending?.onScreen??[]),...rememberedAtKO.splice(0)];
            const lines:SpokenLine[]=[...spoken.quotes,...spoken.aftermath,...(ending?.lines??[])];
            if(finaleWon){
                const {folder,panels}=cutscenes.whiteStep.script;
                const last=panels[panels.length-1];
                const still=document.createElement('img');
                still.className='story-ending-still';
                still.src=storyCutsceneArt(folder,last.art);
                still.alt=last.description;
                $('journey-content').append(still);
            }
            if(lines.length||cards.length)$('journey-content').append(storyLineList(lines,cards));
            uiSound('ui_result_tally');
            if(finaleWon){uiSound('mus_stinger_chapter_clear');uiSound('ui_reward_chime',{delay:1.2});}
            else if(progress.lastBonus())uiSound('ui_reward_chime',{delay:.35});
            $('journey-title').textContent=ended?CAMPAIGN_WIN_TITLE:`${names(encounter)} ${encounter.opponents.every(isStoryRecruitable)?'recruited':'defeated'}!`;
            $('journey-copy').textContent=ended&&save.completed?`All ${STORY_OPPONENTS.length} installed rivals defeated. God Mode is unlocked and stays unlocked as the roster grows. ${noteLine()}`:`${save.cleared.length} of ${total} encounters cleared. ${bonusNote()}${recruitNote(encounter)} ${noteLine()}`;
            buttons(next?[{label:`Next: ${ROSTER[next.opponent].name}`,run:()=>{if(openingFor(next))scene(next);else void launch(next.stage,next);}},{label:'Story route',run:()=>selector(true)}]:[{label:'Story route',run:()=>selector(true)},{label:'Free-play levels',run:()=>selector(false)}]);
        }else{
            const spoken=resultDialogue(encounter.id,finishedWave,encounter.stage,result===2?'draw':'lose',playerId(),encounter.opponents.length>1);
            if(spoken.quotes.length)$('journey-content').append(storyLineList(spoken.quotes));
            // Loss or draw: the tally only. There is no vo_continue line (the announcer's vo_you_lose already played at KO).
            uiSound('ui_result_tally');
            $('journey-title').textContent=result===2?'Draw — try this encounter again.':'Retry this encounter.';
            $('journey-copy').textContent=`${gauntletNote(encounter)}${ROSTER[encounter.opponent].name} is waiting. Defeats and draws do not advance the route. Already earned recruits are kept. ${noteLine()}`;
            const actions=[{label:'Retry match',run:()=>{void launch(encounter.stage,encounter);}},{label:'Story route',run:()=>selector(true)}];
            if(difficultyRetry.offered(encounter.id) && storyDifficulty(encounter,STORY_ENCOUNTERS,true)<storyDifficulty(encounter,STORY_ENCOUNTERS)){
                $('journey-copy').textContent+=' Optional help: retry with an easier CPU. Your fighter and rival stats stay the same.';
                actions.splice(1,0,{label:'Retry with easier CPU',run:()=>{void launch(encounter.stage,encounter,{assist:true});}});
            }
            buttons(actions);
        }
        status();back=()=>selector(true);open();
    }
    $('story-worlds').onclick=()=>{
        if(hooks.beforeStory)void hooks.beforeStory().then(confirmed=>{if(confirmed)selector(true);});
        else selector(true);
    };const levelSelect=document.getElementById('free-levels');
    if(levelSelect)levelSelect.onclick=()=>selector(false);
    $('journey-back').onclick=()=>back();
    modal.addEventListener('close',()=>{if(!modal.open){stopCutscene?.();stopCutscene=null;}});
    modal.addEventListener('cancel',e=>{e.preventDefault();if(typeof document.dispatchEvent==='function'&&typeof CustomEvent==='function')document.dispatchEvent(new CustomEvent('sproto-menu-ui',{bubbles:true}));back();});progress.subscribe(status);status();
    return {
        get isOpen(){return modal.open;},/** Open between two fights, on a result or the map, and not on a scene. */get isResting(){return modal.open&&view!=='scene'&&view!=='cutscenes';},/** The hub session has ended: the note is another one now, behind the dialog and in it. */refreshStatus:()=>status(),get isActive(){return !!active;},get isLaunching(){return launching;},
        /** The bout on screen has ended and nothing replaced it: 'retry' after a loss or a broken-off gauntlet, 'won' after a clear. */
        get roundOver():'retry'|'won'|null{return onScreen&&!active&&!launching?onScreenWon?'won':'retry':null;},
        openMap:()=>selector(true),finishMatch,onRoundEnd,beforeBossOutro,
        /** Rival line for the versus card. A gauntlet handoff can add the bout that just ended. */
        versusLine(rivalId:string){
            if(card?.rival===rivalId)return card.text;
            if(!active||active.opponents[wave]!==rivalId)return undefined;
            return versusQuote(active.id,wave,active.stage).text;
        },
        /** Stage of the next story fight while the player is between two fights, else null. Main keeps the song when its zone matches. */
        get musicCarry():StageId|null{return active&&settled!==null?nextFightStage(active,settled,wave):carryStage;},
        retryMatch(){
            if(launching)return true;
            // Also a bout that already ended: an uncounted round of it must never start.
            const encounter=active??onScreen;
            if(encounter){progress.abandonRun();settled=null;void launch(encounter.stage,encounter);return true;}
            settled=null;progress.abandonRun();return false;
        },
        leaveStory(){runGeneration++;launching=false;progress.abandonRun();active=null;onScreen=null;settled=null;wave=0;carryStage=null;status();},
        snapshot:()=>({active:active?.stage??null,encounter:active?{...active,opponents:[...active.opponents]}:null,wave,assisted,cpuSkill:active?storyDifficulty(active,STORY_ENCOUNTERS,assisted):null,opponent:active?.opponents[wave]??null,view,launching,...progress.snapshot()}),
    };
}
