import type { Track } from '@shared/types/music';
import { EQ_FREQUENCIES } from './Equalizer';

export interface AudioEngineCallbacks {
  onTimeUpdate: (positionSec: number, durationSec: number) => void;
  onEnded: () => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onError: (message: string) => void;
  onMediaNext: () => void;
  onMediaPrevious: () => void;
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private decks: [HTMLAudioElement, HTMLAudioElement];
  private sources: [MediaElementAudioSourceNode | null, MediaElementAudioSourceNode | null] = [null, null];
  private activeDeckIndex: 0 | 1 = 0;
  private filters: BiquadFilterNode[] = [];
  private gainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private preloadedTrackId: number | null = null;
  private volume = 1;
  private isMuted = false;
  private eqGains: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  private callbacks: AudioEngineCallbacks | null = null;

  constructor() {
    const deckA = new Audio();
    const deckB = new Audio();
    deckA.preload = 'auto';
    deckB.preload = 'auto';
    this.decks = [deckA, deckB];
    this.bindDeckEvents(0);
    this.bindDeckEvents(1);
    this.setupMediaSession();
  }

  public setCallbacks(callbacks: AudioEngineCallbacks): void {
    this.callbacks = callbacks;
  }

  private get activeDeck(): HTMLAudioElement {
    return this.decks[this.activeDeckIndex];
  }

  private get standbyDeck(): HTMLAudioElement {
    return this.decks[this.activeDeckIndex === 0 ? 1 : 0];
  }

  private ensureAudioGraph(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.filters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.type = 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.4;
        filter.gain.value = this.eqGains[idx] ?? 0;
        return filter;
      });

      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.isMuted ? 0 : this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.8;

      for (let i = 0; i < this.filters.length - 1; i++) {
        this.filters[i].connect(this.filters[i + 1]);
      }
      this.filters[this.filters.length - 1].connect(this.gainNode);
      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    for (let i = 0; i < 2; i++) {
      if (!this.sources[i]) {
        const src = this.ctx.createMediaElementSource(this.decks[i]);
        src.connect(this.filters[0]);
        this.sources[i] = src;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private bindDeckEvents(index: 0 | 1): void {
    const deck = this.decks[index];
    deck.addEventListener('timeupdate', () => {
      if (index !== this.activeDeckIndex) return;
      this.callbacks?.onTimeUpdate(deck.currentTime || 0, Number.isFinite(deck.duration) ? deck.duration : 0);
    });
    deck.addEventListener('loadedmetadata', () => {
      if (index !== this.activeDeckIndex) return;
      this.callbacks?.onTimeUpdate(deck.currentTime || 0, Number.isFinite(deck.duration) ? deck.duration : 0);
    });
    deck.addEventListener('play', () => {
      if (index !== this.activeDeckIndex) return;
      this.callbacks?.onPlayStateChange(true);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    });
    deck.addEventListener('pause', () => {
      if (index !== this.activeDeckIndex) return;
      this.callbacks?.onPlayStateChange(false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
    });
    deck.addEventListener('ended', () => {
      if (index !== this.activeDeckIndex) return;
      this.callbacks?.onEnded();
    });
    deck.addEventListener('error', () => {
      if (index !== this.activeDeckIndex) return;
      this.callbacks?.onError('Failed to decode or stream the selected audio file.');
    });
  }

  private setupMediaSession(): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.setActionHandler('play', () => {
      void this.play();
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      this.pause();
    });
    navigator.mediaSession.setActionHandler('previoustrack', () => {
      this.callbacks?.onMediaPrevious();
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      this.callbacks?.onMediaNext();
    });
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime !== undefined) {
        this.seek(details.seekTime);
      }
    });
  }

  public updateMediaMetadata(track: Track | null): void {
    if (!('mediaSession' in navigator) || !track) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artistName,
      album: track.albumTitle,
      artwork: track.artworkHash
        ? [{ src: `vibeplay-media://art/${track.artworkHash}`, sizes: '512x512', type: 'image/jpeg' }]
        : []
    });
  }

  public async loadTrack(track: Track, autoPlay: boolean, startPositionSec = 0): Promise<void> {
    this.ensureAudioGraph();
    this.updateMediaMetadata(track);

    const targetUrl = `vibeplay-media://track/${track.id}`;

    // Use preloaded standby deck if it already has this track buffered
    if (this.preloadedTrackId === track.id && this.standbyDeck.src.endsWith(`/track/${track.id}`)) {
      this.activeDeck.pause();
      this.activeDeckIndex = this.activeDeckIndex === 0 ? 1 : 0;
      this.preloadedTrackId = null;
    } else {
      this.activeDeck.pause();
      this.activeDeck.src = targetUrl;
      this.activeDeck.load();
    }

    if (startPositionSec > 0) {
      const deck = this.activeDeck;
      const applyStartPos = () => {
        if (Number.isFinite(deck.duration) && startPositionSec < deck.duration) {
          deck.currentTime = startPositionSec;
        }
      };
      if (deck.readyState >= 1) {
        applyStartPos();
      } else {
        deck.addEventListener('loadedmetadata', applyStartPos, { once: true });
      }
    }

    if (autoPlay) {
      await this.play();
    }
  }

  public preloadNext(trackId: number | null): void {
    if (!trackId || this.preloadedTrackId === trackId) return;
    const standby = this.standbyDeck;
    standby.src = `vibeplay-media://track/${trackId}`;
    standby.load();
    this.preloadedTrackId = trackId;
  }

  public async play(): Promise<void> {
    this.ensureAudioGraph();
    if (!this.activeDeck.src) return;
    try {
      await this.activeDeck.play();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      this.callbacks?.onError('Unable to play this audio file.');
    }
  }

  public pause(): void {
    this.activeDeck.pause();
  }

  public stop(): void {
    this.decks.forEach((deck) => {
      deck.pause();
      if (Number.isFinite(deck.duration)) {
        deck.currentTime = 0;
      }
    });
    this.preloadedTrackId = null;
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none';
    }
    this.callbacks?.onPlayStateChange(false);
    this.callbacks?.onTimeUpdate(0, Number.isFinite(this.activeDeck.duration) ? this.activeDeck.duration : 0);
  }

  public seek(seconds: number): void {
    const deck = this.activeDeck;
    if (!Number.isFinite(deck.duration)) return;
    deck.currentTime = Math.max(0, Math.min(seconds, deck.duration));
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.gainNode && this.ctx) {
      const target = this.isMuted ? 0 : this.volume;
      this.gainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.gainNode && this.ctx) {
      const target = this.isMuted ? 0 : this.volume;
      this.gainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  public setEqGains(gains: number[]): void {
    this.eqGains = gains.slice(0, 10);
    if (this.filters.length === 10 && this.ctx) {
      this.filters.forEach((filter, idx) => {
        filter.gain.setTargetAtTime(this.eqGains[idx] ?? 0, this.ctx!.currentTime, 0.02);
      });
    }
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }
}

declare global {
  var __vibeplayAudioEngine: AudioEngine | undefined;
}

export const audioEngine: AudioEngine =
  globalThis.__vibeplayAudioEngine ?? (globalThis.__vibeplayAudioEngine = new AudioEngine());
