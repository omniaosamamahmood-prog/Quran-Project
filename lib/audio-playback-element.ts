/** Tiny silent WAV used only to unlock a media element during a user gesture. */
const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

export type PlaybackElementRole = "active" | "standby";

type AudioSessionType =
  | "auto"
  | "playback"
  | "transient"
  | "transient-solo"
  | "ambient"
  | "play-and-record";

type NavigatorWithAudioSession = Navigator & {
  audioSession?: { type: AudioSessionType };
};

export function createPlaybackElement(): HTMLAudioElement {
  const audio = new Audio();
  audio.preload = "auto";
  audio.setAttribute("playsinline", "");
  audio.setAttribute("webkit-playsinline", "");
  audio.setAttribute("aria-hidden", "true");
  audio.tabIndex = -1;
  return audio;
}

export function markPlaybackRole(
  audio: HTMLAudioElement | null,
  role: PlaybackElementRole,
) {
  if (!audio) return;
  audio.dataset.quranAudio = role;
}

export function attachPlaybackElement(
  audio: HTMLAudioElement,
  role: PlaybackElementRole,
) {
  markPlaybackRole(audio, role);
  if (typeof document === "undefined") return;
  if (!audio.isConnected) {
    document.body.appendChild(audio);
  }
}

export function detachPlaybackElement(audio: HTMLAudioElement | null) {
  if (!audio) return;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  audio.remove();
}

/**
 * iOS and some Android browsers only allow later `play()` calls on an element
 * that already started during a user gesture. Unlock the standby element
 * without interrupting the ayah that is currently playing.
 */
export async function unlockPlaybackElement(
  audio: HTMLAudioElement | null,
): Promise<void> {
  if (!audio || audio.dataset.unlocked === "1") return;
  if (!audio.paused) {
    audio.dataset.unlocked = "1";
    return;
  }

  const previousSrc = audio.getAttribute("src");
  const previousMuted = audio.muted;
  const previousTime = audio.currentTime;

  try {
    if (!previousSrc) {
      audio.src = SILENT_WAV;
    }
    audio.muted = true;
    await audio.play();
    audio.pause();
    if (previousSrc) {
      audio.currentTime = previousTime;
    }
    audio.dataset.unlocked = "1";
  } catch {
    // Unlock is best-effort. The user-gesture play() on the active element still starts recitation.
  } finally {
    audio.muted = previousMuted;
    if (!previousSrc) {
      audio.removeAttribute("src");
      audio.load();
    }
  }
}

/** Ask supporting browsers to treat this page as continuous media playback. */
export function setPlaybackAudioSession(active: boolean) {
  if (typeof navigator === "undefined") return;
  const session = (navigator as NavigatorWithAudioSession).audioSession;
  if (!session) return;
  try {
    session.type = active ? "playback" : "auto";
  } catch {
    // Some browsers expose the object but reject type changes.
  }
}

export function isDocumentHidden(): boolean {
  return typeof document !== "undefined" && document.hidden;
}
