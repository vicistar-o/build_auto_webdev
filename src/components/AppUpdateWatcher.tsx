import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  applyPendingUpdateIfSafe,
  applyPendingUpdateNow,
  checkForAppUpdate,
  dismissPendingUpdate,
  subscribePendingUpdate,
  type PendingUpdateState,
} from '../lib/appUpdater';

export function AppUpdateWatcher() {
  const location = useLocation();
  const [pending, setPending] = useState<PendingUpdateState | null>(null);

  useEffect(() => subscribePendingUpdate(setPending), []);

  useEffect(() => {
    if (applyPendingUpdateIfSafe()) {
      return;
    }
    void checkForAppUpdate();
  }, [location.pathname, location.search]);

  if (!pending?.visible) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="app-update-toast"
      style={{
        position: 'fixed',
        left: '50%',
        bottom: 'max(16px, env(safe-area-inset-bottom))',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        width: 'min(calc(100vw - 24px), 400px)',
        backgroundColor: 'var(--funnel-card, #121722)',
        color: 'var(--funnel-text, #f8fafc)',
        border: '1px solid var(--funnel-border-strong, rgba(255, 255, 255, 0.16))',
        borderRadius: 'var(--radius-md, 14px)',
        padding: '12px 14px',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.42)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        fontFamily: 'var(--font-sans)',
      }}
    >
      <div style={{ minWidth: 0, flex: '1 1 auto' }}>
        <div
          style={{
            fontSize: '13.5px',
            fontWeight: 700,
            lineHeight: 1.3,
            color: 'var(--funnel-text, #f8fafc)',
          }}
        >
          App update ready
        </div>
        <div
          style={{
            fontSize: '12px',
            lineHeight: 1.4,
            color: 'var(--funnel-sub, #94a3b8)',
            marginTop: '2px',
          }}
        >
          We&apos;ll load the latest version once you finish here.
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
        <button
          type="button"
          onClick={() => applyPendingUpdateNow()}
          style={{
            backgroundColor: 'var(--emerald-main, #18a56f)',
            color: '#ffffff',
            border: 'none',
            borderRadius: 'var(--radius-sm, 10px)',
            fontSize: '12px',
            fontWeight: 700,
            padding: '7px 11px',
            whiteSpace: 'nowrap',
          }}
        >
          Update now
        </button>

        <button
          type="button"
          onClick={() => dismissPendingUpdate()}
          aria-label="Dismiss update notice"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--funnel-sub, #94a3b8)',
            fontSize: '16px',
            lineHeight: 1,
            fontWeight: 600,
            padding: '4px 6px',
            borderRadius: '8px',
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
