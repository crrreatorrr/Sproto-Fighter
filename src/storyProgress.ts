import {PLAYABLE_FIGHTERS,isPairedFighter,type PlayableFighterId} from './core';
import {STORY_STAGE_IDS,type StageId} from './stage';
import {CAMPAIGN_RIVAL_IDS,RELIC_GUARDIAN_RIVALS,STORY_RIVAL_TARGET} from './campaignRoster';
export {CAMPAIGN_RIVAL_IDS,RELIC_GUARDIAN_RIVALS,STORY_RIVAL_TARGET} from './campaignRoster';

// Each historical save remains untouched. Older tabs cannot overwrite this revision.
export const LEGACY_STORY_SAVE_KEY='sproto-arena-story-v1';
export const PREVIOUS_STORY_SAVE_KEY='sproto-arena-story-v2';
export const STORY_SAVE_KEY='sproto-arena-story-v3';
export const STORY_TARGET_ROSTER=STORY_RIVAL_TARGET;
export const STARTER_FIGHTERS:readonly PlayableFighterId[]=['highsproto','bront'];
// Optional user-supplied rivals come late in the route (just before the moved opening rivals) only when actually registered.
// String pins keep this module compatible with the original 102-fighter registry.
export const CAMPAIGN_RECRUITS:readonly string[]=['satoshi','xalt','potocaicai'];
/**
 * Former opening rivals fought late, just before the twins: FreshPrinceOfBellend back to Yoyo
 * (battles 26 down to 4 of the earlier order), then Bongraker, then Halloween 2008. Only the battle
 * order changes; each battle number keeps its stage, map marker and difficulty.
 * Sprotel Bitcoin is then moved to the final Bar slot.
 */
export const LATE_ROUTE_RIVALS:readonly string[]=[
    'freshprince','blorfo','rlarsson','thxobama','lifeisameme','leviosa','gpm','bimba','erik','nate','bigswole','mandela',
    'alpha777','vamp','crapto','dumpstar','guest14','guest13','guest12','guest11','guest10','guest09','guest08',
    'rune','zephyr','stonedalabamahuman',
];
// Player recruitment remains Hub-only for all five; three are story guardians.
// Existing earned recruits from older saves remain valid.
export const RELIC_ONLY_RECRUITS:readonly string[]=['captain','sproto2616','sproto3152','sproto3215','sproto1870'];
export const isStoryRecruitable=(id:string)=>!RELIC_ONLY_RECRUITS.includes(id);
/** Every third cleared encounter also recruits a rival from far down the route, so the roster opens faster than one fighter per win. */
export const BONUS_RECRUIT_EVERY=3;
/** The last two chapters (the Hatchery and Verse Gate) keep their fighters as rewards for beating them. */
const BONUS_PROTECTED_CHAPTERS=2;
/** Hatchery pins and the supplied recruits stay rewards for beating them, even where the battle order puts them in an earlier chapter's slots. */
export const HATCHERY_PINS:readonly string[]=['michael','buddhashadow','theo','stonedalabamahuman'];
const BONUS_PROTECTED_FIGHTERS=new Set<string>([...HATCHERY_PINS,...CAMPAIGN_RECRUITS]);
const curatedRivals=new Set(CAMPAIGN_RIVAL_IDS);
// Frozen orders are migration schemas, never the source of the live campaign roster.
export const LEGACY_STORY_OPPONENTS:readonly PlayableFighterId[]=['zephyr', 'mox', 'rune', 'guest07', 'guest08', 'guest09', 'guest10', 'guest11', 'guest12', 'guest13', 'guest14', 'dumpstar', 'crapto', 'vamp', 'alpha777', 'mandela', 'bigswole', 'nate', 'nick', 'captain', 'highsproto', 'erik', 'bimba', 'gpm', 'leviosa', 'lifeisameme', 'thxobama', 'rlarsson', 'blorfo', 'michael', 'freshprince', 'mlk', 'sproto102', 'sproto215', 'sproto313', 'sproto651', 'sproto763', 'sproto818', 'sproto831', 'sproto834', 'sproto837', 'sproto865', 'sproto943', 'sproto999', 'sproto1011', 'sproto1093', 'sproto1187', 'sproto1335', 'sproto1345', 'sproto1414', 'sproto1477', 'sproto1601', 'sproto1668', 'sproto1815', 'sproto1870', 'sproto2101', 'sproto2177', 'sproto2322', 'sproto2381', 'sproto2531', 'sproto2569', 'sproto2616', 'sproto2789', 'sproto2884', 'sproto3106', 'sproto3152', 'sproto3215', 'uncmasterflex', 'vitaliketh', 'urmometh', 'chaton', 'loadthebags', 'sisma', 'captainhowdy', 'sprotosales', 'sprog', 'jasper', 'aaron', 'brainsprot', 'sober', 'olnoname', 'greatcharly', 'sproto282', 'sproto704', 'sproto832', 'sproto1499', 'sproto1625', 'sproto2010', 'sproto2075', 'sproto2210', 'sproto2344', 'sproto3181', 'sproto3224', 'sproto3235', 'gryph', 'godmod3d', 'nosmileclown', 'duo', 'vela', 'vaudream'];

