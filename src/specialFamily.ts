// Fighter → special and projectile sound family (WP0 stub; WP3 implements it from docs/audio/special_families.json).
import type { ProjectileFamily, SoundId, SpecialFamily } from './audioTypes';

export function specialFamily(_fighterId: string): SpecialFamily | null { return 'martial'; }
export function projectileFamily(_fighterId: string): ProjectileFamily { return 'energy'; }
export function fighterSoundIds(_fighterId: string): SoundId[] { return []; }
