"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useLocale } from "next-intl";
import {
  DEFAULT_RECITER_ID,
  V1_RECITERS,
  type AyahAudioPayload,
} from "@/types/quran-audio";
import {
  consumeRepeatPlay,
  createRepeatSession,
  repeatOnEnded,
  type RepeatSession,
} from "@/lib/audio-repeat";
import {
  adjacentCacheKey,
  audioPayloadCacheKey,
  canStartBufferedAudio,
  preparedTrackMatches,
} from "@/lib/audio-preload";
import { resolveAyahAudio } from "@/lib/audio-offline/resolve";
import {
  bindMediaSessionHandlers,
  clearMediaSession,
  setMediaSessionPlaybackState,
  syncMediaSessionPosition,
  updateMediaSessionMetadata,
} from "@/lib/audio-media-session";
import {
  attachPlaybackElement,
  createPlaybackElement,
  detachPlaybackElement,
  isDocumentHidden,
  markPlaybackRole,
  setPlaybackAudioSession,
  unlockPlaybackElement,
} from "@/lib/audio-playback-element";
import { writeListenProgress } from "@/lib/listen-progress";
import { getAdjacentAyahRef } from "@/lib/quran-nav";
import { isDeviceOffline } from "@/lib/pwa/offline";

const RECITER_STORAGE_KEY = "quran-companion.reciterId";

type PlaybackStatus =
  | "idle"
  | "loading"
  | "ready"
  | "playing"
  | "paused"
  | "error";

type AdjacentInfo = {
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  ayahText: string;
} | null;

type PreparedNextTrack = {
  surahNumber: number;
  ayahNumber: number;
  reciterId: string;
  payload: AyahAudioPayload | null;
  failed: boolean;
};

type AudioContextValue = {
  status: PlaybackStatus;
  track: AyahAudioPayload | null;
  reciterId: string;
  currentTime: number;
  duration: number;
  volume: number;
  errorMessage: string | null;
  hasPrevious: boolean;
  hasNext: boolean;
  isPlayerVisible: boolean;
  playAyah: (input: {
    surahNumber: number;
    ayahNumber: number;
    autoplay?: boolean;
    /** Bounded replay of this ayah. Omit for normal continuous playback. */
    repeatCount?: number;
    /** Play this reciter instead of the currently selected one. */
    reciterId?: string;
  }) => Promise<void>;
  /** Apply a memorization repeat count to the ayah that is already loaded. */
  updateRepeatSession: (
    surahNumber: number,
    ayahNumber: number,
    repeatCount: number,
  ) => void;
  togglePlayPause: () => void;
  pause: () => void;
  resume: () => void;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  setReciterId: (reciterId: string) => void;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  retry: () => Promise<void>;
  dismiss: () => void;
};

const AudioContext = createContext<AudioContextValue | null>(null);

/** Surah + ayah of the loaded track. Null when the player has no track. */
export type ActiveQuranAyah = {
  surahNumber: number;
  ayahNumber: number;
};

const ActiveAyahContext = createContext<ActiveQuranAyah | null>(null);

function clearAudioElement(audio: HTMLAudioElement | null) {
  if (!audio) return;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
}

function readStoredReciter(): string {
  if (typeof window === "undefined") {
    return DEFAULT_RECITER_ID;
  }
  try {
    const stored = window.localStorage.getItem(RECITER_STORAGE_KEY);
    if (stored && V1_RECITERS.some((reciter) => reciter.id === stored)) {
      return stored;
    }
  } catch {
    // ignore
  }
  return DEFAULT_RECITER_ID;
}

function subscribeStoredReciter(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("quran-companion-reciter", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("quran-companion-reciter", onStoreChange);
  };
}

function getServerReciter() {
  return DEFAULT_RECITER_ID;
}

