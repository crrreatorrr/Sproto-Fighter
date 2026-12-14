/**
 * Fighter → Team Special sound family and projectile sound family (§4.2 of docs/audio/SOUND_ARCHITECTURE.md).
 * The classification is done once in docs/audio/special_families.json (rules in its `rule` field) and
 * copied here as compact tables by scripts/build-special-families.mjs; tests/special-family.test.ts keeps
 * them in sync. Pure data: no DOM, no simulation reads, safe for node tests and the engine.
 *
 * The 27 fighters in FIGHTER_SPECIAL_FILES keep their recorded whole-special clip (`special_*` ids), so
 * `specialFamily` is null for them; `fallbackSpecialFamily` still names a family.
 */
import { isSoundId, type ProjectileFamily, type SoundId, type SpecialFamily } from './audioTypes';
import { FIGHTER_SPECIAL_FILES } from './combatSfx';

// BEGIN GENERATED (scripts/build-special-families.mjs)
// 255 fighters. Bespoke fighters are listed under their fallback family.
const SPECIAL_TABLE: Record<SpecialFamily, string> = {
    fire: 'zephyr guest09 captain sproto943 sproto2381 sproto2616 xalt willuminati emix solanadelray frej usedtowels glow durlan',
    electric: 'highsproto cyberviber theo clobrwn hermionemichelleamyrose ciphersproto sprotocius chrisfowler seph0x twinnyneutron micsash jayquant lilgoldied indiapolice agentsproto tingsmol loqi feistyboi lowernipple bigal np slabcorn lestrange laserbach freedfrida mildtacos d86 autistophrenicsprotagonist bobdobbs zakarum',
    water: 'sproto3152 zepump rainman mrhorsemeat vicoo kern cryptoboy sweatpantstrust zudi teahupoo',
    ice: 'sproto2322 azkarah samixsproto hdizzy felixsprotoarc',
    wind: 'guest07 duo leviosa blorfo sproto834 sproto1011 sproto1093 sproto1335 sproto1345 sproto1815 sproto2010 sproto2569 sproto2789 sproto3235 loadthebags sisma nosmileclown olnoname peterpan rmacpdx spruto rektina davidcd janitor otorps',
    shadow: 'rune guest11 vamp sproto313 sproto865 captainhowdy aaron pirate xav moonshiller buddhashadow ghostsprotocol sprotomidnightfx',
    holy: 'vela bimba gpm thxobama freshprince mlk sproto704 sproto1187 sproto1668 sproto2075 sproto2177 sproto2344 sproto3215 uncmasterflex gryph godmod3d reverend maxbiggums anni mrgoldrobe sproteth thesprotowholivedeth pongohpos10i stoto aktree melo bs9090eth pr0lificeth sprotomichaelsaylor pilgrim berserk mikemike godsson homosproto pars cryptobartender contresens sprotosurvivor sprotolg sidelinereferee bgbadger',
    cash: 'guest10 guest12 alpha777 erik rlarsson michael sproto831 sproto1601 sproto2101 sproto3106 vitaliketh urmometh jasper satoshi potocaicai benjamin fiatfudder godether sirbitcoin julian ceo bitcoind1rk stonkyleg69 veryseriousinvestor marfrog tradertimmy dollarbitcoin cryptomonger accidentallyrich razz kerrieanne slakesly 86gwei zebracorn',
    toxic: 'crapto sproto215 sproto651 sproto837 sproto2531 sproto3181 brainsprot sprotopotamus pinewaffle crippledlover cam gluttony stonedalabamahuman',
    cosmic: 'mox guest08 guest13 guest14 mandela lifeisameme sproto832 sproto999 sproto1414 sproto1477 sproto1870 sprog greatcharly prim wifebeater aleksander realityarchitect danocrypto nomis saburdo fplgremlin tdeth giavannykitchens renzo wireitwell bidnehhh infinitysplitter cryptoviking420 zippy onememeaday drzmoody croy johnson isaac obamasega420 cryptorizzler sprotopia yusuf jameskaminski corn',
    mech: 'sproto1499 sproto2884 vaudream sprotosales herbpowell sirdidit wyrmblvnt chonky degenpress osho spunow forchaneth familywagon crumpleii cantankerous',
    martial: 'rivet bront dumpstar bigswole nate nick sproto102 sproto282 sproto763 sproto818 sproto1625 sproto2210 sproto3224 chaton sober',
};
const PROJECTILE_TABLE: Record<ProjectileFamily, string> = {
    energy: 'guest11 vamp sproto2616 sisma satoshi zepump sprotopotamus prim benjamin emix peterpan rainman wifebeater godether aleksander mrgoldrobe solanadelray sproteth danocrypto buddhashadow nomis saburdo stoto ciphersproto fplgremlin tdeth giavannykitchens melo renzo wireitwell bidnehhh cryptoviking420 zippy onememeaday frej pilgrim drzmoody croy janitor veryseriousinvestor glow johnson marfrog otorps crumpleii isaac godsson tradertimmy dollarbitcoin obamasega420 cryptorizzler homosproto accidentallyrich slabcorn sprotopia laserbach sprotomidnightfx cantankerous yusuf jameskaminski corn',
    spark: 'mox captain reverend xav pinewaffle moonshiller realityarchitect theo clobrwn hermionemichelleamyrose sirdidit sprotocius wyrmblvnt chrisfowler chonky seph0x micsash osho jayquant spunow lilgoldied forchaneth crippledlover cam indiapolice tingsmol familywagon feistyboi durlan lowernipple bigal teahupoo np lestrange freedfrida mildtacos d86 autistophrenicsprotagonist bobdobbs 86gwei zakarum',
    shard: 'thxobama xalt willuminati maxbiggums anni fiatfudder cyberviber thesprotowholivedeth pongohpos10i ceo rmacpdx azkarah aktree spruto ghostsprotocol degenpress rektina twinnyneutron bs9090eth davidcd samixsproto pr0lificeth infinitysplitter hdizzy sprotomichaelsaylor bitcoind1rk felixsprotoarc usedtowels stonkyleg69 agentsproto loqi berserk mikemike cryptomonger pars cryptobartender contresens sprotosurvivor sprotolg gluttony sidelinereferee bgbadger',
    coin: 'guest10 guest12 dumpstar alpha777 mandela michael sproto1601 sproto3106 vitaliketh potocaicai sirbitcoin julian razz kerrieanne slakesly zebracorn',
    splat: 'vela guest07 guest13 crapto sproto651 sproto3152 herbpowell mrhorsemeat vicoo kern cryptoboy sweatpantstrust zudi',
    thrown: 'rivet bront zephyr rune guest08 guest09 guest14 bigswole nate duo nick highsproto erik bimba gpm leviosa lifeisameme rlarsson blorfo freshprince mlk sproto102 sproto215 sproto282 sproto313 sproto704 sproto763 sproto818 sproto831 sproto832 sproto834 sproto837 sproto865 sproto943 sproto999 sproto1011 sproto1093 sproto1187 sproto1335 sproto1345 sproto1414 sproto1477 sproto1499 sproto1625 sproto1668 sproto1815 sproto1870 sproto2010 sproto2075 sproto2101 sproto2177 sproto2210 sproto2322 sproto2344 sproto2381 sproto2531 sproto2569 sproto2789 sproto2884 sproto3181 sproto3215 sproto3224 sproto3235 vaudream uncmasterflex gryph urmometh chaton loadthebags captainhowdy sprotosales sprog jasper aaron brainsprot godmod3d sober nosmileclown olnoname greatcharly pirate stonedalabamahuman',
};
// END GENERATED

