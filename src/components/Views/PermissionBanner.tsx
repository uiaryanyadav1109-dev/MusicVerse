import { ShieldAlert } from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';

export function PermissionBanner() {
  const folders = useLibraryStore((s) => s.folders);
  const reauthorizeAllFolders = useLibraryStore((s) => s.reauthorizeAllFolders);

  const pendingFolders = folders.filter(
    (f) => f.dirHandle && (f.permissionState === 'prompt' || f.permissionState === 'denied')
  );

  if (pendingFolders.length === 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 18px',
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        borderBottom: '1px solid rgba(245, 158, 11, 0.3)',
        fontSize: 13
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fcd34d' }}>
        <ShieldAlert size={16} />
        <span>
          Read permission needed for {pendingFolders.length} saved music{' '}
          {pendingFolders.length === 1 ? 'folder' : 'folders'} (
          {pendingFolders.map((f) => f.name).join(', ')}).
        </span>
      </div>
      <button
        type="button"
        className="primary-btn"
        style={{ padding: '6px 14px', fontSize: 12 }}
        onClick={() => void reauthorizeAllFolders()}
      >
        Grant Read Access
      </button>
    </div>
  );
}
