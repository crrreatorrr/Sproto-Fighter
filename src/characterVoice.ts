/**
 * Resolve public files under the build's HTML base; Node/diagnostic fixtures use root paths.
 * tests/mounted-assets.test.ts audits this helper in every module that names public files. The callout's own file
 * (`fighters/voices/retain.wav`, catalog id `vo_retain`) is resolved the same way by the audio engine.
 */
const asset=(path:string)=>{
 const base=typeof document==='undefined'?'/':(document.querySelector?.('meta[name="sproto-asset-base"]') as HTMLMetaElement|null)?.content||'/';
 return base+path.replace(/^\/+/, '');
};
/** The callout's public file through the mount (for diagnostics; the engine loads it by catalog id). */
export const retainVoiceUrl=()=>asset('/fighters/voices/retain.wav');
/**
 * Move callout only. Story lines are captions in storyDialogue.ts / storyDialogueView.ts.
 * Do not route quest dialogue through this clip.
 *
 * The game's audio engine plays the callout on its voice bus, so it follows the volume sliders and mute, ducks
 * the music, and obeys the voice limits: main wires `setRetainPlayer(() => audio.playId('vo_retain'))`. The engine
 * loads the line on demand when the fighter's scope did not, so there is no second (HTMLAudioElement) path: one
 * would play outside the mixer, ignore mute, and be blocked by the same autoplay policy the engine is.
 */
let retainPlayer: (() => unknown) | null = null;
export function setRetainPlayer(player: (() => unknown) | null) { retainPlayer = player; }
/** A short local callout triggered once when the move starts, never by rendering. Never throws. */
export function playRetainCallout() {
 try { retainPlayer?.(); } catch { /* presentation only */ }
}
