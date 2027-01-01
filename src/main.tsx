import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@/styles/tokens.css';
import '@/styles/global.css';
import { App } from '@/App';
import { usePwaStore } from '@/store/pwaStore';

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    usePwaStore.getState().setNeedRefresh(true, updateSW);
  },
  onOfflineReady() {
    usePwaStore.getState().setOfflineReady(true);
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
