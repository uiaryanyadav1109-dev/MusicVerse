import { useEffect, useState } from 'react';
import type { AppInfo } from '@shared/types/ipc';
import { TitleBar } from '@/components/TitleBar/TitleBar';

export function App() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);

  useEffect(() => {
    void window.vibeplay.app.getInfo().then(setAppInfo);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <TitleBar />
      <main
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          padding: '24px'
        }}
      >
        <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 600 }}>VibePlay</h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '14px' }}>
          Offline Desktop Music Player — Phase 1 Security Baseline Ready
        </p>
        {appInfo && (
          <code
            style={{
              marginTop: '8px',
              padding: '6px 12px',
              borderRadius: '6px',
              background: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
              fontSize: '12px'
            }}
          >
            {appInfo.name} v{appInfo.version} ({appInfo.platform})
          </code>
        )}
      </main>
    </div>
  );
}
