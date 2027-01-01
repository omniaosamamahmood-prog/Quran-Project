import type { AyahAudioPayload } from "@/types/quran-audio";

export type MediaSessionTrack = Pick<
  AyahAudioPayload,
  | "surahName"
  | "ayahNumber"
  | "verseKey"
  | "reciterNameAr"
  | "reciterNameEn"
>;

export type MediaSessionMetadataFields = {
  title: string;
  artist: string;
  album: string;
};

export type MediaSessionHandlers = {
  play: () => void;
  pause: () => void;
  previous: () => void;
  next: () => void;
  seek?: (seconds: number) => void;
  getCurrentTime?: () => number;
  stop?: () => void;
};

const ARTWORK_PATHS = [
  { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
  { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
] as const;

const MEDIA_SESSION_ACTIONS: MediaSessionAction[] = [
  "play",
  "pause",
  "previoustrack",
  "nexttrack",
  "seekto",
  "seekbackward",
  "seekforward",
  "stop",
];

export function buildMediaSessionMetadata(
  track: MediaSessionTrack,
  locale: string,
): MediaSessionMetadataFields {
  const arabic = locale === "ar";
  const surah = track.surahName.trim() || track.verseKey;
  return {
    title: arabic
      ? `${surah} · الآية ${track.ayahNumber}`
      : `${surah} · Ayah ${track.ayahNumber}`,
    artist: arabic
      ? track.reciterNameAr.trim() || track.reciterNameEn
      : track.reciterNameEn.trim() || track.reciterNameAr,
    album: arabic ? "رفيق القرآن" : "Quran Companion",
  };
}

function mediaSession(): MediaSession | null {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
    return null;
  }
  return navigator.mediaSession;
}

function artworkUrl(path: string): string {
  if (typeof window === "undefined") return path;
  return new URL(path, window.location.origin).href;
}

export function updateMediaSessionMetadata(
  track: MediaSessionTrack | null,
  locale: string,
) {
  const session = mediaSession();
  if (!session) return;

  if (!track) {
    session.metadata = null;
    return;
  }

  const fields = buildMediaSessionMetadata(track, locale);
  try {
    session.metadata = new MediaMetadata({
      title: fields.title,
      artist: fields.artist,
      album: fields.album,
      artwork: ARTWORK_PATHS.map((item) => ({
        src: artworkUrl(item.src),
        sizes: item.sizes,
        type: item.type,
      })),
    });
  } catch {
    session.metadata = null;
  }
}

export function setMediaSessionPlaybackState(
  state: MediaSessionPlaybackState,
) {
  const session = mediaSession();
  if (!session) return;
  session.playbackState = state;
}

export function syncMediaSessionPosition(audio: HTMLAudioElement | null) {
  const session = mediaSession();
  if (!session || typeof session.setPositionState !== "function" || !audio) {
    return;
  }
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
    return;
  }

  try {
    session.setPositionState({
      duration: audio.duration,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(Math.max(audio.currentTime, 0), audio.duration),
    });
  } catch {
    // Invalid position values are ignored; playback itself continues.
  }
}

export function bindMediaSessionHandlers(handlers: MediaSessionHandlers) {
  const session = mediaSession();
  if (!session) return () => undefined;

  const setters: Array<[MediaSessionAction, MediaSessionActionHandler | null]> =
    [
      ["play", () => handlers.play()],
      ["pause", () => handlers.pause()],
      ["previoustrack", () => handlers.previous()],
      ["nexttrack", () => handlers.next()],
      [
        "seekto",
        handlers.seek
          ? (details) => {
              if (typeof details.seekTime === "number") {
                handlers.seek?.(details.seekTime);
              }
            }
          : null,
      ],
      [
        "seekbackward",
        handlers.seek
          ? (details) => {
              const offset = details.seekOffset ?? 10;
              const current = handlers.getCurrentTime?.() ?? 0;
              handlers.seek?.(Math.max(0, current - offset));
            }
          : null,
      ],
      [
        "seekforward",
        handlers.seek
          ? (details) => {
              const offset = details.seekOffset ?? 10;
              const current = handlers.getCurrentTime?.() ?? 0;
              handlers.seek?.(current + offset);
            }
          : null,
      ],
      ["stop", () => (handlers.stop ?? handlers.pause)()],
    ];

  for (const [action, handler] of setters) {
    try {
      session.setActionHandler(action, handler);
    } catch {
      // Unsupported actions stay unused on this browser.
    }
  }

  return () => {
    for (const action of MEDIA_SESSION_ACTIONS) {
      try {
        session.setActionHandler(action, null);
      } catch {
        // Ignore browsers that reject clearing a handler.
      }
    }
  };
}

export function clearMediaSession() {
  const session = mediaSession();
  if (!session) return;
  session.metadata = null;
  session.playbackState = "none";
  try {
    session.setPositionState();
  } catch {
    // Position state is optional.
  }
}
