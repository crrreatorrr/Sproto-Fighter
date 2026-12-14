/** Resolve public art under the build's HTML base; Node/diagnostic fixtures use root paths. */
const asset=(path:string)=>{
 const base=typeof document==='undefined'?'/':(document.querySelector?.('meta[name="sproto-asset-base"]') as HTMLMetaElement|null)?.content||'/';
 return base+path.replace(/^\/+/, '');
};
/**
 * Move callout only. Story lines are captions in storyDialogue.ts / storyDialogueView.ts.
 * Do not route quest dialogue through this clip.
 */
/** A short local callout triggered once when the move starts, never by rendering. */
let retainVoice: HTMLAudioElement | undefined;
/**
 * The game's audio engine plays the callout on its voice bus (so it follows the volume sliders and ducks
 * the music): main wires `setRetainPlayer(() => audio.playId('vo_retain'))`. The player returns false
 * when it could not play (no unlocked context, clip not decoded), and the plain audio element stands in.
 */
let retainPlayer: (() => boolean) | null = null;
export function setRetainPlayer(player: (() => boolean) | null) { retainPlayer = player; }
export function playRetainCallout() {
 try { if (retainPlayer?.()) return; } catch { /* fall back to the audio element */ }
 retainVoice ??= new Audio(asset('/fighters/voices/retain.wav'));
 retainVoice.volume=.9;retainVoice.currentTime=0;
 void retainVoice.play().catch(()=>{ /* Audio may be disabled by browser preferences. */ });
}