const previousReturning=LEGACY_STORY_OPPONENTS.filter(id=>id!=='highsproto');
export const PREVIOUS_STORY_OPPONENTS:readonly PlayableFighterId[]=[...previousReturning.slice(0,-2),'rivet',...previousReturning.slice(-2)];
export interface Encounter {
    id:string;index:number;opponent:PlayableFighterId;opponents:readonly PlayableFighterId[];
    stage:StageId;chapter:number;gauntlet?:'art'|'nick-juicy'|'final';
}
const singleId=(id:string)=>`story-v1-${id}`;
const groupId=(ids:readonly string[])=>ids.length===1?singleId(ids[0]):`story-v3-gauntlet-${ids.join('+')}`;

/** Curated, registered rivals appear once; missing art/IDs never become fake entries. */
export function campaignForStages(stages:readonly StageId[]=STORY_STAGE_IDS,registered:readonly PlayableFighterId[]=PLAYABLE_FIGHTERS):Encounter[]{
    if(stages.length<3)throw new Error('Campaign requires at least three story locations.');
    const available=new Set(registered),starters=new Set<PlayableFighterId>(STARTER_FIGHTERS);
    const pinned=CAMPAIGN_RECRUITS.flatMap(pin=>{const id=registered.find(candidate=>candidate===pin);return id?[id]:[];});
    const hatchery=HATCHERY_PINS.flatMap(pin=>{const id=registered.find(candidate=>candidate===pin);return id?[id]:[];});
    const tail=new Set<PlayableFighterId>([...hatchery,...pinned,'rivet','sproto865','sproto943','nick','guest07','vela','vaudream']);
    const relicOnly=new Set<string>(RELIC_ONLY_RECRUITS);
    const ordered=[...new Set([...PREVIOUS_STORY_OPPONENTS,...CAMPAIGN_RIVAL_IDS])].filter((id):id is PlayableFighterId=>available.has(id as PlayableFighterId)&&curatedRivals.has(id)&&!starters.has(id as PlayableFighterId)&&!relicOnly.has(id));
    const regular=ordered.filter(id=>!tail.has(id)&&!isPairedFighter(id));
    const paired=ordered.filter(id=>!tail.has(id)&&isPairedFighter(id));
    const route:Encounter[]=[];
    function append(opponents:readonly PlayableFighterId[],chapter:number,gauntlet?:Encounter['gauntlet']){
        const present=opponents.filter(id=>available.has(id)&&curatedRivals.has(id)&&!starters.has(id)&&!relicOnly.has(id));if(!present.length)return;
        route.push({id:groupId(present),index:route.length,opponent:present[0],opponents:present,stage:stages[chapter],chapter:chapter+1,...(present.length>1&&gauntlet?{gauntlet}:{})});
    }
    regular.forEach((id,index)=>append([id],Math.min(stages.length-3,Math.floor(index*(stages.length-2)/Math.max(1,regular.length)))));
    for(const id of hatchery)append([id],stages.length-2);
    for(const id of paired)append([id],stages.length-2);
    for(const id of pinned)append([id],stages.length-2);
    append(['rivet'],stages.length-2);
    append(['sproto865','sproto943'],stages.length-2,'art');
    append(['nick','guest07'],stages.length-1,'nick-juicy');
    append(['vela','vaudream'],stages.length-1,'final');
    for(const guardian of RELIC_GUARDIAN_RIVALS){
        const opponent=registered.find(id=>id===guardian.id);if(!opponent)continue;
        const stage=stages.find(id=>id===guardian.stage)??stages[0];
        const insertion=route.reduce((last,e,index)=>e.stage===stage?index+1:last,0);
        route.splice(insertion,0,{id:singleId(opponent),index:0,opponent,opponents:[opponent],stage,chapter:stages.indexOf(stage)+1});
    }
    return battleOrder(route).map((encounter,index)=>({...encounter,index}));
}
/**
 * Reorders who is fought at each battle number while every slot keeps its place: its stage, chapter and
 * map marker stay where the route put them. Before Golden Sproto the order ends with the recruits, the
 * moved opening rivals (LATE_ROUTE_RIVALS) and then every twin. Sprotel Bitcoin instead closes the
 * Bar chapter. StonedAlabamaHuman closes the single-body stretch before the twins.
 */
