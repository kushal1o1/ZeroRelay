import { CAT_ASSET_ROOT } from "./cat-states";

export type CatSoundName = "meow" | "happy-meow" | "eating" | "sleeping" | "wake-up";

const SOUND_ROOT = `${CAT_ASSET_ROOT}/sounds`;

const SOUND_CONFIG: Record<CatSoundName, { src: string; volume: number }> = {
  meow: { src: `${SOUND_ROOT}/meow.mp3`, volume: 0.5 },
  "happy-meow": { src: `${SOUND_ROOT}/happy-meow.mp3`, volume: 0.45 },
  eating: { src: `${SOUND_ROOT}/eating.mp3`, volume: 0.42 },
  sleeping: { src: `${SOUND_ROOT}/sleeping.mp3`, volume: 0.28 },
  "wake-up": { src: `${SOUND_ROOT}/wake-up.mp3`, volume: 0.45 },
};

const audioByName = new Map<CatSoundName, HTMLAudioElement>();
let activeAudio: HTMLAudioElement | null = null;
let soundMuted = false;

function getAudio(name: CatSoundName): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  const existing = audioByName.get(name);
  if (existing) return existing;

  const config = SOUND_CONFIG[name];
  const audio = new Audio(config.src);
  audio.preload = "auto";
  audio.loop = false;
  audio.volume = config.volume;
  audioByName.set(name, audio);
  return audio;
}

/**
 * Play one of the cat's supplied clips through a single shared channel so two
 * sounds never overlap. Safe to call outside a user gesture: browsers that
 * reject playback (autoplay policy) simply skip the clip.
 */
export function playCatSound(name: CatSoundName): void {
  if (soundMuted) return;
  const audio = getAudio(name);
  if (!audio) return;

  for (const [otherName, other] of audioByName) {
    if (otherName === name) continue;
    other.pause();
    try {
      other.currentTime = 0;
    } catch {
      // Ignore unloaded media.
    }
  }
  if (activeAudio && activeAudio !== audio) activeAudio.pause();
  activeAudio = audio;

  audio.loop = false;
  audio.pause();
  try {
    audio.currentTime = 0;
  } catch {
    // currentTime can throw before metadata is loaded; play() starts at 0 anyway.
  }

  try {
    const playback = audio.play();
    if (playback) {
      void playback.catch(() => {
        // Autoplay blocked or interrupted by a newer clip: nothing to recover.
      });
    }
  } catch {
    // Very old browsers can throw synchronously instead of rejecting.
  }
}

/** Stop whichever sound is currently playing without discarding the audio pool. */
export function stopCatSound(): void {
  for (const audio of audioByName.values()) {
    audio.pause();
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore unloaded media.
    }
  }
  activeAudio = null;
}

/** Global mute switch: silences every cat clip without touching the state machine. */
export function setCatSoundMuted(muted: boolean): void {
  soundMuted = muted;
  if (muted) stopCatSound();
}

export function isCatSoundMuted(): boolean {
  return soundMuted;
}

/** Stop playback and release every audio element owned by the cat. */
export function disposeCatSound(): void {
  stopCatSound();
  audioByName.clear();
}
