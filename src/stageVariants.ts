/** Resolve public art under the build's HTML base; Node/diagnostic fixtures use root paths. */
const asset=(path:string)=>{
 const base=typeof document==='undefined'?'/':(document.querySelector?.('meta[name="sproto-asset-base"]') as HTMLMetaElement|null)?.content||'/';
 return base+path.replace(/^\/+/, '');
};
import type {StageId} from './stage';
/** Same rule as webpCopy in stage.ts (this module stays free of value imports). */
const webpCopy=(path:string)=>path.replace(/\.png(?=$|\?)/i,'.webp');

export interface StoryLocation {id:string;stage:StageId;title:string;image:string;width:number;height:number}
/** Higgsfield still panoramas, including the new Ranch countryside stretch. The original stage assets remain intact. */
export const STORY_LOCATIONS:readonly StoryLocation[]=[
  {
    "id": "00-trenches-drainage-floodgate",
    "stage": "trenches",
    "title": "Drainage floodgate",
    "image": "/stages/variations-v2/trenches/00-trenches-drainage-floodgate.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "01-trenches-sun-baked-scrapworks",
    "stage": "trenches",
    "title": "Sun-baked scrapworks",
    "image": "/stages/variations-v2/trenches/01-trenches-sun-baked-scrapworks.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "02-trenches-canal-underpass",
    "stage": "trenches",
    "title": "Canal underpass",
    "image": "/stages/variations-v2/trenches/02-trenches-canal-underpass.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "03-circuit-checkpoint-lockdown",
    "stage": "circuit",
    "title": "Checkpoint lockdown",
    "image": "/stages/variations-v2/circuit/03-circuit-checkpoint-lockdown.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "04-circuit-daylight-maglev-terminal",
    "stage": "circuit",
    "title": "Daylight maglev terminal",
    "image": "/stages/variations-v2/circuit/04-circuit-daylight-maglev-terminal.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "05-circuit-underground-control-bunker",
    "stage": "circuit",
    "title": "Underground control bunker",
    "image": "/stages/variations-v2/circuit/05-circuit-underground-control-bunker.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "06-midnight-market-alley",
    "stage": "retro",
    "title": "Midnight market alley",
    "image": "/stages/variations-v2/retro/06-midnight-market-alley.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "07-antenna-rooftop-at-dawn",
    "stage": "retro",
    "title": "Antenna rooftop at dawn",
    "image": "/stages/variations-v2/retro/07-antenna-rooftop-at-dawn.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "08-night-transit-tunnel",
    "stage": "retro",
    "title": "Night transit tunnel",
    "image": "/stages/variations-v2/retro/08-night-transit-tunnel.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "09-sunlit-cargo-pier",
    "stage": "yacht",
    "title": "Sunlit cargo pier",
    "image": "/stages/variations-v2/yacht/09-sunlit-cargo-pier.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "10-upper-deck-in-a-storm",
    "stage": "yacht",
    "title": "Upper deck in a storm",
    "image": "/stages/variations-v2/yacht/10-upper-deck-in-a-storm.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "11-grand-salon-after-dark",
    "stage": "yacht",
    "title": "Grand salon after dark",
    "image": "/stages/variations-v2/yacht/11-grand-salon-after-dark.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "12-throne-furnace-relay-vault",
    "stage": "throne",
    "title": "Furnace relay vault",
    "image": "/stages/variations-v2/throne/12-throne-furnace-relay-vault.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "13-throne-power-conduit-gallery",
    "stage": "throne",
    "title": "Power conduit gallery",
    "image": "/stages/variations-v2/throne/13-throne-power-conduit-gallery.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "14-throne-broken-crown-sanctuary",
    "stage": "throne",
    "title": "Broken crown sanctuary",
    "image": "/stages/variations-v2/throne/14-throne-broken-crown-sanctuary.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "15-castle-stained-glass-great-hall",
    "stage": "castle",
    "title": "Stained-glass great hall",
    "image": "/stages/variations-v2/castle/15-castle-stained-glass-great-hall.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "16-castle-smoky-armory-forge",
    "stage": "castle",
    "title": "Smoky armory forge",
    "image": "/stages/variations-v2/castle/16-castle-smoky-armory-forge.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "17-castle-snow-swept-battlements",
    "stage": "castle",
    "title": "Snow-swept battlements",
    "image": "/stages/variations-v2/castle/17-castle-snow-swept-battlements.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "18-verse-red-sun-asteroid-causeway",
    "stage": "verse",
    "title": "Red-sun asteroid causeway",
    "image": "/stages/variations-v2/verse/18-verse-red-sun-asteroid-causeway.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "19-verse-cosmic-crystal-cavern",
    "stage": "verse",
    "title": "Cosmic crystal cavern",
    "image": "/stages/variations-v2/verse/19-verse-cosmic-crystal-cavern.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "20-verse-beyond-the-dimensional-sea",
    "stage": "verse",
    "title": "Beyond the dimensional sea",
    "image": "/stages/variations-v2/verse/20-verse-beyond-the-dimensional-sea.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "21-ranch-lantern-lit-barn",
    "stage": "ranch",
    "title": "Lantern-lit barn",
    "image": "/stages/variations-v2/ranch/21-ranch-lantern-lit-barn.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "22-ranch-green-paddock-at-midday",
    "stage": "ranch",
    "title": "Green paddock at midday",
    "image": "/stages/variations-v2/ranch/22-ranch-green-paddock-at-midday.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "23-ranch-dusty-farmhouse-yard",
    "stage": "ranch",
    "title": "Dusty farmhouse yard",
    "image": "/stages/variations-v2/ranch/23-ranch-dusty-farmhouse-yard.png",
    "width": 2688,
    "height": 1520
  },
  {
    "id": "zone-variety-rainworks",
    "stage": "trenches",
    "title": "Rainworks Spillway",
    "image": "/stages/higgsfield/rainworks.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-scrapyard",
    "stage": "trenches",
    "title": "Copperbone Scrapyard",
    "image": "/stages/higgsfield/scrapyard.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-skyrail",
    "stage": "circuit",
    "title": "Skyrail Junction",
    "image": "/stages/higgsfield/skyrail.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-nightmarket",
    "stage": "circuit",
    "title": "Neon Night Market",
    "image": "/stages/higgsfield/nightmarket.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-sundeck",
    "stage": "yacht",
    "title": "Gilded Sun Deck",
    "image": "/stages/higgsfield/sundeck.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-drydock",
    "stage": "yacht",
    "title": "Moonlit Dry Dock",
    "image": "/stages/higgsfield/drydock.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-glassgarden",
    "stage": "throne",
    "title": "Royal Glass Garden",
    "image": "/stages/higgsfield/glassgarden.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-chainforge",
    "stage": "throne",
    "title": "Crown Chainforge",
    "image": "/stages/higgsfield/chainforge.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-cellar",
    "stage": "bar",
    "title": "Bottle Vault Cellar",
    "image": "/stages/higgsfield/cellar.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-rooftop",
    "stage": "bar",
    "title": "Oakshade Patio",
    "image": "/stages/higgsfield/rooftop.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-starbridge",
    "stage": "verse",
    "title": "Prismatic Starbridge",
    "image": "/stages/higgsfield/starbridge.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-observatory",
    "stage": "verse",
    "title": "Event Horizon Observatory",
    "image": "/stages/higgsfield/observatory.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-sporegrove",
    "stage": "hatchery",
    "title": "Bioluminescent Spore Grove",
    "image": "/stages/higgsfield/sporegrove.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-ambernursery",
    "stage": "hatchery",
    "title": "Amber Egg Cathedral",
    "image": "/stages/higgsfield/ambernursery.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-rustcanal",
    "stage": "trenches",
    "title": "Rustwater Canal",
    "image": "/stages/higgsfield/rustcanal.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-ashstation",
    "stage": "trenches",
    "title": "Ashfall Pump Station",
    "image": "/stages/higgsfield/ashstation.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-culvertgarden",
    "stage": "trenches",
    "title": "Culvert Wildgarden",
    "image": "/stages/higgsfield/culvertgarden.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-datavault",
    "stage": "circuit",
    "title": "Municipal Data Vault",
    "image": "/stages/higgsfield/datavault.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-ionplaza",
    "stage": "circuit",
    "title": "Ion Fountain Plaza",
    "image": "/stages/higgsfield/ionplaza.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-stormarcade",
    "stage": "circuit",
    "title": "Stormlit Arcade",
    "image": "/stages/higgsfield/stormarcade.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-coralsalon",
    "stage": "yacht",
    "title": "Coral Glass Salon",
    "image": "/stages/higgsfield/coralsalon.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-helipad",
    "stage": "yacht",
    "title": "Oceanwind Helipad",
    "image": "/stages/higgsfield/helipad.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-regatta",
    "stage": "yacht",
    "title": "Regatta Anchorage",
    "image": "/stages/higgsfield/regatta.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-lunarchapel",
    "stage": "throne",
    "title": "Lunar Relay Chapel",
    "image": "/stages/higgsfield/lunarchapel.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-royallibrary",
    "stage": "throne",
    "title": "Clockwork Royal Library",
    "image": "/stages/higgsfield/royallibrary.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-frostbastion",
    "stage": "throne",
    "title": "Frostglass Bastion",
    "image": "/stages/higgsfield/frostbastion.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-backstage",
    "stage": "bar",
    "title": "Mural Games Room",
    "image": "/stages/higgsfield/backstage.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-lanterncourt",
    "stage": "bar",
    "title": "Treehouse Club Exterior",
    "image": "/stages/higgsfield/lanterncourt.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-aquariumbar",
    "stage": "bar",
    "title": "Neon Mural Lounge",
    "image": "/stages/higgsfield/aquariumbar.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-gravityarchive",
    "stage": "verse",
    "title": "Gravity Archive",
    "image": "/stages/higgsfield/gravityarchive.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-auroragate",
    "stage": "verse",
    "title": "Aurora Gate Terrace",
    "image": "/stages/higgsfield/auroragate.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-sundial",
    "stage": "verse",
    "title": "Shattered Sun Dial",
    "image": "/stages/higgsfield/sundial.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-pearlchamber",
    "stage": "hatchery",
    "title": "Pearl Incubation Chamber",
    "image": "/stages/higgsfield/pearlchamber.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-rootreservoir",
    "stage": "hatchery",
    "title": "Root Reservoir",
    "image": "/stages/higgsfield/rootreservoir.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-moltinghall",
    "stage": "hatchery",
    "title": "Molting Hall",
    "image": "/stages/higgsfield/moltinghall.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "reference-main-bar",
    "stage": "bar",
    "title": "HPOS10i Club (Bar)",
    "image": "/stages/higgsfield/bar.png",
    "width": 1280,
    "height": 720
  },
  {
    "id": "zone-variety-bluebar",
    "stage": "bar",
    "title": "Blue Terrace Bar",
    "image": "/stages/higgsfield/bluebar.png",
    "width": 1280,
    "height": 720
  },
  {"id":"ranch-orchard","stage":"ranch","title":"Dawn Orchard","image":"/stages/higgsfield/ranch-orchard.png","width":1280,"height":720},
  {"id":"ranch-windmill","stage":"ranch","title":"Stormwind Mill","image":"/stages/higgsfield/ranch-windmill.png","width":1280,"height":720},
  {"id":"ranch-creek","stage":"ranch","title":"Moonlit Creek Crossing","image":"/stages/higgsfield/ranch-creek.png","width":1280,"height":720},
  // Approved November 4 expansion; runtime dimensions match the arena canvas.
  {"id":"nov04-trenches-1","stage":"trenches","title":"Copper Dawn","image":"/stages/nov04/nov04-trenches-1.png","width":1280,"height":720},
  {"id":"nov04-trenches-2","stage":"trenches","title":"Violet Monsoon","image":"/stages/nov04/nov04-trenches-2.png","width":1280,"height":720},
  {"id":"nov04-trenches-3","stage":"trenches","title":"Verdant Reclamation","image":"/stages/nov04/nov04-trenches-3.png","width":1280,"height":720},
  {"id":"nov04-trenches-4","stage":"trenches","title":"Ember Shift","image":"/stages/nov04/nov04-trenches-4.png","width":1280,"height":720},
  {"id":"nov04-trenches-5","stage":"trenches","title":"Winter Floodwall","image":"/stages/nov04/nov04-trenches-5.png","width":1280,"height":720},
  {"id":"nov04-trenches-6","stage":"trenches","title":"Cobalt Blackout","image":"/stages/nov04/nov04-trenches-6.png","width":1280,"height":720},
  {"id":"nov04-circuit-1","stage":"circuit","title":"Roseglass Commute","image":"/stages/nov04/nov04-circuit-1.png","width":1280,"height":720},
  {"id":"nov04-circuit-2","stage":"circuit","title":"Jade Rain District","image":"/stages/nov04/nov04-circuit-2.png","width":1280,"height":720},
  {"id":"nov04-circuit-3","stage":"circuit","title":"Amber Data Exchange","image":"/stages/nov04/nov04-circuit-3.png","width":1280,"height":720},
  {"id":"nov04-circuit-4","stage":"circuit","title":"Ultraviolet Overpass","image":"/stages/nov04/nov04-circuit-4.png","width":1280,"height":720},
  {"id":"nov04-circuit-5","stage":"circuit","title":"Pearl Cloud Terminal","image":"/stages/nov04/nov04-circuit-5.png","width":1280,"height":720},
  {"id":"nov04-circuit-6","stage":"circuit","title":"Crimson Power Grid","image":"/stages/nov04/nov04-circuit-6.png","width":1280,"height":720},
  {"id":"nov04-yacht-1","stage":"yacht","title":"Apricot Departure","image":"/stages/nov04/nov04-yacht-1.png","width":1280,"height":720},
  {"id":"nov04-yacht-2","stage":"yacht","title":"Sapphire Squall","image":"/stages/nov04/nov04-yacht-2.png","width":1280,"height":720},
  {"id":"nov04-yacht-3","stage":"yacht","title":"Coral Horizon","image":"/stages/nov04/nov04-yacht-3.png","width":1280,"height":720},
  {"id":"nov04-yacht-4","stage":"yacht","title":"Seafoam Lagoon","image":"/stages/nov04/nov04-yacht-4.png","width":1280,"height":720},
  {"id":"nov04-yacht-5","stage":"yacht","title":"Silver Moon Berth","image":"/stages/nov04/nov04-yacht-5.png","width":1280,"height":720},
  {"id":"nov04-yacht-6","stage":"yacht","title":"Golden Regatta Club","image":"/stages/nov04/nov04-yacht-6.png","width":1280,"height":720},
  {"id":"nov04-ranch-1","stage":"ranch","title":"Lavender Hayfields","image":"/stages/nov04/nov04-ranch-1.png","width":1280,"height":720},
  {"id":"nov04-ranch-2","stage":"ranch","title":"Emerald Rain Paddock","image":"/stages/nov04/nov04-ranch-2.png","width":1280,"height":720},
  {"id":"nov04-ranch-3","stage":"ranch","title":"Russet Harvest Yard","image":"/stages/nov04/nov04-ranch-3.png","width":1280,"height":720},
  {"id":"nov04-ranch-4","stage":"ranch","title":"Frostblue Homestead","image":"/stages/nov04/nov04-ranch-4.png","width":1280,"height":720},
  {"id":"nov04-ranch-5","stage":"ranch","title":"Honeywind Pasture","image":"/stages/nov04/nov04-ranch-5.png","width":1280,"height":720},
  {"id":"nov04-ranch-6","stage":"ranch","title":"Moonflower Stable","image":"/stages/nov04/nov04-ranch-6.png","width":1280,"height":720},
  {"id":"nov04-throne-1","stage":"throne","title":"Ruby Coronation Hall","image":"/stages/nov04/nov04-throne-1.png","width":1280,"height":720},
  {"id":"nov04-throne-2","stage":"throne","title":"Azure Snow Court","image":"/stages/nov04/nov04-throne-2.png","width":1280,"height":720},
  {"id":"nov04-throne-3","stage":"throne","title":"Jade Relay Sanctum","image":"/stages/nov04/nov04-throne-3.png","width":1280,"height":720},
  {"id":"nov04-throne-4","stage":"throne","title":"Rose Quartz Battlement","image":"/stages/nov04/nov04-throne-4.png","width":1280,"height":720},
  {"id":"nov04-throne-5","stage":"throne","title":"Amber Armory Vault","image":"/stages/nov04/nov04-throne-5.png","width":1280,"height":720},
  {"id":"nov04-throne-6","stage":"throne","title":"Amethyst Eclipse Terrace","image":"/stages/nov04/nov04-throne-6.png","width":1280,"height":720},
  {"id":"nov04-bar-1","stage":"bar","title":"Turquoise Afterhours","image":"/stages/nov04/nov04-bar-1.png","width":1280,"height":720},
  {"id":"nov04-bar-2","stage":"bar","title":"Papaya Sunset Patio","image":"/stages/nov04/nov04-bar-2.png","width":1280,"height":720},
  {"id":"nov04-bar-3","stage":"bar","title":"Magenta Vinyl Room","image":"/stages/nov04/nov04-bar-3.png","width":1280,"height":720},
  {"id":"nov04-bar-4","stage":"bar","title":"Sage Morning Courtyard","image":"/stages/nov04/nov04-bar-4.png","width":1280,"height":720},
  {"id":"nov04-bar-5","stage":"bar","title":"Indigo Lantern Balcony","image":"/stages/nov04/nov04-bar-5.png","width":1280,"height":720},
  {"id":"nov04-bar-6","stage":"bar","title":"Copper Last Call","image":"/stages/nov04/nov04-bar-6.png","width":1280,"height":720},
  {"id":"nov04-hatchery-1","stage":"hatchery","title":"Aquamarine Broodpool","image":"/stages/nov04/nov04-hatchery-1.png","width":1280,"height":720},
  {"id":"nov04-hatchery-2","stage":"hatchery","title":"Amber Chrysalis Garden","image":"/stages/nov04/nov04-hatchery-2.png","width":1280,"height":720},
  {"id":"nov04-hatchery-3","stage":"hatchery","title":"Violet Spore Cathedral","image":"/stages/nov04/nov04-hatchery-3.png","width":1280,"height":720},
  {"id":"nov04-hatchery-4","stage":"hatchery","title":"Pearl Molting Grotto","image":"/stages/nov04/nov04-hatchery-4.png","width":1280,"height":720},
  {"id":"nov04-hatchery-5","stage":"hatchery","title":"Crimson Root Chamber","image":"/stages/nov04/nov04-hatchery-5.png","width":1280,"height":720},
  {"id":"nov04-hatchery-6","stage":"hatchery","title":"Mint Starlit Nursery","image":"/stages/nov04/nov04-hatchery-6.png","width":1280,"height":720},
  {"id":"nov04-verse-1","stage":"verse","title":"Golden Nebula Causeway","image":"/stages/nov04/nov04-verse-1.png","width":1280,"height":720},
  {"id":"nov04-verse-2","stage":"verse","title":"Iceblue Event Horizon","image":"/stages/nov04/nov04-verse-2.png","width":1280,"height":720},
  {"id":"nov04-verse-3","stage":"verse","title":"Scarlet Comet Observatory","image":"/stages/nov04/nov04-verse-3.png","width":1280,"height":720},
  {"id":"nov04-verse-4","stage":"verse","title":"Opal Aurora Bridge","image":"/stages/nov04/nov04-verse-4.png","width":1280,"height":720},
  {"id":"nov04-verse-5","stage":"verse","title":"Emerald Dimensional Ruins","image":"/stages/nov04/nov04-verse-5.png","width":1280,"height":720},
  {"id":"nov04-verse-6","stage":"verse","title":"Violet Final Threshold","image":"/stages/nov04/nov04-verse-6.png","width":1280,"height":720},
];

