export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_BAND_LABELS = ['32', '64', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'] as const;

export const EQ_PRESETS: Record<string, { label: string; gains: number[] }> = {
  flat: { label: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  bass_boost: { label: 'Bass Boost', gains: [6, 5, 4, 2, 0, 0, 0, 0, 1, 2] },
  rock: { label: 'Rock', gains: [4, 3, 2, 0, -1, 0, 2, 3, 4, 4] },
  pop: { label: 'Pop', gains: [-1, 1, 3, 4, 3, 1, 0, 1, 2, 2] },
  jazz: { label: 'Jazz', gains: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3] },
  classical: { label: 'Classical', gains: [4, 3, 2, 1, -1, 0, 1, 2, 3, 4] },
  vocal: { label: 'Vocal', gains: [-2, -2, -1, 1, 4, 5, 4, 2, 0, -1] },
  electronic: { label: 'Electronic', gains: [5, 4, 2, 0, -2, 1, 2, 3, 4, 5] }
};