function battleOrder(route:readonly Encounter[]):Encounter[]{
    const golden=route.findIndex(e=>e.opponent==='rivet'),end=golden<0?route.length:golden;
    const single=(e:Encounter)=>e.opponents.length===1&&!e.gauntlet;
    const pick=(ids:readonly string[])=>ids.flatMap(id=>route.slice(0,end).filter(e=>single(e)&&e.opponent===id));
    const recruits=pick(CAMPAIGN_RECRUITS),late=pick(LATE_ROUTE_RIVALS);
    const twins=route.slice(0,end).filter(e=>single(e)&&isPairedFighter(e.opponent));
    const moved=new Set([...recruits,...late,...twins]);
    const order=[...route.slice(0,end).filter(e=>!moved.has(e)),...recruits,...late,...twins,...route.slice(end)];
    const barFinale=route.reduce((last,e,index)=>e.stage==='bar'?index:last,-1);
    const sprotel=order.findIndex(e=>e.opponent==='guest10');
    if(barFinale>=0&&sprotel>=0){
        const [encounter]=order.splice(sprotel,1);
        order.splice(barFinale,0,encounter);
    }
    return route.map((slot,index)=>({...order[index],stage:slot.stage,chapter:slot.chapter}));
}
export const STORY_ENCOUNTERS=campaignForStages();
export const STORY_OPPONENTS:readonly PlayableFighterId[]=STORY_ENCOUNTERS.flatMap(e=>e.opponents);
export const TWIN_ENCOUNTER_START=STORY_ENCOUNTERS.findIndex(e=>isPairedFighter(e.opponent));
export const ART_GAUNTLET_INDEX=STORY_ENCOUNTERS.findIndex(e=>e.gauntlet==='art');
export const NICK_JUICY_GAUNTLET_INDEX=STORY_ENCOUNTERS.findIndex(e=>e.gauntlet==='nick-juicy');
export const FINALE_START=STORY_ENCOUNTERS.findIndex(e=>e.gauntlet==='final');
export const STORY_ROSTER_COUNTS={installed:PLAYABLE_FIGHTERS.length,target:STORY_TARGET_ROSTER,missing:Math.max(0,STORY_RIVAL_TARGET-STORY_OPPONENTS.length),rivals:STORY_OPPONENTS.length,encounters:STORY_ENCOUNTERS.length} as const;

