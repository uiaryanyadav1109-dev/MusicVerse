import type { Track } from '@shared/types/music';
import { getCachedArtworkUrl } from '@/services/artworkCache';
import { EQ_FREQUENCIES } from './Equalizer';

export interface AudioEngineCallbacks {
  onTimeUpdate: (positionSec: number, durationSec: number) => void;
  onEnded: () => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onError: (message: string) => void;
  onMediaNext: () => void;
  onMediaPrevious: () => void;
  onCrossfadeComplete?: (newTrackId: number) => void;
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private decks: [HTMLAudioElement, HTMLAudioElement];
  private deckObjectUrls: [string | null, string | null] = [null, null];
  private sources: [MediaElementAudioSourceNode | null, MediaElementAudioSourceNode | null] = [null, null];
  private deckGains: [GainNode | null, GainNode | null] = [null, null];
  private activeDeckIndex: 0 | 1 = 0;
  private filters: BiquadFilterNode[] = [];
  private compressor: DynamicsCompressorNode | null = null;
  private normalizationGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private analyser: AnalyserNode | null = null;

  private preloadedTrackId: number | null = null;
  private isCrossfading = false;
  private crossfadeTimer: ReturnType<typeof setTimeout> | null = null;

  private volume = 1;
  private isMuted = false;
  private playbackSpeed = 1;
  private stereoBalance = 0;
  private normalizationEnabled = false;
  private eqGains: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  private callbacks: AudioEngineCallbacks | null = null;

