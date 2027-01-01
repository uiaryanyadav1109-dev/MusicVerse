import type { VibePlayAPI } from '@shared/types/ipc';

declare global {
  interface Window {
    vibeplay: VibePlayAPI;
  }
}

export {};
