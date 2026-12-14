// Shared audio types (WP0 of docs/audio/SOUND_ARCHITECTURE.md). Types and the id list only, no behaviour.
// docs/audio/sound_manifest.json is the canonical record: SOUND_IDS is every manifest id except the
// synth_* placeholders, and tests/sound-catalog.test.ts keeps the two equal.
import type { SoundName } from './audioEvents';
import type { FightBed, MusicCueInput, MusicTrack, RecordedBed } from './audio';
import type { BossForm } from './storyBoss';

export const SOUND_IDS = [
    'atk_light', 'atk_medium', 'atk_heavy', 'atk_grab', 'atk_ranged', 'atk_block',
    'atk_justdefend', 'atk_tech', 'atk_dash', 'atk_charge', 'atk_special', 'ko',
    'ko_alt', 'special_golden_sproto_crosscurrent', 'special_morelight_prism_break', 'special_fat_head_dave_fault_line', 'special_halloween_2008_harvest_moon', 'special_yannix_echo_drive',
    'special_bongraker_night_burst', 'special_juicy_citrus_rush', 'special_yoyo_round_trip', 'special_red_kev_redline', 'special_sprotel_bitcoin_gift_storm', 'special_chode_adoration_heartbreak',
    'special_bitcoin_obama_coin_address', 'special_jahon_serpent_coil', 'special_virtuagram_phase_shift', 'special_dumpstar_cleanup_crew', 'special_crapto_acid_test', 'special_vamp_black_parade',
    'special_alpha_777_lucky_sevens', 'special_bitcoin_mandela_freedom_chain', 'special_big_swole_atlas_crash', 'special_little_foot_nate_small_steps', 'special_candles_double_take', 'special_nick_bare_knuckle_rush',
    'special_high_sproto_smoke_signal', 'special_yelnacio_globulous_solar_salvo', 'special_theo_twin_flash', 'special_bitcoinium_leviosa_leviosa_lift', 'ui_select', 'vo_retain',
    'mus_menu', 'mus_zone_trenches', 'mus_zone_city', 'mus_zone_yacht', 'mus_zone_castle', 'mus_zone_bar',
    'mus_zone_verse', 'mus_zone_hatchery', 'mus_zone_ranch', 'amb_trenches', 'mus_layer_trenches', 'amb_city',
    'mus_layer_city', 'amb_yacht', 'mus_layer_yacht', 'amb_castle', 'mus_layer_castle', 'amb_bar',
    'mus_layer_bar', 'amb_verse', 'mus_layer_verse', 'amb_hatchery', 'mus_layer_hatchery', 'amb_ranch',
    'mus_layer_ranch', 'mus_stinger_victory', 'mus_stinger_defeat', 'mus_stinger_round_win', 'mus_stinger_versus', 'mus_stinger_chapter_clear',
    'ui_confirm', 'ui_back', 'ui_cursor', 'ui_lock_in', 'ui_random_roll', 'ui_pause_open',
    'ui_pause_close', 'ui_match_found', 'ui_connection_lost', 'ui_result_tally', 'ui_map_node_select', 'ui_chapter_unlock',
    'ui_cutscene_swoosh', 'ui_dialog_blip', 'ui_versus_slam', 'ui_countdown_tick', 'ui_reward_chime', 'sfx_footstep',
    'sfx_jump', 'sfx_land', 'sfx_bodyfall', 'sfx_quick_rise', 'sfx_wakeup', 'sfx_whoosh_light',
    'sfx_whoosh_medium', 'sfx_whoosh_heavy', 'sfx_throw_catch', 'sfx_throw_slam', 'sfx_launch_whoosh', 'sfx_wall_thud',
    'sfx_impact_light', 'sfx_impact_medium', 'sfx_impact_heavy', 'sfx_counter_hit', 'sfx_chip', 'sfx_combo_tick',
    'sfx_ko_slowmo_boom', 'sfx_ko_impact', 'sfx_meter_pip', 'sfx_meter_full', 'sfx_relay_ready', 'sfx_assist_enter',
    'sfx_assist_exit', 'sfx_proj_energy_fire', 'sfx_proj_energy_impact', 'sfx_proj_spark_fire', 'sfx_proj_spark_impact', 'sfx_proj_shard_fire',
    'sfx_proj_shard_impact', 'sfx_proj_coin_fire', 'sfx_proj_coin_impact', 'sfx_proj_splat_fire', 'sfx_proj_splat_impact', 'sfx_proj_thrown_fire',
    'sfx_proj_thrown_impact', 'sfx_projectile_clash', 'sfx_projectile_reflect', 'sfx_special_fire_activate', 'sfx_special_fire_impact', 'sfx_special_electric_activate',
    'sfx_special_electric_impact', 'sfx_special_water_activate', 'sfx_special_water_impact', 'sfx_special_ice_activate', 'sfx_special_ice_impact', 'sfx_special_wind_activate',
    'sfx_special_wind_impact', 'sfx_special_shadow_activate', 'sfx_special_shadow_impact', 'sfx_special_holy_activate', 'sfx_special_holy_impact', 'sfx_special_cash_activate',
    'sfx_special_cash_impact', 'sfx_special_toxic_activate', 'sfx_special_toxic_impact', 'sfx_special_cosmic_activate', 'sfx_special_cosmic_impact', 'sfx_special_mech_activate',
    'sfx_special_mech_impact', 'sfx_special_martial_activate', 'sfx_special_martial_impact', 'sfx_boss_intro_roar', 'sfx_boss_telegraph', 'sfx_boss_volley_missile',
    'sfx_boss_volley_energy', 'sfx_boss_volley_roller', 'sfx_boss_explosion_small', 'sfx_boss_phase_riser', 'sfx_boss_transform_hit', 'sfx_boss_defeat_explosion',
    'sfx_boss_mecha_stomp', 'sfx_boss_mecha_servo', 'sfx_boss_dragon_roar', 'sfx_boss_giant_step', 'sfx_boss_hit', 'sfx_boss_player_shot',
    'sfx_boss_player_beam', 'sfx_boss_player_ball', 'sfx_boss_shield', 'sfx_boss_blackout', 'sfx_crowd_cheer', 'sfx_crowd_gasp',
    'sfx_crowd_roar_ko', 'sfx_low_timer_tick', 'sfx_heartbeat_loop', 'sfx_time_buzzer', 'amb_weather_rain', 'amb_weather_storm',
    'amb_weather_snow_wind', 'amb_weather_night_insects', 'mus_story_map', 'mus_layer_boss', 'mus_stinger_boss_intro', 'mus_stinger_boss_defeated',
    'vo_round_1', 'vo_round_2', 'vo_final_round', 'vo_fight', 'vo_ko', 'vo_double_ko',
    'vo_perfect', 'vo_time', 'vo_draw', 'vo_you_win', 'vo_you_lose', 'vo_player_1_wins',
    'vo_player_2_wins', 'vo_boss_warning', 'vo_count_3', 'vo_count_2', 'vo_count_1', 'amb_crowd_trenches',
    'amb_crowd_city', 'amb_crowd_yacht', 'amb_crowd_castle', 'amb_crowd_bar', 'amb_crowd_verse', 'amb_crowd_hatchery',
    'amb_crowd_ranch', 'mus_stinger_victory_trenches', 'mus_stinger_victory_city', 'mus_stinger_victory_yacht', 'mus_stinger_victory_castle', 'mus_stinger_victory_bar',
    'mus_stinger_victory_verse', 'mus_stinger_victory_hatchery', 'mus_stinger_victory_ranch', 'mus_stinger_perfect', 'mus_stinger_time_up', 'mus_stinger_final_round',
    'mus_stinger_story_encounter',
] as const;
export type SoundId = typeof SOUND_IDS[number];
export const isSoundId = (value: string): value is SoundId => (SOUND_IDS as readonly string[]).includes(value);