type Save={version:3;cleared:string[];unlocked:string[];godModeUnlocked:boolean};
type KeyValue={getItem(key:string):string|null;setItem(key:string,value:string):void;removeItem(key:string):void};
/** What the account store uses of the hub SDK (its `ProgressCloud`): the cloud save, and the record of an import. */
export type StoryCloud={onBeforeExit?(callback:()=>void):()=>void;importStatus?():Promise<{decision:'imported'|null;accountName:string}|null>;recordImport?(decision:'imported'):Promise<void>;loadSave?():Promise<{data:Record<string,unknown>|null;updatedAt:number}>;writeSave?(data:Record<string,unknown>,opts?:{keepalive?:boolean}):Promise<{data:Record<string,unknown>|null;updatedAt:number}>};
export type StoryOwner={kind:'device'}|{kind:'pending'}|{kind:'account';playerId:string};
/** The part of the hub SDK's `ProgressStore` story progress uses. */
export interface StoryStore<T>{
    get():T;owner():StoryOwner;sync():'local'|'syncing'|'synced'|'offline'|'error';persistent():boolean;
    update(advance:(current:T)=>T):T;refresh():void;watches(key:string|null):boolean;subscribe(listener:()=>void):()=>void;
    hold():void;attach(cloud:StoryCloud,playerId:string):Promise<void>;release():void;flush():Promise<void>;
    /** Page exit: one keepalive `save.put` of unsynced account progress (SDK 0.9.0). False when nothing was sent. */
    flushKeepalive():boolean;
    /** After `attach`: this browser's own progress, to add to the account. Null when there is nothing to ask (SDK 0.17.0). */
    importOffer?():Promise<StoryImportOffer|null>;
}
/** The question "Add progress from this device?" (the hub SDK's `ImportOffer`). Closing it without an answer stores nothing. */
export interface StoryImportOffer{accountName:string;summary:string[];accept():Promise<'imported'|'pending'|'failed'>;decline():Promise<void>}
export interface StoryStoreOptions<T>{
    key:string;storage:KeyValue|null;model:{empty():T;normalize(raw:unknown):T;merge(a:T,b:T):T};
    readLegacy?(storage:KeyValue):unknown;onError?(error:unknown):void;
    import?:{from(device:T,account:T):T|null;summary?(device:T,account:T):string[]};
}
/** Builds the store that keeps the progress: the hub SDK's `createProgressStore` in the browser (src/accountProgress.ts). */
export type StoryStoreFactory=<T>(options:StoryStoreOptions<T>)=>StoryStore<T>;

/**
 * This browser's progress only, with no hub accounts. Tests and Node tools use it; the game
 * itself uses the hub SDK's store, which adds accounts and the cloud save on the same terms.
 */
export const browserOnlyStore:StoryStoreFactory=<T,>(o:StoryStoreOptions<T>):StoryStore<T>=>{
    const {storage,model,key}=o,listeners=new Set<()=>void>();
    let persistent=!!storage;
    const read=():T=>{
        if(!storage)return model.empty();
        let raw:string|null=null;
        try{raw=storage.getItem(key);}catch{persistent=false;}
        let value=model.normalize((()=>{try{return JSON.parse(raw||'null') as unknown;}catch{return null;}})());
        if(o.readLegacy)value=model.merge(value,model.normalize(o.readLegacy(storage)));
        return value;
    };
    let value=read();
    const emit=()=>{for(const listener of listeners)listener();};
    return {
        get:()=>value,owner:()=>({kind:'device'}),sync:()=>'local',persistent:()=>persistent,
        update(advance){
            value=model.merge(model.merge(value,read()),model.normalize(advance(value)));
            try{if(!storage)throw new Error('Storage unavailable');storage.setItem(key,JSON.stringify(value));persistent=true;}catch{persistent=false;}
            emit();return value;
        },
        refresh(){value=model.merge(value,read());emit();},
        watches:changed=>changed===null||changed===key,
        subscribe(listener){listeners.add(listener);return ()=>{listeners.delete(listener);};},
        hold(){},attach:async()=>{throw new Error('Hub accounts need the hub SDK progress store.');},release(){},flush:async()=>{},flushKeepalive:()=>false,
    };
};
export type SaveStorage=Pick<Storage,'getItem'|'setItem'>&Partial<Pick<Storage,'removeItem'>>;
const fighterToken=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9_-]{1,100}$/.test(value);
const encounterToken=(value:unknown):value is string=>typeof value==='string'&&/^story-(?:v1-[a-z0-9_-]+|v3-gauntlet-[a-z0-9_+\-]+)$/.test(value)&&value.length<=300;
function record(value:unknown,version:number){
    return value&&typeof value==='object'&&(value as {version?:unknown}).version===version
        ?value as {cleared?:unknown;unlocked?:unknown;godModeUnlocked?:unknown}:null;
}

