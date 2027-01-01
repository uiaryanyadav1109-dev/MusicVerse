import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileAudio,
  FolderOpen,
  Loader2,
  UploadCloud,
  X
} from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';
import { useToastStore } from '@/store/toastStore';
import { useUiStore } from '@/store/uiStore';
import './ImportModal.css';

const STAGE_LABELS: Record<string, string> = {
  idle: 'Ready to import',
  scanning: 'Scanning folders...',
  detecting: 'Detecting audio files...',
  metadata: 'Reading metadata & artwork...',
  saving: 'Saving music to IndexedDB...',
  completed: 'Import completed',
  cancelled: 'Import cancelled',
  error: 'Import encountered an error'
};

export function ImportModal() {
  const isOpen = useUiStore((s) => s.isImportModalOpen);
  const closeImportModal = useUiStore((s) => s.closeImportModal);

  const scanProgress = useLibraryStore((s) => s.scanProgress);
  const addFolderViaDialog = useLibraryStore((s) => s.addFolderViaDialog);
  const importFilesFallback = useLibraryStore((s) => s.importFilesFallback);
  const importFromDataTransfer = useLibraryStore((s) => s.importFromDataTransfer);
  const cancelScan = useLibraryStore((s) => s.cancelScan);
  const showToast = useToastStore((s) => s.showToast);

  const [storeAudioInDb, setStoreAudioInDb] = useState(true);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const filesInputRef = useRef<HTMLInputElement>(null);
  const folderFallbackRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && scanProgress.status !== 'scanning') {
        closeImportModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeImportModal, isOpen, scanProgress.status]);

  if (!isOpen) return null;

  const isScanning = scanProgress.status === 'scanning';
  const pct =
    scanProgress.totalFiles > 0
      ? Math.round((scanProgress.processedFiles / scanProgress.totalFiles) * 100)
      : 0;

  const handleBrowseFolder = async () => {
    if (window.showDirectoryPicker) {
      try {
        await addFolderViaDialog(storeAudioInDb);
        showToast('Folder import finished', 'success');
      } catch {
        // User cancelled directory picker
      }
    } else {
      folderFallbackRef.current?.click();
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (isScanning) return;
    await importFromDataTransfer(e.dataTransfer);
    showToast('Drag-and-drop import finished', 'success');
  };

  const isIos = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);

  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (!isScanning) closeImportModal();
      }}
    >
      <div
        className="import-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="import-modal-header">
          <div>
            <h2 id="import-modal-title" className="import-modal-title">
              Import Local Music
            </h2>
            <p className="import-modal-sub">
              Files stay 100% on your device in local IndexedDB storage—never uploaded.
            </p>
          </div>
          <button
            type="button"
            className="song-info-close"
            disabled={isScanning}
            onClick={closeImportModal}
            aria-label="Close import modal"
          >
            <X size={18} />
          </button>
        </div>

        <div
          className={`import-dropzone ${isDraggingOver ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingOver(false);
          }}
          onDrop={(e) => void handleDrop(e)}
        >
          <UploadCloud size={34} className="import-drop-icon" />
          <div className="import-drop-title">
            {isDraggingOver ? 'Drop music files or folders here' : 'Drag & drop songs or folders'}
          </div>
          <div className="import-drop-hint">
            Supports MP3, FLAC, WAV, OGG, OPUS, M4A, AAC, and WebM
          </div>

          <div className="import-btn-row">
            <button
              type="button"
              className="primary-btn"
              disabled={isScanning}
              onClick={() => filesInputRef.current?.click()}
            >
              <FileAudio size={15} /> Browse Files
            </button>
            <button
              type="button"
              className="secondary-btn"
              disabled={isScanning}
              onClick={() => void handleBrowseFolder()}
            >
              <FolderOpen size={15} /> Browse Folder
            </button>
          </div>
        </div>

        {Boolean(window.showDirectoryPicker) && (
          <label className="import-storage-toggle">
            <input
              type="checkbox"
              checked={storeAudioInDb}
              disabled={isScanning}
              onChange={(e) => setStoreAudioInDb(e.target.checked)}
            />
            <div>
              <div style={{ fontSize: 13, fontWeight: 500 }}>
                Save audio files in permanent IndexedDB storage (Recommended)
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Uncheck to link folder handles only without copying audio bytes into browser storage.
              </div>
            </div>
          </label>
        )}

        {isIos && (
          <div className="import-ios-note">
            <strong>iPhone / iPad Tip:</strong> Tap <strong>Browse Files</strong> to select one or
            multiple songs from the Apple Files app. Songs are saved privately inside MusicVault
            without modifying your original files.
          </div>
        )}

        {scanProgress.status !== 'idle' && (
          <div className="import-progress-card">
            <div className="import-progress-top">
              <div className="import-stage-row">
                {isScanning ? (
                  <Loader2 size={15} className="spin" />
                ) : scanProgress.status === 'error' ? (
                  <AlertCircle size={15} style={{ color: 'var(--danger)' }} />
                ) : (
                  <CheckCircle2 size={15} style={{ color: 'var(--success)' }} />
                )}
                <span>{STAGE_LABELS[scanProgress.stage ?? scanProgress.status]}</span>
              </div>
              {isScanning ? (
                <button type="button" className="danger-btn" onClick={cancelScan}>
                  Cancel
                </button>
              ) : (
                <span className="import-pct">{pct}%</span>
              )}
            </div>

            <div className="import-bar-track">
              <div className="import-bar-fill" style={{ width: `${pct}%` }} />
            </div>

            <div className="import-counts-row">
              <span>
                Processed: <strong>{scanProgress.processedFiles}</strong> / {scanProgress.totalFiles}
              </span>
              <span style={{ color: 'var(--success)' }}>
                Added: <strong>{scanProgress.addedCount}</strong>
              </span>
              <span style={{ color: 'var(--text-secondary)' }}>
                Duplicates skipped: <strong>{scanProgress.skippedCount ?? 0}</strong>
              </span>
              <span style={{ color: 'var(--danger)' }}>
                Failed: <strong>{scanProgress.failedCount ?? 0}</strong>
              </span>
            </div>

            {isScanning && scanProgress.currentFile && (
              <div className="import-current-file">{scanProgress.currentFile}</div>
            )}

            {scanProgress.error && (
              <div className="import-error-msg">{scanProgress.error}</div>
            )}

            {scanProgress.failedFiles && scanProgress.failedFiles.length > 0 && (
              <div className="import-failed-list">
                {scanProgress.failedFiles.slice(0, 6).map((f, idx) => (
                  <div key={idx} className="import-failed-row">
                    <span>{f.fileName}</span>
                    <span>{f.reason}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <input
          ref={filesInputRef}
          type="file"
          accept="audio/*,.mp3,.flac,.wav,.ogg,.opus,.m4a,.aac,.webm"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void importFilesFallback(e.target.files, 'Selected Files');
              e.target.value = '';
            }
          }}
        />
        <input
          ref={folderFallbackRef}
          type="file"
          style={{ display: 'none' }}
          multiple
          // @ts-expect-error webkitdirectory is supported in Chromium/Edge
          webkitdirectory=""
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void importFilesFallback(e.target.files);
              e.target.value = '';
            }
          }}
        />
      </div>
    </div>
  );
}
