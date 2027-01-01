import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useUiStore } from '@/store/uiStore';
import './Feedback.css';

export function ConfirmDialog() {
  const confirmDialog = useUiStore((s) => s.confirmDialog);
  const closeConfirm = useUiStore((s) => s.closeConfirm);

  useEffect(() => {
    if (!confirmDialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConfirm();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeConfirm, confirmDialog]);

  if (!confirmDialog) return null;

  return (
    <div className="modal-backdrop" onClick={closeConfirm}>
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-desc"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-header">
          <div className="confirm-title-row">
            <AlertTriangle size={18} className="confirm-warn-icon" />
            <h2 id="confirm-title" className="confirm-title">
              {confirmDialog.title}
            </h2>
          </div>
          <button type="button" className="song-info-close" onClick={closeConfirm} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <p id="confirm-desc" className="confirm-desc">
          {confirmDialog.message}
        </p>

        <div className="confirm-actions">
          <button type="button" className="secondary-btn" onClick={closeConfirm}>
            Cancel
          </button>
          <button
            type="button"
            className={confirmDialog.destructive ? 'danger-btn' : 'primary-btn'}
            onClick={() => {
              const fn = confirmDialog.onConfirm;
              closeConfirm();
              void fn();
            }}
          >
            {confirmDialog.confirmLabel ?? 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