export type Bus = 'music' | 'ambience' | 'sfx' | 'ui' | 'voice';
export type Weather = 'rain' | 'storm' | 'snow_wind' | 'night_insects';
/** Stage zone ids as `stageZone()` returns them (city is `circuit`, castle is `throne`). */
export type ZoneId = 'trenches' | 'circuit' | 'yacht' | 'throne' | 'bar' | 'verse' | 'hatchery' | 'ranch';
export type SpecialFamily = 'fire' | 'electric' | 'water' | 'ice' | 'wind' | 'shadow' | 'holy' | 'cash' | 'toxic' | 'cosmic' | 'mech' | 'martial';
export type ProjectileFamily = 'energy' | 'spark' | 'shard' | 'coin' | 'splat' | 'thrown';
/** When a clip is fetched and decoded. Scopes not required by the current screen may be evicted. */
export type Scope = 'boot' | 'story' | 'boss' | 'weather' | `zone:${ZoneId}` | `special:${SpecialFamily}`
    | `projectile:${ProjectileFamily}` | `boss:${BossForm}` | `fighter:${string}`;
export type LayerId = Extract<SoundId, `mus_layer_${string}`>;
export type AmbienceId = Extract<SoundId, `amb_${string}`>;

export interface CatalogEntry {
    /** Public-relative paths; variants = files.length. */
    files: readonly string[];
    bus: Bus;
    priority: number;                    // 0–100
    maxInstances: number;
    gainDb: number;
    pitchJitter: number;                 // 0 | .03 | .06
    gainJitterDb?: number;               // default 1.5 on sfx; 0 for music/voice/ui
    scope: Scope;
    /** Start offset in seconds. */
    offset?: number;
    loop?: { seconds: number; encoderDelaySamples: number; bpm?: number; bars?: number };
    /** Legacy SoundName played through the old path when no clip of this id can play. */
    legacy?: SoundName;
    /** Another catalog id to play when this one's file is missing or failed. */
    fallback?: SoundId;
    duck?: 'impact' | { bedDb: number };
    /** File not delivered yet: always falls back. */
    planned?: boolean;
}

