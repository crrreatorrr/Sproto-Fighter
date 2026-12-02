import type { StoryCutscene } from './storyCutscene';
import type { StageId } from './stage';
import {trenchesCutscene} from './trenchesCutscene';
import {afterArtchick,beforeArtchick} from './artchickCutscenes';
import {afterNickJuicy,beforeNickJuicy} from './nickJuicyCutscenes';
import {afterYannix} from './yannixCutscene';
import {beforeMorelight} from './morelightCutscene';
import {afterMorelightMecha} from './morelightMechaCutscene';
import {beforeVMU} from './vmuCutscene';
import {afterVMU} from './vmuAfterCutscene';
import { circuitArrival, marinaArrival, ranchArrival, throneArrival, clubArrival, hatcheryArrival } from './chapterCutscenes';
import { captainGreen, sunGod, clubGuardian, sprotel, buddha, schizos, halloween, golden, whiteStep, keepsakes, zepump, nine } from './journeyCutscenes';

export type Cutscene = {title:string;location:string;script:StoryCutscene};
export const cutscenes = {
    trenches: {title:"Mud Wake",location:'Mudline Trenches',script:trenchesCutscene},
    yannix: {title:"First Quiet",location:'Drainage Floodgate',script:afterYannix},
    artchickBefore: {title:"The Sketchbook",location:'Mint Starlit Nursery',script:beforeArtchick},
    artchickAfter: {title:"Only a Copy",location:'Mint Starlit Nursery',script:afterArtchick},
    nickJuicyBefore: {title:"Little Guys",location:'Red-sun Asteroid Causeway',script:beforeNickJuicy},
    nickJuicyAfter: {title:"Not You",location:'Event Horizon Observatory',script:afterNickJuicy},
    morelightBefore: {title:"Loud Enough",location:'Iceblue Event Horizon',script:beforeMorelight},
    morelightAfter: {title:"Here to Have Fun",location:'Iceblue Event Horizon',script:afterMorelightMecha},
    vmu: {title:"Not in This Build",location:'Violet Final Threshold',script:beforeVMU},
    vmuAfter: {title:"The Gate Splits",location:'Violet Final Threshold',script:afterVMU},
    circuitArrival: {title: "The Route", location: "Circuit Gate", script: circuitArrival},
    marinaArrival: {title: "No Dock", location: "Tidebreak Marina", script: marinaArrival},
    captainGreen: {title: "Not in the Water", location: "Tidebreak Marina", script: captainGreen},
    ranchArrival: {title: "Sunset That Does Not Move", location: "Sproto Ranch", script: ranchArrival},
    throneArrival: {title: "A Lot of Crown", location: "Crown Relay Chamber", script: throneArrival},
    sunGod: {title: "Never the Real One", location: "Crown Relay Chamber", script: sunGod},
    clubArrival: {title: "A Copy of a Room", location: "HPOS10i Club", script: clubArrival},
    clubGuardian: {title: "Past the Club", location: "HPOS10i Club", script: clubGuardian},
    sprotel: {title: "I Pour", location: "HPOS10i Club", script: sprotel},
    hatcheryArrival: {title: "Waiting to Be Born", location: "The Hatchery", script: hatcheryArrival},
    buddha: {title: "Isn’t Theirs", location: "HPOS10i Club", script: buddha},
    schizos: {title: "Find Me", location: "The Hatchery", script: schizos},
    halloween: {title: "The Same Night", location: "The Hatchery", script: halloween},
    golden: {title: "No One Left Below", location: "The Hatchery", script: golden},
    whiteStep: {title: "White Step", location: "The open gate", script: whiteStep},
    keepsakes: {title: "What They Remember", location: "Club back room", script: keepsakes},
    zepump: {title: "Salt Past the Neon", location: "The Hatchery", script: zepump},
    nine: {title: "Last Planted", location: "Mudline Trenches", script: nine},
} satisfies Record<string,Cutscene>;

export const chapterArrivals: Partial<Record<StageId, Cutscene>> = {
    circuit: cutscenes.circuitArrival,
    yacht: cutscenes.marinaArrival,
    ranch: cutscenes.ranchArrival,
    throne: cutscenes.throneArrival,
    bar: cutscenes.clubArrival,
    hatchery: cutscenes.hatcheryArrival,
};

export const encounterVictories: Readonly<Partial<Record<string, Cutscene>>> = {
    'story-v1-sproto999': cutscenes.nine,
    'story-v1-sproto3215': cutscenes.captainGreen,
    'story-v1-sproto2616': cutscenes.sunGod,
    'story-v1-sproto3152': cutscenes.clubGuardian,
    'story-v1-buddhashadow': cutscenes.buddha,
    'story-v1-guest10': cutscenes.sprotel,
    'story-v1-zephyr': cutscenes.halloween,
    'story-v1-sproto1625': cutscenes.schizos,
    'story-v1-zepump': cutscenes.zepump,
    'story-v1-rivet': cutscenes.golden,
};