/** The optional route/registry parameters support isolated migration and expansion checks. */
export function createStoryProgress(storage?:SaveStorage|null,encounters:readonly Encounter[]=STORY_ENCOUNTERS,registered:readonly PlayableFighterId[]=PLAYABLE_FIGHTERS,createStore:StoryStoreFactory=browserOnlyStore){
    const available=new Set<string>(registered),starterIds=STARTER_FIGHTERS.filter(id=>available.has(id));
    const isAvailable=(id:string):id is PlayableFighterId=>available.has(id);
    const empty=():Save=>({version:3,cleared:[],unlocked:[...starterIds],godModeUnlocked:false});
    const routeComplete=(cleared:ReadonlySet<string>)=>encounters.length>0&&encounters.every(e=>cleared.has(e.id));
    // Bonus recruits come from the far end of the route, working backwards, and skip gauntlets, the
    // last two chapters and Relic-only fighters. One is granted by the win that brings the cleared
    // count to a multiple of three, never on load: a save that already cleared a route keeps every
    // later-added fighter to earn, and reloads or other tabs cannot recruit anyone.
    const lastOpenChapter=Math.max(0,...encounters.map(e=>e.chapter))-BONUS_PROTECTED_CHAPTERS;
    const bonusPool=encounters.filter(e=>!e.gauntlet&&e.opponents.length===1&&e.chapter<=lastOpenChapter&&isStoryRecruitable(e.opponent)&&!BONUS_PROTECTED_FIGHTERS.has(e.opponent)).map(e=>e.opponent).reverse();
    function normalize(value:unknown):Save{
        const data=record(value,3);if(!data)return empty();
        // Retain syntactically valid future IDs in storage so a stale tab cannot erase
        // progress earned by a newer roster. Only registered IDs are exposed by snapshot.
        const cleared=new Set<string>((Array.isArray(data.cleared)?data.cleared:[]).filter(encounterToken));
        const unlocked=new Set<string>([...starterIds,...(Array.isArray(data.unlocked)?data.unlocked:[]).filter(fighterToken)]);
        // Nick and Juicy used to be separate v3 encounters. Both recorded wins
        // satisfy their regrouped encounter; an unlock alone never counts as a win.
        // Keep the original IDs too so older open tabs cannot erase earned progress.
        for(const encounter of encounters)if(encounter.opponents.length>1&&encounter.opponents.every(id=>cleared.has(singleId(id))))cleared.add(encounter.id);
        for(const encounter of encounters)if(cleared.has(encounter.id))for(const id of encounter.opponents)if(isStoryRecruitable(id))unlocked.add(id);
        return {version:3,cleared:[...cleared],unlocked:[...unlocked],godModeUnlocked:data.godModeUnlocked===true||routeComplete(cleared)};
    }
    function migrate(value:unknown,version:1|2):Save{
        const data=record(value,version);if(!data)return empty();
        const order=version===1?LEGACY_STORY_OPPONENTS:PREVIOUS_STORY_OPPONENTS;
        const cleared=new Set(Array.isArray(data.cleared)?data.cleared:[]),won=new Set<string>(),unlocked=new Set<string>(starterIds);
        let prefixLength=0;
        for(const id of order){if(!cleared.has(singleId(id)))break;won.add(id);unlocked.add(id);prefixLength++;}
        // Old Morelight wins recruited him but never saved the midpoint of that finale.
        if(prefixLength===order.length-1)won.delete('vela');
        for(const id of (Array.isArray(data.unlocked)?data.unlocked:[]).filter(fighterToken))unlocked.add(id);
        if(version===1)unlocked.add('rivet');
        const completed=prefixLength===order.length;
        if(completed)won.add('rivet');
        const migrated=encounters.filter(e=>e.opponents.every(id=>won.has(id))).map(e=>e.id);
        return normalize({version:3,cleared:migrated,unlocked:[...unlocked],godModeUnlocked:completed});
    }
    function combine(...saves:Save[]):Save{
        return normalize({version:3,cleared:saves.flatMap(s=>s.cleared),unlocked:saves.flatMap(s=>s.unlocked),godModeUnlocked:saves.some(s=>s.godModeUnlocked)});
    }
    /** What the player would see arrive: story wins and fighters this browser has and the account lacks, without the Relic five. */
    function missing(device:Save,account:Save){
        const have=new Set([...account.cleared,...account.unlocked]);
        return {wins:encounters.filter(e=>device.cleared.includes(e.id)&&!have.has(e.id)),fighters:device.unlocked.filter(id=>isAvailable(id)&&isStoryRecruitable(id)&&!have.has(id))};
    }
    const count=(n:number,one:string,many:string)=>n?[`${n} ${n===1?one:many}`]:[];
    /**
     * Adds this browser's progress to a hub account, once, after the player said yes. The Relic five stay behind
     * (the hub alone hands them out), and so does God Mode: `normalize` grants it when the route is complete.
     * `combine` alone would bring both.
     */
    const importRules={
        from(device:Save,account:Save):Save|null{
            const {wins,fighters}=missing(device,account);
            if(!wins.length&&!fighters.length)return null;
            return normalize({version:3,cleared:[...account.cleared,...device.cleared],unlocked:[...account.unlocked,...device.unlocked.filter(isStoryRecruitable)],godModeUnlocked:account.godModeUnlocked});
        },
        summary(device:Save,account:Save){const {wins,fighters}=missing(device,account);return [...count(wins.length,'story win','story wins'),...count(fighters.length,'fighter','fighters')];},
    };
    /** Save slots (this browser's or an account's) that held something this version cannot read. */
    const setAside=new Set<string>();
    const saveSlot=(key:string)=>key===STORY_SAVE_KEY||(key.startsWith(STORY_SAVE_KEY+'@')&&!key.endsWith(':unsynced'));
    const unreadable=(raw:string|null)=>{if(!raw)return false;try{const value=JSON.parse(raw) as unknown;return value!==null&&!record(value,3);}catch{return true;}};
    /** Copy an unreadable or newer save beside its key before the first write replaces it. Earlier copies are never overwritten. */
    function keepUnreadable(source:SaveStorage,key:string){
        const raw=source.getItem(key);
        if(!unreadable(raw))return;
        for(let n=1;;n++){
            const copy=`${key}:backup${n>1?'-'+n:''}`,held=source.getItem(copy);
            if(held!==null&&held!==raw)continue;
            if(held===null)source.setItem(copy,raw!);
            setAside.add(key);return;
        }
    }
    try{if(unreadable(storage?.getItem(STORY_SAVE_KEY)??null))setAside.add(STORY_SAVE_KEY);}catch{/* Blocked storage: the store reports it. */}
    const parse=(source:KeyValue,key:string)=>{try{return JSON.parse(source.getItem(key)||'null') as unknown;}catch{return null;}};
    // One copy per owner (this browser outside the hub, or each hub account), kept and
    // synced by the hub SDK. Every copy only grows: combine() unions clears and unlocks.
    const store:StoryStore<Save>=createStore<Save>({
        key:STORY_SAVE_KEY,
        storage:storage?{getItem:k=>storage.getItem(k),setItem:(k,v)=>{if(saveSlot(k))keepUnreadable(storage,k);storage.setItem(k,v);},removeItem:k=>storage.removeItem?.(k)}:null,
        model:{empty,normalize,merge:(a,b)=>combine(a,b)},
        // Progress from before v3 belongs to this browser. Like all of its progress, only the player's yes adds it to an account.
        readLegacy:source=>combine(migrate(parse(source,PREVIOUS_STORY_SAVE_KEY),2),migrate(parse(source,LEGACY_STORY_SAVE_KEY),1)),
        onError:error=>console.warn('Story progress could not sync with the hub:',error),
        import:importRules,
    });
    // God Mode opens every encounter. A run started on the open route can finish
    // even if God Mode is switched off mid-gauntlet.
    let run:{id:string;wave:number;open?:boolean}|null=null,openRoute=false,lastBonus:PlayableFighterId|null=null;
    const listeners=new Set<()=>void>();
    const emit=()=>{for(const notify of listeners)notify();};
    store.subscribe(emit);
    const current=()=>store.get();
    const slot=()=>{const o=store.owner();return o.kind==='account'?`${STORY_SAVE_KEY}@${o.playerId}`:STORY_SAVE_KEY;};
    const merge=()=>store.refresh();
    const isCleared=(index:number)=>!!encounters[index]&&current().cleared.includes(encounters[index].id);
    const nextIndex=()=>{const index=encounters.findIndex((_,i)=>!isCleared(i));return index<0?null:index;};
    const onRoute=(index:number)=>isCleared(index)||index===nextIndex();
    const canPlay=(index:number)=>Number.isInteger(index)&&index>=0&&index<encounters.length&&(openRoute||onRoute(index)||(!!run?.open&&run.id===encounters[index].id));
    const currentWave=(index:number)=>run&&run.id===encounters[index]?.id?run.wave:0;
    function abandonRun(){run=null;emit();}
    return {
        snapshot:()=>({version:3 as const,cleared:encounters.filter((_,i)=>isCleared(i)).map(e=>e.id),unlocked:current().unlocked.filter(isAvailable),persistent:store.persistent(),setAside:setAside.has(slot()),owner:store.owner().kind,cloud:store.sync(),completed:routeComplete(new Set(current().cleared)),godModeUnlocked:current().godModeUnlocked,nextIndex:nextIndex(),activeRun:run?{id:run.id,wave:run.wave}:null,openRoute,finaleReady:!!run&&run.wave>0&&encounters.find(e=>e.id===run!.id)?.gauntlet==='final'}),
        isUnlocked:(id:PlayableFighterId)=>available.has(id)&&current().unlocked.includes(id),isCleared,canPlay,currentWave,
        /** True when the encounter is playable without God Mode's open route. */
        isOnRoute:(index:number)=>Number.isInteger(index)&&index>=0&&index<encounters.length&&onRoute(index),
        setOpenRoute(enabled:boolean){if(openRoute===enabled)return;openRoute=enabled;emit();},
        currentOpponent:(index:number)=>encounters[index]?.opponents[currentWave(index)],
        begin(index:number){merge();if(!canPlay(index))return false;run={id:encounters[index].id,wave:0,open:openRoute&&!onRoute(index)};return true;},
        win(index:number,wave=0){
            merge();const encounter=encounters[index];if(!canPlay(index)||!encounter||!Number.isInteger(wave)||wave<0||wave>=encounter.opponents.length)return false;
            if(wave===0){if(run?.id===encounter.id&&run.wave!==0)return false;run={id:encounter.id,wave:0,open:(run?.id===encounter.id&&run.open)||(openRoute&&!onRoute(index))};}
            else if(run?.id!==encounter.id||run.wave!==wave)return false;
            // Progress advances only through the store, which saves it for the current owner.
            const save={...current(),cleared:[...current().cleared],unlocked:[...current().unlocked]};
            const opponent=encounter.opponents[wave];if(isStoryRecruitable(opponent)&&!save.unlocked.includes(opponent))save.unlocked.push(opponent);
            lastBonus=null;
            if(wave===encounter.opponents.length-1){
                const firstClear=!save.cleared.includes(encounter.id);
                if(firstClear)save.cleared.push(encounter.id);run=null;save.godModeUnlocked||=routeComplete(new Set(save.cleared));
                if(firstClear&&encounters.filter(e=>save.cleared.includes(e.id)).length%BONUS_RECRUIT_EVERY===0){
                    const bonus=bonusPool.find(id=>isAvailable(id)&&!save.unlocked.includes(id));
                    if(bonus){save.unlocked.push(bonus);lastBonus=bonus;}
                }
            }
            else run={id:encounter.id,wave:wave+1,open:run.open};
            store.update(()=>save);return true;
        },
        /** The fighter the last win recruited as a bonus, or null. */
        lastBonus:()=>lastBonus,
        abandonRun,abandonFinale:abandonRun,
        sync(){merge();emit();},
        subscribe(listener:()=>void){listeners.add(listener);return ()=>listeners.delete(listener);},
        /** Whose progress this is: the browser, a hub visit still starting, or a hub account. */
        owner:()=>store.owner(),
        /** True when a `storage` event for this key changes the progress shown. */
        watches:(key:string|null)=>store.watches(key),
        /** A hub visit is starting: wins are held until the account is known. */
        // A bout in progress belongs to the save it was fought in. Re-asserting the owner it already has (play
        // without a hub releases the device copy it never left; the same account attaching again) keeps it, and
        // so does a pending visit settling, whose held wins are merged into the save it settles on.
        hold:()=>{if(store.owner().kind!=='pending')run=null;store.hold();},
        /** Show and save `playerId`'s progress, synced with their hub cloud save. */
        attach:(cloud:StoryCloud,playerId:string)=>{const o=store.owner();if(o.kind==='device'||(o.kind==='account'&&o.playerId!==playerId))run=null;return store.attach(cloud,playerId);},
        /** Back to this browser's own progress, for play without a hub session. */
        release:()=>{if(store.owner().kind==='account')run=null;store.release();},
        flush:()=>store.flush(),
        /** The question whether to add this browser's own progress to the account. Null instead of a promise: the account's progress is not in yet. */
        importOffer:():Promise<StoryImportOffer|null>|null=>store.sync()==='synced'&&store.importOffer?store.importOffer():null,
        /** Leaving the page: send unsynced account progress with a request that outlives it. */
        flushKeepalive:()=>store.flushKeepalive(),
    };
}
export type StoryProgress=ReturnType<typeof createStoryProgress>;