export interface SoundEvent {
    id: SoundId;
    pan?: number;                        // −1..1, scaled by the engine
    volume?: number;                     // linear, ≤ 1.5
    delay?: number;                      // seconds
    rate?: number;                       // multiplies the jittered rate
    fighterId?: string;
    legacy?: SoundName;                  // overrides entry.legacy
}

export interface DuckRequest { node: 'scene' | 'voice' | 'impact' | 'ambience'; db: number; attack: number; hold: number; release: number | 'bar' }
export interface BedClock { startedAt: number; loopStart: number; loopEnd: number; bpm: number; beatsPerBar: 4 }

export interface AudioSnapshot {
    now: number;                                      // seconds; fake in tests
    cue: MusicCueInput;                               // passed to fightMusicCue unchanged
    started: boolean; paused: boolean; versusOpen: boolean;
    countdown: '3' | '2' | '1' | 'FIGHT!' | null;
    phase: 'intro' | 'fight' | 'outro' | 'result' | null;
    mode: 'cpu' | 'versus' | 'dummy' | 'guard' | 'online' | 'story' | 'tutorial';
    listener: 0 | 1 | null;
    zone: RecordedBed | null;
    weather: Weather | null;
    match: { rounds: boolean; round: number; wins: [number, number]; draws: number; complete: boolean; remaining: number | null } | null;
    hp: [number, number]; maxHp: [number, number];
    ko: { winner: 0 | 1 | 2; byTime: boolean; confirmed: boolean } | null;
    boss: { id: string; kind: 'guardian' | 'chain'; form: BossForm | null; formStartedAt: number | null; transforming: boolean } | null;
}

export type MusicState = 'silent' | 'menu' | 'story_map' | 'versus' | 'fight' | 'final_round' | 'boss_intro' | 'boss_p1' | 'boss_p2'
    | 'ko' | 'round_end' | 'victory' | 'defeat' | 'draw_end' | 'boss_defeated' | 'carry';

export interface MusicDirective {
    state: MusicState;
    track: MusicTrack | null;            // === fightMusicCue(s.cue).track
    bed: FightBed;                       // === fightMusicCue(s.cue).bed
    layer: LayerId | null;
    /** Zone bed, the zone's crowd loop during fights, and an optional weather overlay. */
    ambience: { bed: AmbienceId; crowd: AmbienceId | null; weather: Weather | null } | null;
    lowpassHz: number | null;
    heartbeat: number;                   // 0 = off, else playbackRate 1–1.25
    sceneDuckDb: number;                 // sustained bed duck (0, −6, −8, −12, −18)
    /** Sustained ambience/crowd duck in dB (0 normally, −10 while paused). Optional; missing means 0. */
    ambienceDuckDb?: number;
    cues: SoundEvent[];                  // one-shots fired this update (stingers, riser, boom)
    ducks: DuckRequest[];                // one-shot ducks (KO near-silence, …)
    scopes: Scope[];
}

/** Engine surface added by WP1 (createAudio's return value gains these). */
export interface AudioEngineV2 {
    playId(id: SoundId, options?: Omit<SoundEvent, 'id'>): void;
    playEvents(events: readonly SoundEvent[]): void;
    direct(d: MusicDirective): void;
    requireScopes(scopes: readonly Scope[]): void;
    bedClock(): BedClock | null;
    setHidden(hidden: boolean): void;
}
