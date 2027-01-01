import { create } from 'zustand';
import type { RepeatMode, Track } from '@shared/types/music';
import { audioEngine } from '@/audio/AudioEngine';
import { EQ_PRESETS } from '@/audio/Equalizer';

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  originalQueue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  volume: number;
  isMuted: boolean;
  repeatMode: RepeatMode;
  shuffleEnabled: boolean;
  eqPreset: string;
  eqGains: number[];
  crossfadeSec: number;
  gaplessEnabled: boolean;
  playbackSpeed: number;
  stereoBalance: number;
  normalizationEnabled: boolean;
  sleepTimerEndsAt: number | null;
  errorMessage: string | null;

  hydrate: (allTracks: Track[]) => Promise<void>;
  playTrack: (track: Track, queueTracks?: Track[]) => Promise<void>;
  playShuffled: (tracks: Track[]) => Promise<void>;
  playQueueIndex: (index: number) => Promise<void>;
  togglePlay: () => Promise<void>;
  stop: () => void;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  cycleRepeat: () => void;
  toggleShuffle: () => void;
  setEqPreset: (presetKey: string) => void;
  setEqBand: (index: number, gainDb: number) => void;
  setCrossfadeSec: (sec: number) => void;
  setGaplessEnabled: (enabled: boolean) => void;
  setPlaybackSpeed: (speed: number) => void;
  setStereoBalance: (pan: number) => void;
  setNormalizationEnabled: (enabled: boolean) => void;
  setSleepTimer: (minutes: number | null) => void;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  persistNow: () => void;
  clearError: () => void;
}

let lastSavedAt = 0;
let playRecordedForTrackId: number | null = null;
let consecutiveErrors = 0;
let sleepTimerHandle: ReturnType<typeof setTimeout> | null = null;
let crossfadeTriggeredForTrackId: number | null = null;

function shuffleWithCurrentFirst(tracks: Track[], currentId: number | null): Track[] {
  const copy = [...tracks];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (currentId !== null) {
    const idx = copy.findIndex((t) => t.id === currentId);
    if (idx > 0) {
      const [item] = copy.splice(idx, 1);
      copy.unshift(item);
    }
  }
  return copy;
}