const regionOrder:Partial<Record<StageId,readonly number[]>>={
 trenches:[0,1,2,24,25,38,39,40,64,65,66,67,68,69],
 ranch:[21,22,23,61,62,63,82,83,84,85,86,87],
 circuit:[3,5,4,8,6,7,26,27,41,42,43,70,71,72,73,74,75],
 yacht:[9,10,11,28,29,44,45,46,76,77,78,79,80,81],
 throne:[15,16,17,12,13,14,30,31,47,48,49,88,89,90,91,92,93],
 verse:[18,19,20,34,35,53,54,55,106,107,108,109,110,111],
 bar:[59,32,33,50,51,52,60,94,95,96,97,98,99],
 hatchery:[36,37,56,57,58,100,101,102,103,104,105],
};
/** Session-only scenery choice never changes the encounter, combat stage or save. */
const sceneryChoices=new Map<StageId,string>();
/** Neon Tomorrow and Moonkeep Castle pictures belong to the City and Castle zones, as in stageZone (stageGroups.ts). */
const sceneryZone=(stage:StageId):StageId=>stage==='retro'?'circuit':stage==='castle'?'throne':stage;
export const storySceneryChoices=(stage:StageId)=>STORY_LOCATIONS.filter(location=>sceneryZone(location.stage)===stage);
export function setStorySceneryChoice(stage:StageId,id:string){
 if(!id){sceneryChoices.delete(stage);return;}
 if(!storySceneryChoices(stage).some(location=>location.id===id))throw new Error('Scenery does not belong to this story zone');
 sceneryChoices.set(stage,id);
}
export const getStorySceneryChoice=(stage:StageId)=>sceneryChoices.get(stage)??'';

