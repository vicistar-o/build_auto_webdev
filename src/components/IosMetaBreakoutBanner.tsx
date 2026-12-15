import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  buildCleanExternalUrl,
  buildIosSafariBreakoutUrl,
  shouldShowIosBreakoutBanner,
} from '../lib/metaBreakout';

const IOS_BANNER_DISMISSED_KEY = 'aliax_ios_iab_dismissed';

function readDismissedState(): boolean {
  try {
    return (
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(IOS_BANNER_DISMISSED_KEY) === '1'
    );
  } catch {
    return false;
  }
}

export function IosMetaBreakoutBanner() {
  const location = useLocation();
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissedState());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (dismissed || typeof window === 'undefined') {
    return null;
  }

  const isVisible = shouldShowIosBreakoutBanner(undefined, {
    hostname: window.location.hostname,
    pathname: location.pathname,
    search: location.search,
  });

  if (!isVisible) {
    return null;
  }

  const safariUrl = buildIosSafariBreakoutUrl();
  const cleanUrl = buildCleanExternalUrl();

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(IOS_BANNER_DISMISSED_KEY, '1');
    } catch {
      /* noop */
    }
  };

  const handleCopy = async () => {
    if (!cleanUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(cleanUrl);
      } else {
        const input = document.createElement('textarea');
        input.value = cleanUrl;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        input.remove();
      }
      setCopied(true);
    } catch {
      /* noop */
    }
  };

  return (
    <aside
      aria-label="Open in Safari"
      style={{
        position: 'relative',
        zIndex: 40,
        backgroundColor: '#f5faf7',
        borderBottom: '1px solid #dcebe2',
        padding: '8px 12px',
        fontFamily: 'var(--font-sans)',
      }}
    >
      <div
        style={{
          maxWidth: '980px',
          margin: '0 auto',
          backgroundColor: '#ffffff',
          border: '1px solid #dcebe2',
          borderRadius: '14px',
          padding: '8px 10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap',
          boxShadow: '0 4px 14px rgba(5, 38, 23, 0.06)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            minWidth: 0,
            flex: '1 1 220px',
          }}
        >
          <a
            href={safariUrl}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#052617',
              color: '#ffffff',
              fontSize: '12.5px',
              fontWeight: 700,
              padding: '6px 12px',
              borderRadius: '999px',
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Open in Safari
          </a>

          <button
            type="button"
            onClick={handleCopy}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: copied ? '#ecfdf5' : '#f5faf7',
              color: copied ? '#047857' : '#052617',
              border: `1px solid ${copied ? '#a7f3d0' : '#dcebe2'}`,
              fontSize: '12px',
              fontWeight: 600,
              padding: '6px 11px',
              borderRadius: '999px',
              whiteSpace: 'nowrap',
            }}
          >
            {copied ? 'Copied' : 'Copy Link'}
          </button>

          <span
            style={{
              fontSize: '11.5px',
              lineHeight: 1.35,
              color: '#476255',
              fontWeight: 500,
            }}
          >
            Or tap ⋯ at the top right → Open in Safari
          </span>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss Safari prompt"
          style={{
            background: 'transparent',
            border: 'none',
            color: '#5b7568',
            fontSize: '16px',
            lineHeight: 1,
            fontWeight: 700,
            padding: '4px 6px',
            borderRadius: '8px',
            flexShrink: 0,
          }}
        >
          ×
        </button>
      </div>
    </aside>
  );
}