function persistState(state: PlayerState): void {
  void window.vibeplay.playerState.save({
    currentTrackId: state.currentTrack?.id ?? null,
    queue: state.queue.map((t) => t.id),
    queueIndex: state.queueIndex,
    positionSec: state.positionSec,
    volume: state.volume,
    isMuted: state.isMuted,
    repeatMode: state.repeatMode,
    shuffleEnabled: state.shuffleEnabled,
    eqPreset: state.eqPreset,
    eqGains: state.eqGains
  });
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  audioEngine.setCallbacks({
    onTimeUpdate: (pos, dur) => {
      const state = get();
      if (pos > 0.2) {
        consecutiveErrors = 0;
      }
      set({ positionSec: pos, durationSec: dur || state.currentTrack?.durationSec || 0 });

      if (
        state.currentTrack &&
        playRecordedForTrackId !== state.currentTrack.id &&
        (pos >= 5 || (dur > 0 && pos >= dur * 0.5))
      ) {
        playRecordedForTrackId = state.currentTrack.id;
        void window.vibeplay.library.recordPlay(state.currentTrack.id);
      }

      // Preload next track for gapless/crossfade 8s before end
      const nextTrack =
        state.queueIndex + 1 < state.queue.length
          ? state.queue[state.queueIndex + 1]
          : state.repeatMode === 'all' && state.queue.length > 1
            ? state.queue[0]
            : null;

      if (dur > 0 && dur - pos <= Math.max(8, state.crossfadeSec + 2) && nextTrack && (state.gaplessEnabled || state.crossfadeSec > 0)) {
        audioEngine.preloadNext(nextTrack.id);
      }

      // Trigger real Web Audio crossfade before track end
      if (
        state.crossfadeSec > 0 &&
        state.repeatMode !== 'one' &&
        nextTrack &&
        state.currentTrack &&
        dur > state.crossfadeSec + 1 &&
        dur - pos <= state.crossfadeSec &&
        crossfadeTriggeredForTrackId !== state.currentTrack.id &&
        !audioEngine.getIsCrossfading()
      ) {
        crossfadeTriggeredForTrackId = state.currentTrack.id;
        const nextIdx =
          state.queueIndex + 1 < state.queue.length ? state.queueIndex + 1 : 0;
        void audioEngine.crossfadeToTrack(nextTrack, state.crossfadeSec).then((started) => {
          if (started) {
            playRecordedForTrackId = null;
            set({
              currentTrack: nextTrack,
              queueIndex: nextIdx,
              positionSec: 0,
              durationSec: nextTrack.durationSec
            });
            persistState(get());
          }
        });
      }

      const now = Date.now();
      if (now - lastSavedAt > 5000) {
        lastSavedAt = now;
        persistState(get());
      }
    },
    onEnded: () => {
      const { repeatMode, currentTrack, seek, next } = get();
      if (repeatMode === 'one' && currentTrack) {
        playRecordedForTrackId = null;
        seek(0);
        void audioEngine.play();
        return;
      }
      void next();
    },
    onPlayStateChange: (isPlaying) => {
      set({ isPlaying });
      if (!isPlaying) {
        persistState(get());
      }
    },
    onError: (message) => {
      const state = get();
      consecutiveErrors += 1;
      set({ errorMessage: message, isPlaying: false });
      if (state.queue.length > 1 && consecutiveErrors < state.queue.length) {
        void state.next();
      }
    },
    onMediaNext: () => {
      void get().next();
    },
    onMediaPrevious: () => {
      void get().previous();
    }
  });

  return {
    currentTrack: null,
    queue: [],
    originalQueue: [],
    queueIndex: -1,
    isPlaying: false,
    positionSec: 0,
    durationSec: 0,
    volume: 1,
    isMuted: false,
    repeatMode: 'off',
    shuffleEnabled: false,
    eqPreset: 'flat',
    eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    crossfadeSec: 0,
    gaplessEnabled: true,
    playbackSpeed: 1,
    stereoBalance: 0,
    normalizationEnabled: false,
    sleepTimerEndsAt: null,
    errorMessage: null,

    hydrate: async (allTracks) => {
      const [saved, appSettings] = await Promise.all([
        window.vibeplay.playerState.get(),
        window.vibeplay.settings.getAll()
      ]);

      const byId = new Map(allTracks.map((t) => [t.id, t]));
      const restoredQueue = saved.queue.map((id) => byId.get(id)).filter((t): t is Track => Boolean(t));
      const currentTrack = saved.currentTrackId ? byId.get(saved.currentTrackId) ?? null : null;
      const queueIndex = currentTrack
        ? Math.max(0, restoredQueue.findIndex((t) => t.id === currentTrack.id))
        : -1;

      const crossfadeSec = typeof appSettings.crossfadeSec === 'number' ? appSettings.crossfadeSec : 0;
      const gaplessEnabled =
        typeof appSettings.gaplessEnabled === 'boolean' ? appSettings.gaplessEnabled : true;
      const playbackSpeed =
        typeof appSettings.playbackSpeed === 'number' ? appSettings.playbackSpeed : 1;
      const stereoBalance =
        typeof appSettings.stereoBalance === 'number' ? appSettings.stereoBalance : 0;
      const normalizationEnabled =
        typeof appSettings.normalizationEnabled === 'boolean'
          ? appSettings.normalizationEnabled
          : false;

      audioEngine.setVolume(saved.volume);
      audioEngine.setMuted(saved.isMuted);
      audioEngine.setEqGains(saved.eqGains);
      audioEngine.setPlaybackSpeed(playbackSpeed);
      audioEngine.setStereoBalance(stereoBalance);
      audioEngine.setNormalization(normalizationEnabled);

      set({
        currentTrack,
        queue: restoredQueue,
        originalQueue: restoredQueue,
        queueIndex,
        positionSec: saved.positionSec,
        durationSec: currentTrack?.durationSec ?? 0,
        volume: saved.volume,
        isMuted: saved.isMuted,
        repeatMode: saved.repeatMode,
        shuffleEnabled: saved.shuffleEnabled,
        eqPreset: saved.eqPreset,
        eqGains: saved.eqGains,
        crossfadeSec,
        gaplessEnabled,
        playbackSpeed,
        stereoBalance,
        normalizationEnabled
      });

      if (currentTrack) {
        await audioEngine.loadTrack(currentTrack, false, saved.positionSec);
      }
    },

    playTrack: async (track, queueTracks) => {
      const state = get();
      const baseQueue = queueTracks && queueTracks.length > 0 ? queueTracks : [track];
      const nextQueue = state.shuffleEnabled ? shuffleWithCurrentFirst(baseQueue, track.id) : baseQueue;
      const idx = nextQueue.findIndex((t) => t.id === track.id);

      playRecordedForTrackId = null;
      crossfadeTriggeredForTrackId = null;
      set({
        currentTrack: track,
        queue: nextQueue,
        originalQueue: baseQueue,
        queueIndex: idx >= 0 ? idx : 0,
        positionSec: 0,
        durationSec: track.durationSec,
        errorMessage: null
      });
      await audioEngine.loadTrack(track, true, 0);
      persistState(get());
    },

    playShuffled: async (tracks) => {
      if (tracks.length === 0) return;
      const first = tracks[Math.floor(Math.random() * tracks.length)];
      const shuffled = shuffleWithCurrentFirst(tracks, first.id);
      playRecordedForTrackId = null;
      crossfadeTriggeredForTrackId = null;
      set({
        currentTrack: first,
        queue: shuffled,
        originalQueue: tracks,
        queueIndex: 0,
        shuffleEnabled: true,
        positionSec: 0,
        durationSec: first.durationSec,
        errorMessage: null
      });
      await audioEngine.loadTrack(first, true, 0);
      persistState(get());
    },

    playQueueIndex: async (index) => {
      const state = get();
      const target = state.queue[index];
      if (!target) return;

      playRecordedForTrackId = null;
      crossfadeTriggeredForTrackId = null;
      set({
        currentTrack: target,
        queueIndex: index,
        positionSec: 0,
        durationSec: target.durationSec,
        errorMessage: null
      });
      await audioEngine.loadTrack(target, true, 0);
      persistState(get());
    },

    togglePlay: async () => {
      const state = get();
      if (!state.currentTrack) return;
      if (state.isPlaying) {
        audioEngine.pause();
      } else {
        await audioEngine.play();
      }
    },

    stop: () => {
      audioEngine.stop();
      set({ isPlaying: false, positionSec: 0 });
      persistState(get());
    },

    next: async () => {
      const state = get();
      if (state.queue.length === 0) return;

      let nextIdx = state.queueIndex + 1;
      if (nextIdx >= state.queue.length) {
        if (state.repeatMode === 'all') {
          nextIdx = 0;
        } else {
          audioEngine.pause();
          return;
        }
      }
      await state.playQueueIndex(nextIdx);
    },

    previous: async () => {
      const state = get();
      if (!state.currentTrack) return;
      if (state.positionSec > 3) {
        state.seek(0);
        return;
      }
      if (state.queue.length === 0) return;

      let prevIdx = state.queueIndex - 1;
      if (prevIdx < 0) {
        prevIdx = state.repeatMode === 'all' ? state.queue.length - 1 : 0;
      }
      await state.playQueueIndex(prevIdx);
    },

    seek: (seconds) => {
      audioEngine.seek(seconds);
      set({ positionSec: seconds });
    },

    setVolume: (volume) => {
      const clamped = Math.max(0, Math.min(1, volume));
      audioEngine.setVolume(clamped);
      if (clamped > 0 && get().isMuted) {
        audioEngine.setMuted(false);
        set({ volume: clamped, isMuted: false });
      } else {
        set({ volume: clamped });
      }
      persistState(get());
    },

    toggleMute: () => {
      const nextMuted = !get().isMuted;
      audioEngine.setMuted(nextMuted);
      set({ isMuted: nextMuted });
      persistState(get());
    },

    cycleRepeat: () => {
      const order: RepeatMode[] = ['off', 'all', 'one'];
      const current = get().repeatMode;
      const next = order[(order.indexOf(current) + 1) % order.length];
      set({ repeatMode: next });
      persistState(get());
    },

    toggleShuffle: () => {
      const state = get();
      const nextShuffle = !state.shuffleEnabled;
      if (nextShuffle) {
        const shuffled = shuffleWithCurrentFirst(state.originalQueue, state.currentTrack?.id ?? null);
        const idx = state.currentTrack ? shuffled.findIndex((t) => t.id === state.currentTrack!.id) : -1;
        set({ shuffleEnabled: true, queue: shuffled, queueIndex: idx });
      } else {
        const idx = state.currentTrack
          ? state.originalQueue.findIndex((t) => t.id === state.currentTrack!.id)
          : -1;
        set({ shuffleEnabled: false, queue: state.originalQueue, queueIndex: idx });
      }
      persistState(get());
    },

    setEqPreset: (presetKey) => {
      const preset = EQ_PRESETS[presetKey];
      if (!preset) return;
      audioEngine.setEqGains(preset.gains);
      set({ eqPreset: presetKey, eqGains: [...preset.gains] });
      persistState(get());
    },

    setEqBand: (index, gainDb) => {
      const nextGains = [...get().eqGains];
      nextGains[index] = Math.max(-12, Math.min(12, gainDb));
      audioEngine.setEqGains(nextGains);
      set({ eqPreset: 'custom', eqGains: nextGains });
      persistState(get());
    },

    setCrossfadeSec: (sec) => {
      const clamped = Math.max(0, Math.min(12, Math.round(sec)));
      set({ crossfadeSec: clamped });
      void window.vibeplay.settings.set('crossfadeSec', clamped);
    },

    setGaplessEnabled: (enabled) => {
      set({ gaplessEnabled: enabled });
      void window.vibeplay.settings.set('gaplessEnabled', enabled);
    },

    setPlaybackSpeed: (speed) => {
      const clamped = Math.max(0.5, Math.min(2, Number(speed.toFixed(2))));
      audioEngine.setPlaybackSpeed(clamped);
      set({ playbackSpeed: clamped });
      void window.vibeplay.settings.set('playbackSpeed', clamped);
    },

    setStereoBalance: (pan) => {
      const clamped = Math.max(-1, Math.min(1, Number(pan.toFixed(2))));
      audioEngine.setStereoBalance(clamped);
      set({ stereoBalance: clamped });
      void window.vibeplay.settings.set('stereoBalance', clamped);
    },

    setNormalizationEnabled: (enabled) => {
      audioEngine.setNormalization(enabled);
      set({ normalizationEnabled: enabled });
      void window.vibeplay.settings.set('normalizationEnabled', enabled);
    },

    setSleepTimer: (minutes) => {
      if (sleepTimerHandle) {
        clearTimeout(sleepTimerHandle);
        sleepTimerHandle = null;
      }
      if (!minutes || minutes <= 0) {
        set({ sleepTimerEndsAt: null });
        return;
      }
      const endsAt = Date.now() + minutes * 60 * 1000;
      set({ sleepTimerEndsAt: endsAt });
      sleepTimerHandle = setTimeout(() => {
        audioEngine.pause();
        set({ sleepTimerEndsAt: null });
        sleepTimerHandle = null;
      }, minutes * 60 * 1000);
    },

    addToQueue: (track) => {
      const state = get();
      set({
        queue: [...state.queue, track],
        originalQueue: [...state.originalQueue, track]
      });
      persistState(get());
    },

    playNext: (track) => {
      const state = get();
      if (state.queue.length === 0 || state.queueIndex < 0) {
        void state.playTrack(track, [track]);
        return;
      }
      const nextQueue = [...state.queue];
      nextQueue.splice(state.queueIndex + 1, 0, track);
      const nextOrig = [...state.originalQueue];
      const origIdx = state.currentTrack
        ? nextOrig.findIndex((t) => t.id === state.currentTrack!.id)
        : -1;
      nextOrig.splice(origIdx >= 0 ? origIdx + 1 : nextOrig.length, 0, track);
      set({ queue: nextQueue, originalQueue: nextOrig });
      persistState(get());
    },

    removeFromQueue: (index) => {
      const state = get();
      const nextQueue = [...state.queue];
      nextQueue.splice(index, 1);
      let nextIdx = state.queueIndex;
      if (index < nextIdx) nextIdx -= 1;
      if (index === nextIdx && nextIdx >= nextQueue.length) nextIdx = nextQueue.length - 1;
      set({ queue: nextQueue, queueIndex: nextIdx });
      persistState(get());
    },

    reorderQueue: (fromIndex, toIndex) => {
      const state = get();
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.queue.length ||
        toIndex >= state.queue.length
      ) {
        return;
      }

      const nextQueue = [...state.queue];
      const [moved] = nextQueue.splice(fromIndex, 1);
      nextQueue.splice(toIndex, 0, moved);

      let nextIdx = state.queueIndex;
      if (state.queueIndex === fromIndex) {
        nextIdx = toIndex;
      } else if (fromIndex < state.queueIndex && toIndex >= state.queueIndex) {
        nextIdx -= 1;
      } else if (fromIndex > state.queueIndex && toIndex <= state.queueIndex) {
        nextIdx += 1;
      }

      set({ queue: nextQueue, queueIndex: nextIdx });
      persistState(get());
    },

    clearQueue: () => {
      audioEngine.stop();
      set({
        currentTrack: null,
        queue: [],
        originalQueue: [],
        queueIndex: -1,
        isPlaying: false,
        positionSec: 0,
        durationSec: 0
      });
      persistState(get());
    },

    persistNow: () => {
      persistState(get());
    },

    clearError: () => set({ errorMessage: null })
  };
});