const invert = <F extends string>(table: Record<F, string>): Map<string, F> => {
    const out = new Map<string, F>();
    for (const family of Object.keys(table) as F[]) for (const id of table[family].split(' ')) if (id) out.set(id, family);
    return out;
};
const SPECIAL_BY_FIGHTER = invert(SPECIAL_TABLE);
const PROJECTILE_BY_FIGHTER = invert(PROJECTILE_TABLE);

export const SPECIAL_FAMILIES: readonly SpecialFamily[] = Object.keys(SPECIAL_TABLE) as SpecialFamily[];
export const PROJECTILE_FAMILIES: readonly ProjectileFamily[] = Object.keys(PROJECTILE_TABLE) as ProjectileFamily[];

/** The fighter's recorded Team Special clip id (`special_*`), or null when it uses a family sound. */
export function bespokeSpecialId(fighterId: string): SoundId | null {
    // Own keys only: an id such as 'constructor' must not reach Object.prototype.
    const file = typeof fighterId === 'string' && Object.prototype.hasOwnProperty.call(FIGHTER_SPECIAL_FILES, fighterId) ? FIGHTER_SPECIAL_FILES[fighterId] : undefined;
    if (typeof file !== 'string') return null;
    const id = file.replace(/_\d+\.mp3$/, '');
    return isSoundId(id) ? id : null;
}
/** The family whose sounds a fighter's Team Special uses; null for a fighter with its own recorded clip. */
export function specialFamily(fighterId: string): SpecialFamily | null {
    return bespokeSpecialId(fighterId) ? null : fallbackSpecialFamily(fighterId);
}
/** The family a fighter's special belongs to even when it has its own clip (unknown ids: martial). */
export function fallbackSpecialFamily(fighterId: string): SpecialFamily {
    return SPECIAL_BY_FIGHTER.get(fighterId) ?? 'martial';
}
/** The projectile sound family of a fighter's ranged attack (unknown ids: energy). */
export function projectileFamily(fighterId: string): ProjectileFamily {
    return PROJECTILE_BY_FIGHTER.get(fighterId) ?? 'energy';
}
/** The id played when the fighter's Team Special starts: the recorded clip, else the family activate. */
export function specialActivateId(fighterId: string): SoundId {
    return bespokeSpecialId(fighterId) ?? `sfx_special_${fallbackSpecialFamily(fighterId)}_activate`;
}
/** The id played on each special contact, or null when the recorded clip already contains the contacts. */
export function specialImpactId(fighterId: string): SoundId | null {
    const family = specialFamily(fighterId);
    return family ? `sfx_special_${family}_impact` : null;
}
export const projectileFireId = (fighterId: string): SoundId => `sfx_proj_${projectileFamily(fighterId)}_fire`;
export const projectileImpactId = (fighterId: string): SoundId => `sfx_proj_${projectileFamily(fighterId)}_impact`;
/** Every per-fighter id the engine should load when this fighter is in a fight. */
export function fighterSoundIds(fighterId: string): SoundId[] {
    const special = specialImpactId(fighterId);
    return [specialActivateId(fighterId), ...(special ? [special] : []), projectileFireId(fighterId), projectileImpactId(fighterId)];
}
