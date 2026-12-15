#!/usr/bin/env node
/**
 * Multi-Viewport Headless Chrome/Edge Blueprint & UI Screenshot Capture Script
 *
 * Captures crisp screenshots across compact mobile (360px), iPhone (390px),
 * tablet (768px), and desktop bento (1366px) with zero external npm dependencies.
 *
 * Usage:
 *   node scripts/capture-blueprints.mjs --session <SESSION_ID> [--url https://build.aliax.xyz] [--out .screenshots]
 *   node scripts/capture-blueprints.mjs --sessions <ID1>,<ID2> [--url http://localhost:5173] [--out .screenshots]
 *   node scripts/capture-blueprints.mjs --demo [--url https://build.aliax.xyz]
 *
 * Environment overrides:
 *   CHROME_PATH   Optional absolute path to chrome.exe / msedge.exe / chromium
 *   CDP_PORT      Optional local debugging port (default: 9231)
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_BASE_URL = 'https://build.aliax.xyz';
const DEFAULT_OUT_DIR = path.resolve(process.cwd(), '.screenshots');
const CDP_PORT = Number(process.env.CDP_PORT || 9231);

function findBrowserExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error(
      'Could not find Chrome or Edge. Set CHROME_PATH environment variable to your browser binary.'
    );
  }
  return found;
}

function parseArgs(argv) {
  const args = {
    url: DEFAULT_BASE_URL,
    outDir: DEFAULT_OUT_DIR,
    sessions: [],
    demo: false,
    projectType: 'website',
    samplePrompt:
      'A clinic and lab booking website called MediCare Awka where patients pick a doctor or lab test, choose a date and time, pay with Paystack or bank transfer, and get WhatsApp confirmation.',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--url' && argv[i + 1]) {
      args.url = argv[++i].replace(/\/+$/, '');
    } else if (token === '--out' && argv[i + 1]) {
      args.outDir = path.resolve(argv[++i]);
    } else if (token === '--session' && argv[i + 1]) {
      args.sessions.push(argv[++i]);
    } else if (token === '--sessions' && argv[i + 1]) {
      args.sessions.push(
        ...argv[++i]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );
    } else if (token === '--demo') {
      args.demo = true;
    } else if (token === '--type' && argv[i + 1]) {
      args.projectType = argv[++i];
    } else if (token === '--prompt' && argv[i + 1]) {
      args.samplePrompt = argv[++i];
    }
  }

  return args;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createDemoSession(baseUrl, projectType, samplePrompt) {
  console.log(`Creating fresh demo session on ${baseUrl} (${projectType})...`);
  const createRes = await fetch(`${baseUrl}/api/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectType, sectorHint: 'Automated Blueprint Verification' }),
  });
  if (!createRes.ok) {
    throw new Error(`POST /api/sessions failed (${createRes.status})`);
  }
  const created = await createRes.json();
  const sessionId = created.session.id;
  console.log(`Created session ${sessionId} (${created.session.referenceCode})`);

  const msgRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: samplePrompt }),
  });
  if (!msgRes.ok) {
    throw new Error(`POST /messages failed (${msgRes.status})`);
  }

  const prevRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/generate-preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ forceRegenerate: false }),
  });
  if (!prevRes.ok) {
    throw new Error(`POST /generate-preview failed (${prevRes.status})`);
  }
  const prevData = await prevRes.json();
  const bp = prevData.session.previewBlueprint;
  console.log(
    `Generated blueprint: "${bp?.brandName}" | archetype=${bp?.architecture?.archetype} | palette=${bp?.architecture?.palette} | fallback=${prevData.usedFallback}`
  );
  return sessionId;
}

async function waitForDebugger(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry until Chrome debugger opens
    }
    await sleep(250);
  }
  throw new Error(`Browser CDP debugger on port ${port} did not start in time.`);
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJS(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    return res?.result?.value;
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

async function setViewport(cdp, width, height, mobile = false, scale = 1) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: scale,
    mobile,
  });
}

async function captureFull(cdp, outDir, filename, clipHeightLimit = 2200) {
  await cdp.evalJS(`(() => {
    const dock = document.querySelector('.bpa-sticky-dock');
    if (dock) dock.style.position = 'static';
  })()`);
  await sleep(120);

  const metrics = await cdp.evalJS(`({
    w: document.documentElement.clientWidth,
    h: Math.min(${clipHeightLimit}, Math.max(document.documentElement.scrollHeight, window.innerHeight)),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
  })`);

  const { data } = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: {
      x: 0,
      y: 0,
      width: metrics.w,
      height: metrics.h,
      scale: 1,
    },
  });

  await cdp.evalJS(`(() => {
    const dock = document.querySelector('.bpa-sticky-dock');
    if (dock) dock.style.position = '';
  })()`);

  const outPath = path.join(outDir, filename);
  fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
  console.log(`SAVED ${filename} (${metrics.w}x${metrics.h}, overflowX=${metrics.overflowX})`);
}

async function loadSessionBlueprint(cdp, baseUrl, sessionId, width, height, mobile, scale) {
  await setViewport(cdp, width, height, mobile, scale);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await cdp.send('Page.navigate', { url: `${baseUrl}/` });
    await sleep(1200);
    await cdp.evalJS(`(() => {
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem('aliax_funnel_current_session_id', ${JSON.stringify(sessionId)});
      return true;
    })()`);
    await cdp.send('Page.reload', { ignoreCache: true });
    await sleep(1800);

    for (let i = 0; i < 45; i += 1) {
      const ready = await cdp.evalJS(`(() => {
        const root = document.getElementById('interactive-preview-canvas');
        const pill = document.querySelector('.bpa-wiring-pill');
        return Boolean(root && pill && pill.classList.contains('is-ready'));
      })()`);
      if (ready) {
        await sleep(500);
        return;
      }
      await sleep(300);
    }
  }
  throw new Error(`Timed out waiting for blueprint canvas to wire for session ${sessionId}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const browserExe = findBrowserExecutable();
  fs.mkdirSync(args.outDir, { recursive: true });

  const sessionIds = [...args.sessions];
  if (args.demo || sessionIds.length === 0) {
    const demoId = await createDemoSession(args.url, args.projectType, args.samplePrompt);
    sessionIds.push(demoId);
  }

  const userDataDir = path.join(args.outDir, '_browser_profile');
  fs.rmSync(userDataDir, { recursive: true, force: true });

  const browser = spawn(
    browserExe,
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--hide-scrollbars',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
    const wsUrl = await waitForDebugger(CDP_PORT);
    const cdp = new CDPClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    for (let idx = 0; idx < sessionIds.length; idx += 1) {
      const sid = sessionIds[idx];
      const prefix = sessionIds.length > 1 ? `s${idx + 1}_` : '';
      console.log(`\nCapturing multi-screen shots for session ${sid}...`);

      // 1. Desktop 1366x900
      await loadSessionBlueprint(cdp, args.url, sid, 1366, 900, false, 1);
      await captureFull(cdp, args.outDir, `${prefix}01_desktop_1366.png`, 1200);

      // 2. Tablet Portrait 768x1024
      await setViewport(cdp, 768, 1024, true, 1.5);
      await sleep(400);
      await captureFull(cdp, args.outDir, `${prefix}02_tablet_768.png`, 2000);

      // 3. Mobile 390x844 (Main System View)
      await setViewport(cdp, 390, 844, true, 2);
      await sleep(400);
      await captureFull(cdp, args.outDir, `${prefix}03_mobile_390_main.png`, 2200);

      // 4. Mobile 390x844 (Switch to Phone View + Feature Inspection Sheet)
      await cdp.evalJS(`(() => {
        const btns = Array.from(document.querySelectorAll('.bpa-switch-btn'));
        if (btns[1]) btns[1].click();
      })()`);
      await sleep(300);
      await cdp.evalJS(`(() => {
        const act = document.querySelector('.bpa-phone-mini-submit');
        if (act) act.click();
      })()`);
      await sleep(300);
      const vpShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      const sheetFile = `${prefix}04_mobile_390_phone_and_sheet.png`;
      fs.writeFileSync(path.join(args.outDir, sheetFile), Buffer.from(vpShot.data, 'base64'));
      console.log(`SAVED ${sheetFile} (viewport 390x844)`);

      // Reset sheet & switch back for 360px compact Android test
      await cdp.evalJS(`(() => {
        const keep = document.querySelector('.bpa-inspect-keep-btn');
        if (keep) keep.click();
        const btns = Array.from(document.querySelectorAll('.bpa-switch-btn'));
        if (btns[0]) btns[0].click();
      })()`);
      await sleep(250);

      // 5. Compact Mobile 360x800
      await setViewport(cdp, 360, 800, true, 2);
      await sleep(350);
      await captureFull(cdp, args.outDir, `${prefix}05_mobile_360.png`, 2200);
    }

    cdp.close();
    console.log(`\nDone! Screenshots saved to: ${args.outDir}`);
  } finally {
    browser.kill();
    await sleep(400);
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
