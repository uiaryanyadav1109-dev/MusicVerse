import type { PlaybackState, RepeatMode } from '@shared/types/music';
import { getDb } from '../connection';

interface PlaybackStateRow {
  current_track_id: number | null;
  queue_json: string;
  queue_index: number;
  position_sec: number;
  volume: number;
  is_muted: number;
  repeat_mode: string;
  shuffle_enabled: number;
  eq_preset: string;
  eq_gains_json: string;
}

export const stateRepo = {
  getPlaybackState(): PlaybackState {
    const row = getDb()
      .prepare(`
        SELECT current_track_id, queue_json, queue_index, position_sec,
               volume, is_muted, repeat_mode, shuffle_enabled, eq_preset, eq_gains_json
        FROM playback_state WHERE id = 1
      `)
      .get() as PlaybackStateRow | undefined;

    if (!row) {
      return {
        currentTrackId: null,
        queue: [],
        queueIndex: -1,
        positionSec: 0,
        volume: 1,
        isMuted: false,
        repeatMode: 'off',
        shuffleEnabled: false,
        eqPreset: 'flat',
        eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      };
    }

    return {
      currentTrackId: row.current_track_id,
      queue: JSON.parse(row.queue_json) as number[],
      queueIndex: row.queue_index,
      positionSec: row.position_sec,
      volume: row.volume,
      isMuted: row.is_muted === 1,
      repeatMode: (row.repeat_mode as RepeatMode) || 'off',
      shuffleEnabled: row.shuffle_enabled === 1,
      eqPreset: row.eq_preset,
      eqGains: JSON.parse(row.eq_gains_json) as number[]
    };
  },

  savePlaybackState(partial: Partial<PlaybackState>): void {
    const current = this.getPlaybackState();
    const merged: PlaybackState = { ...current, ...partial };
    getDb()
      .prepare(`
        UPDATE playback_state SET
          current_track_id = ?,
          queue_json = ?,
          queue_index = ?,
          position_sec = ?,
          volume = ?,
          is_muted = ?,
          repeat_mode = ?,
          shuffle_enabled = ?,
          eq_preset = ?,
          eq_gains_json = ?,
          updated_at = ?
        WHERE id = 1
      `)
      .run(
        merged.currentTrackId,
        JSON.stringify(merged.queue),
        merged.queueIndex,
        merged.positionSec,
        merged.volume,
        merged.isMuted ? 1 : 0,
        merged.repeatMode,
        merged.shuffleEnabled ? 1 : 0,
        merged.eqPreset,
        JSON.stringify(merged.eqGains),
        Date.now()
      );
  },

  getAllSettings(): Record<string, unknown> {
    const rows = getDb().prepare('SELECT key, value_json FROM app_settings').all() as Array<{
      key: string;
      value_json: string;
    }>;
    const out: Record<string, unknown> = {};
    for (const r of rows) {
      out[r.key] = JSON.parse(r.value_json);
    }
    return out;
  },

  setSetting(key: string, value: unknown): void {
    getDb()
      .prepare(`
        INSERT INTO app_settings (key, value_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
      `)
      .run(key, JSON.stringify(value), Date.now());
  }
};
