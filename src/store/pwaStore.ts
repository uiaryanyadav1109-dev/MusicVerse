import { create } from 'zustand';

interface PwaState {
  isOnline: boolean;
  needRefresh: boolean;
  offlineReady: boolean;
  updateHandler: ((reloadPage?: boolean) => Promise<void>) | null;

  setOnline: (online: boolean) => void;
  setNeedRefresh: (need: boolean, handler: (reloadPage?: boolean) => Promise<void>) => void;
  setOfflineReady: (ready: boolean) => void;
  applyUpdate: () => Promise<void>;
}

export const usePwaStore = create<PwaState>((set, get) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  needRefresh: false,
  offlineReady: false,
  updateHandler: null,

  setOnline: (isOnline) => set({ isOnline }),
  setNeedRefresh: (needRefresh, updateHandler) => set({ needRefresh, updateHandler }),
  setOfflineReady: (offlineReady) => set({ offlineReady }),
  applyUpdate: async () => {
    const handler = get().updateHandler;
    if (handler) {
      await handler(true);
    }
  }
}));

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => usePwaStore.getState().setOnline(true));
  window.addEventListener('offline', () => usePwaStore.getState().setOnline(false));
}