  constructor() {
    const deckA = new Audio();
    const deckB = new Audio();
    deckA.preload = 'auto';
    deckB.preload = 'auto';
    deckA.preservesPitch = true;
    deckB.preservesPitch = true;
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

  private get standbyIndex(): 0 | 1 {
    return this.activeDeckIndex === 0 ? 1 : 0;
  }

  private async resolveTrackUrl(track: Track, deckIndex: 0 | 1): Promise<string> {
    let fileOrBlob: Blob | undefined = track.audioBlob;
    if (!fileOrBlob && track.fileHandle) {
      const perm = await track.fileHandle.queryPermission({ mode: 'read' });
      if (perm !== 'granted') {
        const req = await track.fileHandle.requestPermission({ mode: 'read' });
        if (req !== 'granted') {
          throw new Error('Read permission denied for this music folder.');
        }
      }
      fileOrBlob = await track.fileHandle.getFile();
    }

    if (!fileOrBlob) {
      throw new Error('Audio file handle is unavailable. Re-import the folder.');
    }

    if (this.deckObjectUrls[deckIndex]) {
      URL.revokeObjectURL(this.deckObjectUrls[deckIndex]!);
    }
    const url = URL.createObjectURL(fileOrBlob);
    this.deckObjectUrls[deckIndex] = url;
    return url;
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

      this.compressor = this.ctx.createDynamicsCompressor();
      this.normalizationGain = this.ctx.createGain();
      this.applyNormalizationParams();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : this.volume;

      this.panner = this.ctx.createStereoPanner();
      this.panner.pan.value = this.stereoBalance;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.8;

      for (let i = 0; i < this.filters.length - 1; i++) {
        this.filters[i].connect(this.filters[i + 1]);
      }
      this.filters[this.filters.length - 1].connect(this.compressor);
      this.compressor.connect(this.normalizationGain);
      this.normalizationGain.connect(this.masterGain);
      this.masterGain.connect(this.panner);
      this.panner.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    for (let i = 0; i < 2; i++) {
      if (!this.sources[i]) {
        const src = this.ctx.createMediaElementSource(this.decks[i]);
        const dGain = this.ctx.createGain();
        dGain.gain.value = i === this.activeDeckIndex ? 1 : 0;
        src.connect(dGain);
        dGain.connect(this.filters[0]);
        this.sources[i] = src;
        this.deckGains[i] = dGain;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private applyNormalizationParams(): void {
    if (!this.compressor || !this.normalizationGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.normalizationEnabled) {
      this.compressor.threshold.setTargetAtTime(-20, now, 0.02);
      this.compressor.knee.setTargetAtTime(14, now, 0.02);
      this.compressor.ratio.setTargetAtTime(4, now, 0.02);
      this.compressor.attack.setTargetAtTime(0.005, now, 0.02);
      this.compressor.release.setTargetAtTime(0.15, now, 0.02);
      this.normalizationGain.gain.setTargetAtTime(1.25, now, 0.02);
    } else {
      this.compressor.threshold.setTargetAtTime(0, now, 0.02);
      this.compressor.ratio.setTargetAtTime(1, now, 0.02);
      this.normalizationGain.gain.setTargetAtTime(1, now, 0.02);
    }
  }

  private cancelPendingCrossfade(): void {
    if (this.crossfadeTimer) {
      clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
    this.isCrossfading = false;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.deckGains.forEach((g, idx) => {
        if (!g) return;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(idx === this.activeDeckIndex ? 1 : 0, now);
      });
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
      deck.playbackRate = this.playbackSpeed;
      deck.preservesPitch = true;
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
      if (index !== this.activeDeckIndex || this.isCrossfading) return;
      this.callbacks?.onEnded();
    });
    deck.addEventListener('error', () => {
      if (index !== this.activeDeckIndex) return;
      const code = deck.error?.code;
      if (code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
        this.callbacks?.onError('This audio format or codec is not supported by your browser.');
      } else if (code === MediaError.MEDIA_ERR_DECODE) {
        this.callbacks?.onError('This audio file appears corrupted or could not be decoded.');
      } else {
        this.callbacks?.onError('Failed to play the selected local audio file.');
      }
    });
  }

  private setupMediaSession(): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.setActionHandler('play', () => void this.play());
    navigator.mediaSession.setActionHandler('pause', () => this.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => this.callbacks?.onMediaPrevious());
    navigator.mediaSession.setActionHandler('nexttrack', () => this.callbacks?.onMediaNext());
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime !== undefined) this.seek(details.seekTime);
    });
  }

  public updateMediaMetadata(track: Track | null): void {
    if (!('mediaSession' in navigator) || !track) return;
    const artUrl = getCachedArtworkUrl(track.artworkHash);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artistName,
      album: track.albumTitle,
      artwork: artUrl ? [{ src: artUrl, sizes: '512x512', type: 'image/jpeg' }] : []
    });
  }

  public async loadTrack(track: Track, autoPlay: boolean, startPositionSec = 0): Promise<void> {
    this.ensureAudioGraph();
    this.cancelPendingCrossfade();
    this.updateMediaMetadata(track);

    try {
      if (this.preloadedTrackId === track.id && this.deckObjectUrls[this.standbyIndex]) {
        this.activeDeck.pause();
        this.activeDeckIndex = this.standbyIndex;
        this.preloadedTrackId = null;
        this.cancelPendingCrossfade();
      } else {
        this.activeDeck.pause();
        const url = await this.resolveTrackUrl(track, this.activeDeckIndex);
        this.activeDeck.src = url;
        this.activeDeck.load();
      }
    } catch (err) {
      this.callbacks?.onError(err instanceof Error ? err.message : 'Unable to open audio file.');
      return;
    }

    this.activeDeck.playbackRate = this.playbackSpeed;
    this.activeDeck.preservesPitch = true;

    if (startPositionSec > 0) {
      const deck = this.activeDeck;
      const applyStartPos = () => {
        if (Number.isFinite(deck.duration) && startPositionSec < deck.duration) {
          deck.currentTime = startPositionSec;
        }
      };
      if (deck.readyState >= 1) applyStartPos();
      else deck.addEventListener('loadedmetadata', applyStartPos, { once: true });
    }

    if (autoPlay) {
      await this.play();
    }
  }

  public async crossfadeToTrack(nextTrack: Track, durationSec: number): Promise<boolean> {
    if (this.isCrossfading || durationSec <= 0) return false;
    this.ensureAudioGraph();
    if (!this.ctx) return false;

    const outgoingDeck = this.activeDeck;
    const outgoingGain = this.deckGains[this.activeDeckIndex];
    const incomingIdx = this.standbyIndex;
    const incomingDeck = this.standbyDeck;
    const incomingGain = this.deckGains[incomingIdx];
    if (!outgoingGain || !incomingGain) return false;

    try {
      if (this.preloadedTrackId !== nextTrack.id || !this.deckObjectUrls[incomingIdx]) {
        const url = await this.resolveTrackUrl(nextTrack, incomingIdx);
        incomingDeck.src = url;
        incomingDeck.load();
      }
    } catch {
      return false;
    }

    this.preloadedTrackId = null;
    incomingDeck.currentTime = 0;
    incomingDeck.playbackRate = this.playbackSpeed;
    incomingDeck.preservesPitch = true;

    this.isCrossfading = true;
    const now = this.ctx.currentTime;
    outgoingGain.gain.cancelScheduledValues(now);
    incomingGain.gain.cancelScheduledValues(now);
    outgoingGain.gain.setValueAtTime(1, now);
    incomingGain.gain.setValueAtTime(0, now);

    try {
      await incomingDeck.play();
    } catch {
      this.cancelPendingCrossfade();
      return false;
    }

    outgoingGain.gain.linearRampToValueAtTime(0, now + durationSec);
    incomingGain.gain.linearRampToValueAtTime(1, now + durationSec);

    this.activeDeckIndex = incomingIdx;
    this.updateMediaMetadata(nextTrack);
    this.callbacks?.onCrossfadeComplete?.(nextTrack.id);

    this.crossfadeTimer = setTimeout(() => {
      const outgoingIdx = incomingIdx === 0 ? 1 : 0;
      outgoingDeck.pause();
      outgoingDeck.currentTime = 0;
      outgoingDeck.removeAttribute('src');
      if (this.deckObjectUrls[outgoingIdx]) {
        URL.revokeObjectURL(this.deckObjectUrls[outgoingIdx]!);
        this.deckObjectUrls[outgoingIdx] = null;
      }
      this.isCrossfading = false;
      this.crossfadeTimer = null;
    }, durationSec * 1000 + 50);

    return true;
  }

  public getIsCrossfading(): boolean {
    return this.isCrossfading;
  }

  public async preloadNext(track: Track | null): Promise<void> {
    if (!track || this.preloadedTrackId === track.id || this.isCrossfading) return;
    try {
      const idx = this.standbyIndex;
      const url = await this.resolveTrackUrl(track, idx);
      this.decks[idx].src = url;
      this.decks[idx].load();
      this.preloadedTrackId = track.id;
    } catch {
      // Ignore preload errors
    }
  }

  public async play(): Promise<void> {
    this.ensureAudioGraph();
    if (!this.activeDeck.src) return;
    try {
      await this.activeDeck.play();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      this.callbacks?.onError('Unable to play this audio file.');
    }
  }

  public pause(): void {
    this.activeDeck.pause();
  }

  public stop(): void {
    this.cancelPendingCrossfade();
    this.decks.forEach((deck, idx) => {
      deck.pause();
      if (Number.isFinite(deck.duration)) deck.currentTime = 0;
      deck.removeAttribute('src');
      if (this.deckObjectUrls[idx]) {
        URL.revokeObjectURL(this.deckObjectUrls[idx]!);
        this.deckObjectUrls[idx] = null;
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
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = Math.max(0.5, Math.min(2, speed));
    this.decks.forEach((deck) => {
      deck.playbackRate = this.playbackSpeed;
      deck.preservesPitch = true;
    });
  }

  public setStereoBalance(pan: number): void {
    this.stereoBalance = Math.max(-1, Math.min(1, pan));
    if (this.panner && this.ctx) {
      this.panner.pan.setTargetAtTime(this.stereoBalance, this.ctx.currentTime, 0.015);
    }
  }

  public setNormalization(enabled: boolean): void {
    this.normalizationEnabled = enabled;
    this.applyNormalizationParams();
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

  public getTimeDomainData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }
}

declare global {
  var __musicVaultAudioEngine: AudioEngine | undefined;
}

export const audioEngine: AudioEngine =
  globalThis.__musicVaultAudioEngine ?? (globalThis.__musicVaultAudioEngine = new AudioEngine());