export function AudioProvider({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const standbyAudioRef = useRef<HTMLAudioElement | null>(null);
  const requestIdRef = useRef(0);
  const prepareGenerationRef = useRef(0);
  const trackRef = useRef<AyahAudioPayload | null>(null);
  const reciterIdRef = useRef(DEFAULT_RECITER_ID);
  const volumeRef = useRef(1);
  /** True only after the user has explicitly started playback this session. */
  const continuousEnabledRef = useRef(false);
  /** Guards against duplicate `ended` → next-ayah races. */
  const advancingRef = useRef(false);
  /** Finite replay of one ayah started from memorization. Null for normal playback. */
  const repeatSessionRef = useRef<RepeatSession | null>(null);
  const preparedNextRef = useRef<PreparedNextTrack | null>(null);
  const payloadCacheRef = useRef(new Map<string, AyahAudioPayload>());
  const adjacentCacheRef = useRef(new Map<string, AdjacentInfo>());
  const payloadInflightRef = useRef(
    new Map<
      string,
      Promise<
        | { ok: true; data: AyahAudioPayload }
        | { ok: false; reason: "offline" | "uncached" | "unavailable" }
      >
    >(),
  );
  const adjacentInflightRef = useRef(new Map<string, Promise<AdjacentInfo>>());
  const loadAndMaybePlayRef = useRef<
    | ((
        surahNumber: number,
        ayahNumber: number,
        selectedReciterId: string,
        autoplay: boolean,
      ) => Promise<void>)
    | null
  >(null);
  const prepareNextAyahRef = useRef<
    | ((
        current: { surahNumber: number; ayahNumber: number },
        selectedReciterId: string,
      ) => Promise<void>)
    | null
  >(null);
  const activatePreparedNextRef = useRef<(() => Promise<boolean>) | null>(null);
  const lastPositionSyncRef = useRef(0);
  const mediaActionsRef = useRef<{
    play: () => void;
    pause: () => void;
    previous: () => void;
    next: () => void;
    seek: (seconds: number) => void;
    getCurrentTime: () => number;
  }>({
    play: () => undefined,
    pause: () => undefined,
    previous: () => undefined,
    next: () => undefined,
    seek: () => undefined,
    getCurrentTime: () => 0,
  });

  const [status, setStatus] = useState<PlaybackStatus>("idle");
  const [track, setTrack] = useState<AyahAudioPayload | null>(null);
  const reciterId = useSyncExternalStore(
    subscribeStoredReciter,
    readStoredReciter,
    getServerReciter,
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [hasNext, setHasNext] = useState(false);

  const fetchAdjacent = useCallback(
    async (
      surahNumber: number,
      ayahNumber: number,
      direction: "next" | "previous",
    ): Promise<AdjacentInfo> => {
      const key = adjacentCacheKey(surahNumber, ayahNumber, direction);
      if (adjacentCacheRef.current.has(key)) {
        return adjacentCacheRef.current.get(key) ?? null;
      }
      const inflight = adjacentInflightRef.current.get(key);
      if (inflight) {
        return inflight;
      }

      const request = (async () => {
        if (!isDeviceOffline()) {
          try {
            const response = await fetch(
              `/api/quran/audio/adjacent?surah=${surahNumber}&ayah=${ayahNumber}&direction=${direction}`,
            );
            if (response.ok) {
              const data = (await response.json()) as AdjacentInfo;
              adjacentCacheRef.current.set(key, data);
              return data;
            }
          } catch {
            // Fall through to the local Mushaf order when the network is unavailable.
          }
        }

        const adjacent = getAdjacentAyahRef(surahNumber, ayahNumber, direction);
        const data = adjacent
          ? {
              surahNumber: adjacent.surahNumber,
              ayahNumber: adjacent.ayahNumber,
              surahName: "",
              ayahText: "",
            }
          : null;
        adjacentCacheRef.current.set(key, data);
        return data;
      })().finally(() => {
        adjacentInflightRef.current.delete(key);
      });

      adjacentInflightRef.current.set(key, request);
      return request;
    },
    [],
  );

  const fetchAudio = useCallback(
    async (
      surahNumber: number,
      ayahNumber: number,
      selectedReciterId: string,
    ): Promise<
      | { ok: true; data: AyahAudioPayload }
      | { ok: false; reason: "offline" | "uncached" | "unavailable" }
    > => {
      const key = audioPayloadCacheKey(
        surahNumber,
        ayahNumber,
        selectedReciterId,
      );
      const inflight = payloadInflightRef.current.get(key);
      if (inflight) {
        return inflight;
      }

      const request = (async () => {
        const resolved = await resolveAyahAudio({
          surahNumber,
          ayahNumber,
          reciterId: selectedReciterId,
          fetchNetworkPayload: async () => {
            const response = await fetch(
              `/api/quran/audio?surah=${surahNumber}&ayah=${ayahNumber}&reciter=${encodeURIComponent(selectedReciterId)}`,
            );
            if (!response.ok) {
              return null;
            }
            return (await response.json()) as AyahAudioPayload;
          },
        });
        if (!resolved.ok) {
          return resolved;
        }
        payloadCacheRef.current.set(key, resolved.data);
        return { ok: true as const, data: resolved.data };
      })().finally(() => {
        payloadInflightRef.current.delete(key);
      });

      payloadInflightRef.current.set(key, request);
      return request;
    },
    [],
  );

  const resetStandby = useCallback(() => {
    prepareGenerationRef.current += 1;
    preparedNextRef.current = null;
    clearAudioElement(standbyAudioRef.current);
    if (standbyAudioRef.current) {
      standbyAudioRef.current.muted = true;
    }
  }, []);

  const refreshAdjacent = useCallback(
    async (surahNumber: number, ayahNumber: number) => {
      const [prev, next] = await Promise.all([
        fetchAdjacent(surahNumber, ayahNumber, "previous"),
        fetchAdjacent(surahNumber, ayahNumber, "next"),
      ]);
      setHasPrevious(Boolean(prev));
      setHasNext(Boolean(next));
    },
    [fetchAdjacent],
  );

  const prepareNextAyah = useCallback(
    async (
      current: { surahNumber: number; ayahNumber: number },
      selectedReciterId: string,
    ) => {
      if (repeatSessionRef.current) {
        resetStandby();
        return;
      }

      const generation = ++prepareGenerationRef.current;
      preparedNextRef.current = null;
      const standby = standbyAudioRef.current;
      clearAudioElement(standby);
      if (standby) {
        standby.muted = true;
      }

      try {
        const adjacent = await fetchAdjacent(
          current.surahNumber,
          current.ayahNumber,
          "next",
        );
        if (generation !== prepareGenerationRef.current) return;
        setHasNext(Boolean(adjacent));
        if (!adjacent) {
          return;
        }

        preparedNextRef.current = {
          surahNumber: adjacent.surahNumber,
          ayahNumber: adjacent.ayahNumber,
          reciterId: selectedReciterId,
          payload: null,
          failed: false,
        };

        const result = await fetchAudio(
          adjacent.surahNumber,
          adjacent.ayahNumber,
          selectedReciterId,
        );
        if (generation !== prepareGenerationRef.current) return;
        if (!result.ok) {
          preparedNextRef.current = {
            surahNumber: adjacent.surahNumber,
            ayahNumber: adjacent.ayahNumber,
            reciterId: selectedReciterId,
            payload: null,
            failed: true,
          };
          return;
        }

        const buffer = standbyAudioRef.current;
        if (!buffer) return;

        preparedNextRef.current = {
          surahNumber: result.data.surahNumber,
          ayahNumber: result.data.ayahNumber,
          reciterId: selectedReciterId,
          payload: result.data,
          failed: false,
        };
        buffer.muted = true;
        buffer.src = result.data.audioUrl;
        buffer.load();
        buffer.addEventListener(
          "error",
          () => {
            if (generation !== prepareGenerationRef.current) return;
            const pending = preparedNextRef.current;
            if (pending) {
              preparedNextRef.current = { ...pending, failed: true };
            }
          },
          { once: true },
        );
      } catch {
        if (generation !== prepareGenerationRef.current) return;
        const pending = preparedNextRef.current;
        if (pending) {
          preparedNextRef.current = { ...pending, failed: true };
        }
      }
    },
    [fetchAdjacent, fetchAudio, resetStandby],
  );

  const activatePreparedNext = useCallback(async () => {
    const prepared = preparedNextRef.current;
    const outgoing = audioRef.current;
    const incoming = standbyAudioRef.current;
    if (
      !prepared?.payload ||
      !outgoing ||
      !incoming ||
      !preparedTrackMatches(prepared, {
        surahNumber: prepared.surahNumber,
        ayahNumber: prepared.ayahNumber,
        reciterId: reciterIdRef.current,
      })
    ) {
      return false;
    }

    const payload = prepared.payload;
    advancingRef.current = true;
    outgoing.pause();

    setTrack(payload);
    trackRef.current = payload;
    writeListenProgress({
      surahNumber: payload.surahNumber,
      ayahNumber: payload.ayahNumber,
      reciterId: payload.reciterId,
    });
    setCurrentTime(0);
    setErrorMessage(null);
    preparedNextRef.current = null;

    const playOnActiveElement = async (audio: HTMLAudioElement) => {
      audio.muted = false;
      audio.volume = volumeRef.current;
      audio.src = payload.audioUrl;
      audio.load();
      await audio.play();
    };

    try {
      if (isDocumentHidden()) {
        // Keep the already-authorized element when the screen is locked or the app is backgrounded.
        markPlaybackRole(outgoing, "active");
        markPlaybackRole(incoming, "standby");
        setDuration(0);
        await playOnActiveElement(outgoing);
        clearAudioElement(incoming);
        incoming.muted = true;
        setStatus("playing");
      } else {
        incoming.muted = false;
        incoming.volume = volumeRef.current;
        incoming.currentTime = 0;

        audioRef.current = incoming;
        standbyAudioRef.current = outgoing;
        markPlaybackRole(incoming, "active");
        markPlaybackRole(outgoing, "standby");
        setDuration(Number.isFinite(incoming.duration) ? incoming.duration : 0);

        try {
          await incoming.play();
          clearAudioElement(outgoing);
          outgoing.muted = true;
          setStatus("playing");
        } catch {
          // Keep the original element as the player if the buffered element cannot start.
          audioRef.current = outgoing;
          standbyAudioRef.current = incoming;
          markPlaybackRole(outgoing, "active");
          markPlaybackRole(incoming, "standby");
          await playOnActiveElement(outgoing);
          setStatus("playing");
        }
      }
    } catch {
      const audio = audioRef.current;
      if (audio?.error) {
        setStatus("error");
        setErrorMessage(isDeviceOffline() ? "uncached" : "unavailable");
      } else {
        setStatus("ready");
      }
    } finally {
      advancingRef.current = false;
    }

    void refreshAdjacent(
      prepared.payload.surahNumber,
      prepared.payload.ayahNumber,
    );
    void prepareNextAyah(prepared.payload, reciterIdRef.current);
    return true;
  }, [prepareNextAyah, refreshAdjacent]);

  useEffect(() => {
    trackRef.current = track;
  }, [track]);

  useEffect(() => {
    reciterIdRef.current = reciterId;
  }, [reciterId]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    prepareNextAyahRef.current = prepareNextAyah;
  }, [prepareNextAyah]);

  useEffect(() => {
    activatePreparedNextRef.current = activatePreparedNext;
  }, [activatePreparedNext]);

  useEffect(() => {
    const playback = createPlaybackElement();
    const standby = createPlaybackElement();
    standby.muted = true;
    attachPlaybackElement(playback, "active");
    attachPlaybackElement(standby, "standby");
    audioRef.current = playback;
    standbyAudioRef.current = standby;

    const isActive = (event: Event) => event.currentTarget === audioRef.current;

    const onLoaded = (event: Event) => {
      if (!isActive(event)) return;
      const audio = audioRef.current;
      if (!audio) return;
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    const onTime = (event: Event) => {
      if (!isActive(event)) return;
      const audio = audioRef.current;
      if (!audio) return;
      setCurrentTime(audio.currentTime || 0);
      const now = Date.now();
      if (now - lastPositionSyncRef.current >= 1000) {
        lastPositionSyncRef.current = now;
        syncMediaSessionPosition(audio);
      }
    };
    const onPlay = (event: Event) => {
      if (!isActive(event)) return;
      setStatus("playing");
    };
    const onPause = (event: Event) => {
      if (!isActive(event)) return;
      const audio = audioRef.current;
      if (!audio) return;
      if (advancingRef.current || audio.ended) return;
      setStatus((current) => (current === "loading" ? current : "paused"));
    };
    const startPreparedOrWait = () => {
      const prepared = preparedNextRef.current;
      const standbyElement = standbyAudioRef.current;
      if (
        !prepared ||
        prepared.failed ||
        !prepared.payload ||
        !standbyElement ||
        !preparedTrackMatches(prepared, {
          surahNumber: prepared.surahNumber,
          ayahNumber: prepared.ayahNumber,
          reciterId: reciterIdRef.current,
        })
      ) {
        return false;
      }

      const activate = activatePreparedNextRef.current;
      if (!activate) return false;

      if (canStartBufferedAudio(standbyElement.readyState)) {
        void activate();
        return true;
      }

      advancingRef.current = true;
      setStatus("loading");
      const generation = prepareGenerationRef.current;

      const onReady = () => {
        standbyElement.removeEventListener("error", onStandbyError);
        if (generation !== prepareGenerationRef.current) {
          advancingRef.current = false;
          return;
        }
        void activate();
      };
      const onStandbyError = () => {
        standbyElement.removeEventListener("canplay", onReady);
        if (generation !== prepareGenerationRef.current) {
          advancingRef.current = false;
          return;
        }
        advancingRef.current = false;
        const current = trackRef.current;
        const load = loadAndMaybePlayRef.current;
        if (!current || !load) {
          setStatus("error");
          setErrorMessage(isDeviceOffline() ? "uncached" : "unavailable");
          return;
        }
        void (async () => {
          const adjacent = await fetchAdjacent(
            current.surahNumber,
            current.ayahNumber,
            "next",
          );
          if (!adjacent) {
            setStatus("paused");
            return;
          }
          await load(
            adjacent.surahNumber,
            adjacent.ayahNumber,
            reciterIdRef.current,
            true,
          );
        })();
      };

      standbyElement.addEventListener("canplay", onReady, { once: true });
      standbyElement.addEventListener("error", onStandbyError, { once: true });
      if (canStartBufferedAudio(standbyElement.readyState)) {
        standbyElement.removeEventListener("canplay", onReady);
        standbyElement.removeEventListener("error", onStandbyError);
        onReady();
      }
      return true;
    };
    const onEnded = (event: Event) => {
      if (!isActive(event)) return;
      setCurrentTime(0);

      if (advancingRef.current) {
        return;
      }

      const current = trackRef.current;
      const session = repeatSessionRef.current;
      const repeatAction = repeatOnEnded(session, current);

      if (repeatAction === "replay" && session) {
        advancingRef.current = true;
        repeatSessionRef.current = consumeRepeatPlay(session);
        const audioElement = audioRef.current;
        if (!audioElement) {
          advancingRef.current = false;
          repeatSessionRef.current = null;
          setStatus("paused");
          return;
        }
        audioElement.currentTime = 0;
        void audioElement
          .play()
          .then(() => {
            advancingRef.current = false;
          })
          .catch(() => {
            advancingRef.current = false;
            repeatSessionRef.current = null;
            setStatus("error");
            setErrorMessage(isDeviceOffline() ? "uncached" : "unavailable");
          });
        return;
      }

      if (repeatAction === "stop") {
        repeatSessionRef.current = null;
        continuousEnabledRef.current = false;
        setStatus("paused");
        return;
      }

      if (!continuousEnabledRef.current) {
        setStatus("paused");
        return;
      }

      if (!current) {
        setStatus("paused");
        return;
      }

      if (startPreparedOrWait()) {
        return;
      }

      advancingRef.current = true;
      setStatus("loading");

      void (async () => {
        try {
          const adjacent = await fetchAdjacent(
            current.surahNumber,
            current.ayahNumber,
            "next",
          );

          // Final ayah of the Quran (e.g. 114:6) — stop normally, no wrap.
          if (!adjacent) {
            setStatus("paused");
            return;
          }

          const load = loadAndMaybePlayRef.current;
          if (!load) {
            setStatus("error");
            setErrorMessage(isDeviceOffline() ? "uncached" : "unavailable");
            return;
          }

          await load(
            adjacent.surahNumber,
            adjacent.ayahNumber,
            reciterIdRef.current,
            true,
          );
        } catch {
          setStatus("error");
          setErrorMessage(isDeviceOffline() ? "uncached" : "unavailable");
        } finally {
          advancingRef.current = false;
        }
      })();
    };
    const onError = (event: Event) => {
      if (!isActive(event)) return;
      setStatus("error");
      setErrorMessage(isDeviceOffline() ? "uncached" : "unavailable");
    };

    const bind = (audio: HTMLAudioElement) => {
      audio.addEventListener("loadedmetadata", onLoaded);
      audio.addEventListener("timeupdate", onTime);
      audio.addEventListener("play", onPlay);
      audio.addEventListener("pause", onPause);
      audio.addEventListener("ended", onEnded);
      audio.addEventListener("error", onError);
    };
    const unbind = (audio: HTMLAudioElement) => {
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };

    bind(playback);
    bind(standby);

    const syncFromElement = () => {
      const audio = audioRef.current;
      if (!audio || !trackRef.current) return;
      setCurrentTime(audio.currentTime || 0);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      if (!audio.paused && !audio.ended) {
        setStatus("playing");
      }
      syncMediaSessionPosition(audio);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        syncFromElement();
      }
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", syncFromElement);

    return () => {
      prepareGenerationRef.current += 1;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", syncFromElement);
      unbind(playback);
      unbind(standby);
      detachPlaybackElement(playback);
      detachPlaybackElement(standby);
      audioRef.current = null;
      standbyAudioRef.current = null;
    };
  }, [fetchAdjacent]);

  const loadAndMaybePlay = useCallback(
    async (
      surahNumber: number,
      ayahNumber: number,
      selectedReciterId: string,
      autoplay: boolean,
    ) => {
      const audio = audioRef.current;
      if (!audio) return;

      const requestId = ++requestIdRef.current;
      resetStandby();
      setStatus("loading");
      setErrorMessage(null);
      audio.pause();
      standbyAudioRef.current?.pause();

      const result = await fetchAudio(
        surahNumber,
        ayahNumber,
        selectedReciterId,
      );
      if (requestId !== requestIdRef.current) return;

      if (!result.ok) {
        const reciter = V1_RECITERS.find(
          (item) => item.id === selectedReciterId,
        );
        const failedTrack: AyahAudioPayload = {
          surahNumber,
          ayahNumber,
          verseKey: `${surahNumber}:${ayahNumber}`,
          surahName: "",
          ayahText: "",
          reciterId: selectedReciterId,
          reciterNameAr: reciter?.nameAr ?? "",
          reciterNameEn: reciter?.nameEn ?? "",
          audioUrl: "",
        };
        repeatSessionRef.current = null;
        setTrack(failedTrack);
        trackRef.current = failedTrack;
        setStatus("error");
        setErrorMessage(result.reason);
        void refreshAdjacent(surahNumber, ayahNumber);
        return;
      }

      setTrack(result.data);
      trackRef.current = result.data;
      writeListenProgress({
        surahNumber: result.data.surahNumber,
        ayahNumber: result.data.ayahNumber,
        reciterId: selectedReciterId,
      });
      void refreshAdjacent(result.data.surahNumber, result.data.ayahNumber);

      audio.src = result.data.audioUrl;
      audio.load();
      setCurrentTime(0);

      if (autoplay) {
        try {
          await audio.play();
          if (requestId === requestIdRef.current) {
            setStatus("playing");
          }
        } catch {
          if (requestId === requestIdRef.current) {
            if (audio.error) {
              setStatus("error");
              setErrorMessage(isDeviceOffline() ? "uncached" : "unavailable");
            } else {
              setStatus("ready");
            }
          }
        }
      } else {
        setStatus("ready");
      }

      if (requestId === requestIdRef.current) {
        void prepareNextAyah(result.data, selectedReciterId);
      }
    },
    [fetchAudio, prepareNextAyah, refreshAdjacent, resetStandby],
  );

  useEffect(() => {
    loadAndMaybePlayRef.current = loadAndMaybePlay;
  }, [loadAndMaybePlay]);

  const playAyah = useCallback(
    async (input: {
      surahNumber: number;
      ayahNumber: number;
      autoplay?: boolean;
      repeatCount?: number;
      reciterId?: string;
    }) => {
      const selectedReciterId =
        input.reciterId &&
        V1_RECITERS.some((reciter) => reciter.id === input.reciterId)
          ? input.reciterId
          : reciterId;
      if (selectedReciterId !== reciterIdRef.current) {
        reciterIdRef.current = selectedReciterId;
        try {
          window.localStorage.setItem(RECITER_STORAGE_KEY, selectedReciterId);
          window.dispatchEvent(new Event("quran-companion-reciter"));
        } catch {
          // ignore
        }
      }
      const session =
        input.repeatCount == null
          ? null
          : createRepeatSession(
              input.surahNumber,
              input.ayahNumber,
              input.repeatCount,
            );
      if (session) {
        repeatSessionRef.current = session;
        continuousEnabledRef.current = false;
      } else {
        repeatSessionRef.current = null;
        if (input.autoplay !== false) {
          continuousEnabledRef.current = true;
        }
      }
      if (input.autoplay !== false) {
        setPlaybackAudioSession(true);
        void unlockPlaybackElement(standbyAudioRef.current);
      }
      await loadAndMaybePlay(
        input.surahNumber,
        input.ayahNumber,
        selectedReciterId,
        input.autoplay !== false,
      );
    },
    [loadAndMaybePlay, reciterId],
  );

  const updateRepeatSession = useCallback(
    (surahNumber: number, ayahNumber: number, repeatCount: number) => {
      const current = trackRef.current;
      if (
        !current ||
        current.surahNumber !== surahNumber ||
        current.ayahNumber !== ayahNumber
      ) {
        return;
      }

      const session = createRepeatSession(
        surahNumber,
        ayahNumber,
        repeatCount,
      );
      if (!session) return;

      repeatSessionRef.current = session;
      continuousEnabledRef.current = false;
      resetStandby();

      const audio = audioRef.current;
      if (!audio) return;
      const finished =
        audio.ended ||
        (audio.paused &&
          Number.isFinite(audio.duration) &&
          audio.duration > 0 &&
          audio.currentTime >= audio.duration - 0.05);
      if (!finished) return;

      audio.currentTime = 0;
      void audio.play().catch(() => {
        repeatSessionRef.current = null;
        setStatus("error");
        setErrorMessage(isDeviceOffline() ? "uncached" : "unavailable");
      });
    },
    [resetStandby],
  );

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const resume = useCallback(() => {
    if (!repeatSessionRef.current) {
      continuousEnabledRef.current = true;
    }
    setPlaybackAudioSession(true);
    void unlockPlaybackElement(standbyAudioRef.current);
    void audioRef.current?.play().catch(() => {
      setStatus("error");
      setErrorMessage(isDeviceOffline() ? "uncached" : "unavailable");
    });
  }, []);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !track) return;
    if (audio.paused) {
      resume();
    } else {
      pause();
    }
  }, [pause, resume, track]);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    audio.currentTime = Math.max(0, Math.min(seconds, audio.duration || seconds));
    setCurrentTime(audio.currentTime);
  }, []);

  const setVolume = useCallback((value: number) => {
    const next = Math.max(0, Math.min(1, value));
    volumeRef.current = next;
    setVolumeState(next);
    if (audioRef.current) {
      audioRef.current.volume = next;
    }
  }, []);

  const setReciterId = useCallback(
    (nextId: string) => {
      if (!V1_RECITERS.some((reciter) => reciter.id === nextId)) {
        return;
      }
      reciterIdRef.current = nextId;
      try {
        window.localStorage.setItem(RECITER_STORAGE_KEY, nextId);
        window.dispatchEvent(new Event("quran-companion-reciter"));
      } catch {
        // ignore
      }
      if (track) {
        repeatSessionRef.current = null;
        void loadAndMaybePlay(
          track.surahNumber,
          track.ayahNumber,
          nextId,
          status === "playing" || status === "error",
        );
      }
    },
    [loadAndMaybePlay, status, track],
  );

  const playNext = useCallback(async () => {
    if (!track) return;
    repeatSessionRef.current = null;
    continuousEnabledRef.current = true;
    setPlaybackAudioSession(true);
    void unlockPlaybackElement(standbyAudioRef.current);
    const prepared = preparedNextRef.current;
    if (
      prepared?.payload &&
      preparedTrackMatches(prepared, {
        surahNumber: prepared.surahNumber,
        ayahNumber: prepared.ayahNumber,
        reciterId,
      }) &&
      standbyAudioRef.current &&
      canStartBufferedAudio(standbyAudioRef.current.readyState)
    ) {
      await activatePreparedNext();
      return;
    }
    audioRef.current?.pause();
    const adjacent = await fetchAdjacent(
      track.surahNumber,
      track.ayahNumber,
      "next",
    );
    if (!adjacent) return;
    await loadAndMaybePlay(
      adjacent.surahNumber,
      adjacent.ayahNumber,
      reciterId,
      true,
    );
  }, [activatePreparedNext, fetchAdjacent, loadAndMaybePlay, reciterId, track]);

  const playPrevious = useCallback(async () => {
    if (!track) return;
    repeatSessionRef.current = null;
    continuousEnabledRef.current = true;
    setPlaybackAudioSession(true);
    void unlockPlaybackElement(standbyAudioRef.current);
    audioRef.current?.pause();
    const adjacent = await fetchAdjacent(
      track.surahNumber,
      track.ayahNumber,
      "previous",
    );
    if (!adjacent) return;
    await loadAndMaybePlay(
      adjacent.surahNumber,
      adjacent.ayahNumber,
      reciterId,
      true,
    );
  }, [fetchAdjacent, loadAndMaybePlay, reciterId, track]);

  const retry = useCallback(async () => {
    if (!track) return;
    repeatSessionRef.current = null;
    continuousEnabledRef.current = true;
    setPlaybackAudioSession(true);
    void unlockPlaybackElement(standbyAudioRef.current);
    await loadAndMaybePlay(
      track.surahNumber,
      track.ayahNumber,
      reciterId,
      true,
    );
  }, [loadAndMaybePlay, reciterId, track]);

  const dismiss = useCallback(() => {
    requestIdRef.current += 1;
    continuousEnabledRef.current = false;
    advancingRef.current = false;
    repeatSessionRef.current = null;
    resetStandby();
    clearAudioElement(audioRef.current);
    setTrack(null);
    trackRef.current = null;
    setStatus("idle");
    setCurrentTime(0);
    setDuration(0);
    setErrorMessage(null);
    setHasNext(false);
    setHasPrevious(false);
    setPlaybackAudioSession(false);
    clearMediaSession();
  }, [resetStandby]);

  useEffect(() => {
    mediaActionsRef.current = {
      play: () => {
        resume();
      },
      pause: () => {
        pause();
      },
      previous: () => {
        void playPrevious();
      },
      next: () => {
        void playNext();
      },
      seek,
      getCurrentTime: () => audioRef.current?.currentTime ?? 0,
    };
  }, [pause, playNext, playPrevious, resume, seek]);

  useEffect(() => {
    return bindMediaSessionHandlers({
      play: () => mediaActionsRef.current.play(),
      pause: () => mediaActionsRef.current.pause(),
      previous: () => mediaActionsRef.current.previous(),
      next: () => mediaActionsRef.current.next(),
      seek: (seconds) => mediaActionsRef.current.seek(seconds),
      getCurrentTime: () => mediaActionsRef.current.getCurrentTime(),
      stop: () => mediaActionsRef.current.pause(),
    });
  }, []);

  useEffect(() => {
    updateMediaSessionMetadata(track, locale);
    if (!track) {
      setMediaSessionPlaybackState("none");
      return;
    }
    if (status === "playing") {
      setMediaSessionPlaybackState("playing");
    } else if (status === "paused" || status === "ready") {
      setMediaSessionPlaybackState("paused");
    }
    syncMediaSessionPosition(audioRef.current);
  }, [locale, status, track]);

  const value = useMemo<AudioContextValue>(
    () => ({
      status,
      track,
      reciterId,
      currentTime,
      duration,
      volume,
      errorMessage,
      hasPrevious,
      hasNext,
      isPlayerVisible: Boolean(track) || status === "loading" || status === "error",
      playAyah,
      updateRepeatSession,
      togglePlayPause,
      pause,
      resume,
      seek,
      setVolume,
      setReciterId,
      playNext,
      playPrevious,
      retry,
      dismiss,
    }),
    [
      status,
      track,
      reciterId,
      currentTime,
      duration,
      volume,
      errorMessage,
      hasPrevious,
      hasNext,
      playAyah,
      updateRepeatSession,
      togglePlayPause,
      pause,
      resume,
      seek,
      setVolume,
      setReciterId,
      playNext,
      playPrevious,
      retry,
      dismiss,
    ],
  );

  const activeAyah = useMemo<ActiveQuranAyah | null>(() => {
    if (!track) return null;
    return {
      surahNumber: track.surahNumber,
      ayahNumber: track.ayahNumber,
    };
  }, [track]);

  return (
    <AudioContext.Provider value={value}>
      <ActiveAyahContext.Provider value={activeAyah}>
        {children}
      </ActiveAyahContext.Provider>
    </AudioContext.Provider>
  );
}

/** Loaded Quran ayah, or null after the player is closed. Same track state as useQuranAudio. */
export function useActiveQuranAyah(): ActiveQuranAyah | null {
  return useContext(ActiveAyahContext);
}

export function useQuranAudio() {
  const context = useContext(AudioContext);
  if (!context) {
    throw new Error("useQuranAudio must be used within AudioProvider");
  }
  return context;
}