/** Scenery selection never reorders opponents or changes a saved encounter ID.
 * Contiguous location blocks make travel legible instead of randomizing backdrops.
 * Every story zone has themed locations, including Bar and Hatchery. */
export function storyLocationForEncounter(
 encounter:{stage:StageId;index:number;opponents?:readonly string[]},
 route:readonly {stage:StageId;index:number;opponents?:readonly string[]}[],
 bout=0,
):StoryLocation|null {
 const pool=regionOrder[encounter.stage];if(!pool?.length)return null;
 const local=route.filter(e=>e.stage===encounter.stage),position=local.findIndex(e=>e.index===encounter.index);
 if(position<0||!Number.isInteger(bout)||bout<0||bout>=(local[position].opponents?.length??1))return null;
 // Each sequential boss bout advances through the same region. This changes
 // scenery only: encounter IDs, boss order and saved progression are untouched.
 const count=(e:typeof local[number])=>e.opponents?.length??1;
 const total=local.reduce((sum,e)=>sum+count(e),0);
 const offset=local.slice(0,position).reduce((sum,e)=>sum+count(e),0)+bout;
 const chosen=sceneryChoices.get(encounter.stage);
 if(chosen)return STORY_LOCATIONS.find(location=>location.id===chosen)??null;
 const slot=total>=pool.length?Math.floor(offset*pool.length/total):
     total===1?0:Math.round(offset*(pool.length-1)/(total-1));
 return STORY_LOCATIONS[pool[Math.min(pool.length-1,slot)]];
}

