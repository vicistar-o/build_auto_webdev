import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import '@fontsource/jetbrains-mono/latin-800.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/animations.css';
import './styles/app.css';
import './styles/blueprint.css';
import { App } from './App';
import {
  attemptAndroidChromeBreakout,
  buildChromeIntentUrl,
  buildGenericAndroidBrowserIntentUrl,
} from './lib/metaBreakout';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const rootEl = document.getElementById('root');

if (attemptAndroidChromeBreakout()) {
  if (typeof document !== 'undefined') {
    document.documentElement.style.backgroundColor = '#f5faf7';
    if (document.body) {
      document.body.style.backgroundColor = '#f5faf7';
    }
  }

  if (rootEl) {
    const chromeIntentUrl = escapeHtmlAttr(buildChromeIntentUrl());
    const genericIntentUrl = escapeHtmlAttr(buildGenericAndroidBrowserIntentUrl());

    rootEl.innerHTML = `
      <div style="min-height: 100vh; min-height: 100dvh; width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px 16px; background-color: #f5faf7; color: #052617; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; box-sizing: border-box;">
        <div style="width: 100%; max-width: 390px; background: #ffffff; border: 1.5px solid #dcebe2; border-radius: 20px; padding: 28px 24px 24px; box-shadow: 0 18px 40px rgba(5, 38, 23, 0.08); text-align: center; box-sizing: border-box;">
          <div style="display: inline-flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: 22px;">
            <img src="/aliax-logo.svg" alt="Aliax" width="24" height="24" style="display: block; border-radius: 6px;" />
            <span style="font-size: 17px; font-weight: 800; letter-spacing: -0.02em; color: #052617;">aliax</span>
          </div>

          <div style="display: flex; justify-content: center; margin-bottom: 18px;">
            <div style="width: 40px; height: 40px; border-radius: 12px; border: 2.5px solid #dcebe2; border-top-color: #059669; border-right-color: #10b981; animation: aliax-iab-spin 0.9s linear infinite; box-sizing: border-box;"></div>
          </div>

          <h1 style="font-size: 20px; font-weight: 800; line-height: 1.25; margin: 0 0 8px 0; color: #052617; letter-spacing: -0.02em;">
            Opening in your browser...
          </h1>
          <p style="font-size: 13.5px; line-height: 1.55; margin: 0 0 22px 0; color: #476255;">
            Switching from Facebook to your browser for a faster, smoother experience.
          </p>

          <a href="${chromeIntentUrl}" style="display: block; width: 100%; background: linear-gradient(135deg, #059669, #047857); color: #ffffff; font-weight: 700; font-size: 14.5px; padding: 13px 18px; border-radius: 12px; text-decoration: none; box-shadow: 0 6px 16px rgba(5, 150, 105, 0.24); box-sizing: border-box; margin-bottom: 10px;">
            Open in Chrome &rarr;
          </a>

          <a href="${genericIntentUrl}" style="display: block; width: 100%; background: #f5faf7; color: #052617; border: 1.5px solid #dcebe2; font-weight: 600; font-size: 13.5px; padding: 11px 16px; border-radius: 12px; text-decoration: none; box-sizing: border-box;">
            Open in Default Browser
          </a>

          <div style="margin-top: 16px;">
            <button id="aliax-iab-stay-btn" type="button" style="opacity: 0; animation: aliax-iab-fade 0.35s ease 2.2s forwards; background: transparent; border: none; color: #5b7568; font-size: 12.5px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; padding: 6px 10px; cursor: pointer;">
              Continue here instead
            </button>
          </div>
        </div>
        <style>
          @keyframes aliax-iab-spin { to { transform: rotate(360deg); } }
          @keyframes aliax-iab-fade { from { opacity: 0; } to { opacity: 1; } }
        </style>
      </div>
    `;

    const stayBtn = document.getElementById('aliax-iab-stay-btn');
    if (stayBtn) {
      stayBtn.addEventListener('click', () => {
        try {
          sessionStorage.setItem('aliax_iab_stay', '1');
        } catch {
          /* noop */
        }
        window.location.reload();
      });
    }
  }
} else {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        regs.forEach((r) => r.unregister().catch(() => {}));
      })
      .catch(() => {});

    if (typeof caches !== 'undefined') {
      caches
        .keys()
        .then((names) => {
          names.forEach((n) => caches.delete(n).catch(() => {}));
        })
        .catch(() => {});
    }
  }

  window.addEventListener('vite:preloadError', (event) => {
    const reloadKey = `aliax_chunk_preload_reload_${window.location.pathname}`;
    try {
      const lastReload = Number(sessionStorage.getItem(reloadKey) || 0);
      const now = Date.now();
      if (now - lastReload > 10000) {
        sessionStorage.setItem(reloadKey, String(now));
        event.preventDefault();
        window.location.reload();
      }
    } catch {
      /* noop */
    }
  });

  if (rootEl) {
    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
}