const images=new Map<string,HTMLImageElement|HTMLCanvasElement>();
/** Decoded sceneries kept at once, like STAGE_IMAGE_CACHE in stage.ts. The active one is never released. */
export const STORY_IMAGE_CACHE=6;
/** For a device short of memory: the scenery being fought in and the one before it, each kept at the size it is drawn at. */
export const STORY_IMAGE_CACHE_SMALL=2;
let storyImageCache=STORY_IMAGE_CACHE,keepDrawnSize=false;
export function setStoryImageCache(count:number,drawnSize=false):void{storyImageCache=count;keepDrawnSize=drawnSize;trimStoryImages();}
function rememberStoryImage(id:string,image:HTMLImageElement|HTMLCanvasElement){
 images.delete(id);images.set(id,image);trimStoryImages(id);
}
function trimStoryImages(keep?:string){
 // Map order is least recently loaded first.
 for(const key of images.keys()){
  if(images.size<=storyImageCache)break;
  if(key!==activeStoryLocation?.id&&key!==keep)images.delete(key);
 }
}
/** Most sceneries are 2688x1520 and decode to 16 MB, but the arena draws them at 1280x720. The same draw done once keeps that picture in 4 MB. */
function atDrawnSize(image:HTMLImageElement):HTMLImageElement|HTMLCanvasElement{
 if(!keepDrawnSize||image.naturalWidth<=1280)return image;
 const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
 const ctx=canvas.getContext('2d');if(!ctx)return image;
 ctx.imageSmoothingEnabled=false;ctx.drawImage(image,0,0,1280,720);return canvas;
}
const pending=new Map<string,Promise<void>>();
export function loadStoryLocation(location:StoryLocation):Promise<void>{
 const ready=images.get(location.id);if(ready){rememberStoryImage(location.id,ready);return Promise.resolve();}
 let load=pending.get(location.id);if(load)return load;
 load=new Promise<void>((resolve,reject)=>{const image=new Image();image.onload=()=>{rememberStoryImage(location.id,atDrawnSize(image));resolve();};image.onerror=()=>reject(new Error(`Could not load story scenery: ${location.title}`));image.src=asset(webpCopy(location.image));}).finally(()=>pending.delete(location.id));
 pending.set(location.id,load);return load;
}
/** All variants have a full-width floor around y=578. Reviewed in the lane lab.
 * Return false while unavailable so callers can keep the original stage visible. */
export function drawStoryLocation(ctx:CanvasRenderingContext2D,location:StoryLocation):boolean{
 const image=images.get(location.id);if(!image)return false;
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(image,0,0,1280,720);ctx.restore();return true;
}

let activeStoryLocation:StoryLocation|null=null;
export function setActiveStoryLocation(location:StoryLocation|null){activeStoryLocation=location;}
export function drawActiveStoryLocation(ctx:CanvasRenderingContext2D){return activeStoryLocation?drawStoryLocation(ctx,activeStoryLocation):false;}
