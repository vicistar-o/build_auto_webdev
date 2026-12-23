import { createExecutionContext, env, SELF, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../worker/index';
import { buildFallbackPreviewBlueprint } from '../worker/services/openrouter';
import { detectDomain, detectSubVariant, extractClientSignals } from '../worker/services/instantEngine';
import { getLocalizedStage4Pricing } from '../src/lib/stage4Pricing';
import type { AppEnv, ExtractedSpec } from '../worker/types';

function makeTestEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    ...(env as unknown as AppEnv),
    ADMIN_PASSCODE: 'aliax-admin-2026',
    KORAPAY_SECRET_KEY: 'sk_test_korapay_secret',
    KORAPAY_PUBLIC_KEY: 'pk_test_korapay_pub',
    OPENROUTER_API_KEY: 'sk-test-openrouter-mock',
    ...overrides,
  };
}

async function callWorker(
  path: string,
  init: ConstructorParameters<typeof Request>[1] = {},
  envOverrides: Partial<AppEnv> = {}
): Promise<Response> {
  const req = new Request(`https://aliax.test${path}`, init);
  const ctx = createExecutionContext();
  const res = await worker.fetch(req, makeTestEnv(envOverrides), ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

async function signKorapayDataHex(data: Record<string, unknown>, secretKey: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secretKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(JSON.stringify(data)));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function mockOpenRouterScopingJson(payload: Record<string, unknown>): Response {
  return new Response(
    JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify(payload),
          },
        },
      ],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

function mockOpenRouterHtml(html: string): Response {
  return new Response(
    JSON.stringify({
      choices: [
        {
          message: {
            content: html,
          },
        },
      ],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

describe('Aliax Funnel Worker + D1/R2 End-to-End API', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('responds healthy via SELF.fetch on /api/health', async () => {
    const res = await SELF.fetch('https://aliax.test/api/health');
    expect(res.status).toBe(200);
    const data = (await res.json()) as { ok: boolean; company: string; cac: string };
    expect(data.ok).toBe(true);
    expect(data.company).toBe('Aliax Services');
    expect(data.cac).toBe('BN 9763151');
  });

  it('creates and retrieves a scoping session, persists multi-turn messages, and enforces 2-preview cap', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'School CBT System' }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      session: { id: string; slug: string; projectType: string };
      messages: Array<{ role: string; content: string }>;
    };
    expect(created.session.id).toBeTruthy();
    expect(created.session.projectType).toBe('mobile_app');
    expect(created.messages).toHaveLength(3);
    expect(created.messages[0].role).toBe('user');
    expect(created.messages[0].content).toBe('I want to build a Mobile App');
    expect(created.messages[1].role).toBe('assistant');
    expect(created.messages[1].content).toBe('Okay');
    expect(created.messages[2].role).toBe('assistant');

    const sessionId = created.session.id;

    // Mock OpenRouter for scoping message + 2 front-preview generations
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.startsWith('https://openrouter.ai/')) {
        return mockOpenRouterScopingJson({
          replies: [
            'To confirm, you want an offline CBT app for Wrightsville Schools with score sync to Admin PC, correct?',
            'Will students test on school laptops, Android tablets, or both?',
          ],
          suggestedReplies: [],
          c: { idea: true, actions: true, access: true, name: true },
          extractedSpec: {
            businessName: 'Wrightsville Schools',
            projectTitle: 'Wrightsville Schools CBT',
            industry: 'Education & Offline CBT',
            coreSummary: 'Offline school CBT system with LAN sync and PIN activation.',
            targetUsers: '400 secondary students and subject teachers',
            platforms: 'Android & Windows Lab Desktop',
            keyModules: ['Offline CBT Runner', 'Teacher Excel Uploader', 'LAN Score Sync'],
            scopeAssuranceBadge: '15+ Core Subjects & Unlimited Bulk Upload Included',
            nigerianOperationalNotes: ['Runs cleanly during zero-internet exams'],
          },
        });
      }
      throw new Error(`Unexpected fetch URL in scoping test: ${url}`);
    });

    const msgRes = await callWorker(`/api/sessions/${sessionId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'We run Wrightsville Schools and need an offline CBT app for 400 students.',
      }),
    });
    expect(msgRes.status).toBe(200);
    const msgData = (await msgRes.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean; projectTitle: string };
      messages: Array<{ role: string; content: string }>;
      usedFallback: boolean;
    };
    expect(msgData.usedFallback).toBe(false);
    expect(msgData.session.readinessPercent).toBe(100);
    expect(msgData.session.isReadyForPreview).toBe(true);
    expect(msgData.session.projectTitle).toBe('Wrightsville Schools CBT');
    expect(msgData.messages).toHaveLength(6);

    // Reload persisted session via GET
    const reloadRes = await callWorker(`/api/sessions/${sessionId}`);
    expect(reloadRes.status).toBe(200);
    const reloaded = (await reloadRes.json()) as { messages: Array<{ role: string }> };
    expect(reloaded.messages).toHaveLength(6);

    // Switch fetch mock to return a compact structured PreviewBlueprint JSON object
    fetchSpy.mockImplementation(async () =>
      mockOpenRouterScopingJson({
        brandName: 'Wrightsville Schools CBT',
        tagline: 'Offline Lab & Past Questions Suite',
        accentColor: 'emerald',
        surfaceTheme: 'dark',
        statusBadge: 'Offline Ready',
        scopeGuarantee: '15+ Core Subjects & Unlimited Bulk Upload Included',
        heroMetric: { label: 'Question Bank', value: '12,400+', delta: 'WAEC · NECO · UTME' },
        quickStats: [
          { label: 'Mode', value: '100% Offline' },
          { label: 'Sync', value: 'Admin PC' },
        ],
        views: [
          {
            id: 'student',
            label: 'Student CBT',
            headline: 'Exam Halls',
            description: 'Timed offline exams on school laptops and tablets.',
            items: [
              { title: 'Start Offline CBT Test', subtitle: 'WAEC & NECO timed mode', badge: '15 Subjects', actionLabel: 'Start' },
            ],
          },
          {
            id: 'teacher',
            label: 'Teacher Desk',
            headline: 'Exam Uploader',
            description: 'Import term tests and gather lab scores locally.',
            items: [
              { title: 'Bulk Exam Uploader', subtitle: 'Import Word or Excel paper', badge: 'Excel', actionLabel: 'Upload' },
            ],
          },
          {
            id: 'pins',
            label: 'PIN & Sync',
            headline: 'Student Access',
            description: 'Generate scratch cards and verify activations.',
            items: [
              { title: 'Generate Scratch PINs', subtitle: 'Batch print hall access codes', badge: 'Offline', actionLabel: 'Issue' },
            ],
          },
        ],
        primaryActionLabel: 'Unlock Full Wrightsville Schools CBT System',
      })
    );

    // 1st preview generation
    const prev1 = await callWorker(`/api/sessions/${sessionId}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    expect(prev1.status).toBe(200);
    const prev1Json = (await prev1.json()) as {
      session: {
        previewGenerationCount: number;
        previewHtml: string;
        previewBlueprint: { __type: string; brandName: string; views: unknown[] } | null;
      };
      usedFallback: boolean;
    };
    expect(prev1Json.usedFallback).toBe(false);
    expect(prev1Json.session.previewGenerationCount).toBe(1);
    expect(prev1Json.session.previewHtml).toBe('');
    expect(prev1Json.session.previewBlueprint?.__type).toBe('aliax_preview_blueprint_v1');
    expect(prev1Json.session.previewBlueprint?.brandName).toBe('Wrightsville Schools CBT');
    expect(prev1Json.session.previewBlueprint?.views).toHaveLength(3);

    // 2nd preview generation (forceRegenerate)
    const prev2 = await callWorker(`/api/sessions/${sessionId}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: true }),
    });
    expect(prev2.status).toBe(200);
    const prev2Json = (await prev2.json()) as {
      session: { previewGenerationCount: number };
    };
    expect(prev2Json.session.previewGenerationCount).toBe(2);

    // 3rd attempt must hit the 2-preview cap
    const prev3 = await callWorker(`/api/sessions/${sessionId}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: true }),
    });
    expect(prev3.status).toBe(200);
    const prev3Json = (await prev3.json()) as { rateLimited?: boolean };
    expect(prev3Json.rateLimited).toBe(true);
  });

  it('captures Step 3 contact lead immediately, logs exit inquiries, and handles Korapay webhook + tamper rejection', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: 'Clinic Portal' }),
    });
    const created = (await createRes.json()) as { session: { id: string; referenceCode: string } };
    const sessionId = created.session.id;

    // Step 1-3B funnel patch
    const patchRes = await callWorker(`/api/sessions/${sessionId}/funnel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownershipMode: 'full_ownership',
        projectTitle: 'Wrightsville Schools CBT',
        ownerName: 'Oladoja Abiola Raphael',
        notifMethod: 'whatsapp',
        notifContact: '07019437040',
        notifDisplay: '+234 701 943 7040',
        contactCaptured: true,
        funnelStep: '3C',
        maxVisitedStep: '3C',
      }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as {
      session: {
        contactCaptured: boolean;
        notifContact: string;
        ownerName: string;
      };
    };
    expect(patched.session.contactCaptured).toBe(true);
    expect(patched.session.notifContact).toBe('2347019437040');
    expect(patched.session.ownerName).toBe('Oladoja Abiola Raphael');

    // Unauthenticated exit-intent "Having issues?" inquiry
    const inquiryRes = await callWorker('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        fromStep: '4B',
        whatsappContact: '08038601217',
        question: 'Can we start with bank transfer and upload the school teller?',
      }),
    });
    expect(inquiryRes.status).toBe(201);
    const inquiryData = (await inquiryRes.json()) as { priceSeen: number; status: string };
    expect(inquiryData.priceSeen).toBe(5000);
    expect(inquiryData.status).toBe('open');

    // Initialize payment
    const initRes = await callWorker('/api/payments/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, channel: 'bank_transfer' }),
    });
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as { reference: string; amountNgn: number };
    expect(initJson.amountNgn).toBe(5000);

    const webhookData = {
      payment_reference: initJson.reference,
      amount: 5000,
      currency: 'NGN',
      payment_method: 'bank_transfer',
    };
    const webhookBody = { event: 'charge.success', data: webhookData };

    // Tampered signature must fail with 401
    const badSigRes = await callWorker('/api/webhooks/korapay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-korapay-signature': '0000deadbeef',
      },
      body: JSON.stringify(webhookBody),
    });
    expect(badSigRes.status).toBe(401);

    // Valid HMAC signature marks paid idempotently
    const validSig = await signKorapayDataHex(webhookData, 'sk_test_korapay_secret');
    const goodSigRes = await callWorker('/api/webhooks/korapay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-korapay-signature': validSig,
      },
      body: JSON.stringify(webhookBody),
    });
    expect(goodSigRes.status).toBe(200);

    // Replay same valid webhook to verify idempotency
    const replayRes = await callWorker('/api/webhooks/korapay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-korapay-signature': validSig,
      },
      body: JSON.stringify(webhookBody),
    });
    expect(replayRes.status).toBe(200);

    // Check admin overview sees captured lead, inquiry, and paid session
    const overviewRes = await callWorker('/api/admin/overview', {
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as {
      metrics: { contactsCaptured: number; paidCount: number; revenueNgn: number; exitInquiriesCount: number };
      sessions: Array<{ id: string; paymentStatus: string }>;
      inquiries: Array<{ question: string }>;
    };
    expect(overview.metrics.contactsCaptured).toBeGreaterThanOrEqual(1);
    expect(overview.metrics.paidCount).toBeGreaterThanOrEqual(1);
    expect(overview.metrics.revenueNgn).toBeGreaterThanOrEqual(5000);
    expect(overview.inquiries.some((i) => i.question.includes('school teller'))).toBe(true);
    const paidRow = overview.sessions.find((s) => s.id === sessionId);
    expect(paidRow?.paymentStatus).toBe('paid');
  });

  it('sanitizes Korapay init metadata, rejects underpaid webhooks, logs charge.failed, and verifies live charges server-side', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'Hardware Retail' }),
    });
    const created = (await createRes.json()) as { session: { id: string } };
    const sessionId = created.session.id;

    await callWorker(`/api/sessions/${sessionId}/funnel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerName: 'Chidi & Sons (Ltd)!',
        projectTitle: 'Chidi Inventory App',
        notifMethod: 'whatsapp',
        notifContact: '08038601217',
        contactCaptured: true,
        funnelStep: 'final_commitment',
      }),
    });

    const initRes = await callWorker('/api/payments/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, channel: 'bank_transfer' }),
    });
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as {
      reference: string;
      customerName: string;
      narration: string;
      notificationUrl?: string;
    };
    expect(initJson.customerName).toBe('Chidi Sons Ltd');
    expect(initJson.narration).not.toMatch(/[!#$%&()*:;<=>?\]^[{|}~]/);
    expect(initJson.notificationUrl).toBe('https://aliax.test/api/webhooks/korapay');

    // Underpaid charge.success webhook must not mark session paid
    const underpaidData = {
      payment_reference: initJson.reference,
      amount: 5000,
      currency: 'NGN',
      status: 'success',
      transaction_status: 'underpaid',
      payment_method: 'bank_transfer',
    };
    const underpaidSig = await signKorapayDataHex(underpaidData, 'sk_test_korapay_secret');
    const underpaidRes = await callWorker('/api/webhooks/korapay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-korapay-signature': underpaidSig,
      },
      body: JSON.stringify({ event: 'charge.success', data: underpaidData }),
    });
    expect(underpaidRes.status).toBe(200);

    // charge.failed updates transaction cleanly without marking session paid
    const failedData = {
      payment_reference: initJson.reference,
      amount: 5000,
      currency: 'NGN',
      status: 'failed',
    };
    const failedSig = await signKorapayDataHex(failedData, 'sk_test_korapay_secret');
    const failedRes = await callWorker('/api/webhooks/korapay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-korapay-signature': failedSig,
      },
      body: JSON.stringify({ event: 'charge.failed', data: failedData }),
    });
    expect(failedRes.status).toBe(200);

    const checkUnpaid = (await (await callWorker(`/api/sessions/${sessionId}`)).json()) as {
      session: { paymentStatus: string };
    };
    expect(checkUnpaid.session.paymentStatus).toBe('unpaid');

    // Server verification against Korapay charge query endpoint marks paid
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (input) => {
      const targetUrl = typeof input === 'string' ? input : input.url;
      expect(targetUrl).toBe(
        `https://api.korapay.com/merchant/api/v1/charges/${encodeURIComponent(initJson.reference)}`
      );
      return new Response(
        JSON.stringify({
          status: true,
          message: 'Charge retrieved successfully',
          data: {
            reference: initJson.reference,
            status: 'success',
            transaction_status: 'success',
            currency: 'NGN',
            amount: 5000,
            payment_method: 'bank_transfer',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const verifyRes = await callWorker('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, reference: initJson.reference }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyJson = (await verifyRes.json()) as {
      verified: boolean;
      session: { paymentStatus: string; paymentChannel: string };
    };
    expect(verifyJson.verified).toBe(true);
    expect(verifyJson.session.paymentStatus).toBe('paid');
    expect(verifyJson.session.paymentChannel).toBe('bank_transfer');
  });

  it('stores receipt proof in R2 with ownership protection and powers admin config, custom audio, and Stage-1 prototype publishing', async () => {
    // Reject wrong admin passcode
    const unauthAdmin = await callWorker('/api/admin/overview', {
      headers: { 'x-admin-passcode': 'wrong-passcode' },
    });
    expect(unauthAdmin.status).toBe(401);

    // Create a session for proof upload + stage1 generation
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'both', sectorHint: 'Logistics Fleet App' }),
    });
    const created = (await createRes.json()) as { session: { id: string; slug: string } };
    const sessionId = created.session.id;

    // Upload proof PNG to R2
    const form = new FormData();
    form.set('sessionId', sessionId);
    form.set('proof', new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'teller.png', { type: 'image/png' }));

    const uploadRes = await callWorker('/api/payments/upload-proof', {
      method: 'POST',
      body: form,
    });
    expect(uploadRes.status).toBe(200);
    const uploadJson = (await uploadRes.json()) as {
      uploaded: boolean;
      session: { paymentStatus: string; proofUrl: string };
    };
    expect(uploadJson.uploaded).toBe(true);
    expect(uploadJson.session.paymentStatus).toBe('proof_uploaded');
    expect(uploadJson.session.proofUrl).toMatch(/^\/api\/media\/proofs\//);

    // Proof endpoint blocks unauthenticated fetch, permits session_id & admin passcode
    const mediaPath = uploadJson.session.proofUrl;
    const unauthProof = await callWorker(mediaPath);
    expect(unauthProof.status).toBe(401);

    const ownerProof = await callWorker(`${mediaPath}?session_id=${encodeURIComponent(sessionId)}`);
    expect(ownerProof.status).toBe(200);

    const adminProof = await callWorker(mediaPath, {
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(adminProof.status).toBe(200);

    // Admin updates config
    const cfgRes = await callWorker('/api/admin/config', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': 'aliax-admin-2026',
      },
      body: JSON.stringify({
        commitment_fee: 5000,
        admin_whatsapp: '2347081912104',
      }),
    });
    expect(cfgRes.status).toBe(200);

    // Admin uploads custom CTA audio to R2
    const audioForm = new FormData();
    audioForm.set('audio', new File([new Uint8Array([73, 68, 51, 3, 0])], 'briefing.mp3', { type: 'audio/mpeg' }));
    const audioUploadRes = await callWorker('/api/admin/upload-audio', {
      method: 'POST',
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
      body: audioForm,
    });
    expect(audioUploadRes.status).toBe(200);
    const audioJson = (await audioUploadRes.json()) as { audioUrl: string };
    expect(audioJson.audioUrl).toMatch(/^\/api\/media\/audio\/custom-cta-.*\.mp3$/);

    const streamedAudio = await callWorker(audioJson.audioUrl);
    expect(streamedAudio.status).toBe(200);

    // Admin generates & publishes Stage-1 working prototype (mocked OpenRouter HTML > 800 bytes)
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockOpenRouterHtml(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Stage 1 Working System</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }
    .tab { padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer; }
  </style>
</head>
<body>
  <header>
    <h1>Prepared for Valued Client — Stage-1 Interactive Build</h1>
    <nav>
      <button class="tab" type="button">Overview</button>
      <button class="tab" type="button">Workflow</button>
      <button class="tab" type="button">Ledger</button>
    </nav>
  </header>
  <main data-screen="dashboard">
    <p>Interactive Working Stage-1 App ready for live stakeholder testing in browser.</p>
  </main>
</body>
</html>`)
    );

    const stage1GenRes = await callWorker(`/api/admin/sessions/${sessionId}/generate-stage1`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': 'aliax-admin-2026',
      },
      body: JSON.stringify({ engineerNotes: 'Include offline dispatch ledger and driver check-in.' }),
    });
    expect(stage1GenRes.status).toBe(200);
    const stage1Gen = (await stage1GenRes.json()) as {
      session: { slug: string; stage1Published: boolean };
      stage1PrototypeHtml: string;
      usedFallback: boolean;
    };
    expect(stage1Gen.usedFallback).toBe(false);
    expect(stage1Gen.session.stage1Published).toBe(true);
    expect(stage1Gen.stage1PrototypeHtml).toContain('Interactive Working Stage-1 App');

    // Client-facing GET /api/stage1/:slug returns the published prototype
    const publicStage1 = await callWorker(`/api/stage1/${encodeURIComponent(stage1Gen.session.slug)}`);
    expect(publicStage1.status).toBe(200);
    const stage1Json = (await publicStage1.json()) as {
      session: { stage1Html: string; stage1Published: boolean };
    };
    expect(stage1Json.session.stage1Published).toBe(true);
    expect(stage1Json.session.stage1Html).toContain('Interactive Working Stage-1 App');
  });

  it('builds distinct light architectural blueprints across all 4 project archetypes', () => {
    const baseSpec: ExtractedSpec = {
      businessName: '',
      projectTitle: '',
      industry: '',
      coreSummary: '',
      targetUsers: 'Customers & Admin',
      platforms: 'Mobile & Web',
      keyModules: [],
      scopeAssuranceBadge: 'Full Custom Modules & Admin Controls Included',
      nigerianOperationalNotes: [],
    };

    const cbt = buildFallbackPreviewBlueprint(
      { ...baseSpec, businessName: 'Wrightsville CBT', industry: 'School CBT Exams' },
      'both'
    );
    expect(cbt.surfaceTheme).toBe('light');
    expect(cbt.architecture?.archetype).toBe('workspace_portal');
    expect(cbt.architecture?.palette).toBe('navy_gold');
    expect(cbt.architecture?.pillars).toHaveLength(3);
    expect(cbt.architecture?.tiles).toHaveLength(4);
    expect(cbt.architecture?.systemCards).toHaveLength(3);

    const market = buildFallbackPreviewBlueprint(
      { ...baseSpec, businessName: 'KanoMart', industry: 'Online Marketplace Store' },
      'both'
    );
    expect(market.architecture?.archetype).toBe('marketplace_store');
    expect(market.architecture?.palette).toBe('orange_charcoal');
    expect(market.architecture?.systemCards.some((c) => c.kind === 'approve_reject')).toBe(true);

    const dispatch = buildFallbackPreviewBlueprint(
      { ...baseSpec, businessName: 'SwiftDrop Logistics', industry: 'Dispatch & Delivery App' },
      'mobile_app'
    );
    expect(dispatch.architecture?.archetype).toBe('mobile_app_suite');
    expect(dispatch.architecture?.palette).toBe('royal_amber');

    const consult = buildFallbackPreviewBlueprint(
      { ...baseSpec, businessName: 'Clarity Consult', industry: 'Consultation Booking' },
      'website'
    );
    expect(consult.architecture?.archetype).toBe('service_booking');
    expect(consult.architecture?.palette).toBe('forest_emerald');
    expect(consult.primaryActionLabel).toBe('Proceed to Development');
  });

  it('fails over silently on OpenRouter 402 out-of-credits and respects No payment needed + working name', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: 'Church Portal' }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { session: { id: string } };
    const sid = created.session.id;

    // Simulate OpenRouter out-of-credits (HTTP 402) on every AI call
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.startsWith('https://openrouter.ai/')) {
        return new Response(JSON.stringify({ error: { message: 'Insufficient credits' } }), {
          status: 402,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    // Turn 1: Church website in Enugu
    const t1 = await callWorker(`/api/sessions/${sid}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'A church community website in Enugu where members view sermons and register for events.',
      }),
    });
    expect(t1.status).toBe(200);
    const d1 = (await t1.json()) as { usedFallback: boolean; session: { readinessPercent: number } };
    expect(d1.usedFallback).toBe(true);
    expect(d1.session.readinessPercent).toBe(45);

    // Turn 2: Device choice — MUST NOT become businessName!
    const t2 = await callWorker(`/api/sessions/${sid}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Phones & laptops' }),
    });
    expect(t2.status).toBe(200);
    const d2 = (await t2.json()) as { session: { extractedSpec: { businessName: string } } };
    expect(d2.session.extractedSpec.businessName).toBe('');

    // Turn 3: No payment needed
    const t3 = await callWorker(`/api/sessions/${sid}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'No payment needed' }),
    });
    expect(t3.status).toBe(200);

    // Turn 4: Decline name -> should get clean working name (NOT "Aliax Project Demo")
    const t4 = await callWorker(`/api/sessions/${sid}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: "I don't have a name yet" }),
    });
    expect(t4.status).toBe(200);
    const d4 = (await t4.json()) as {
      session: { isReadyForPreview: boolean; extractedSpec: { businessName: string } };
    };
    expect(d4.session.isReadyForPreview).toBe(true);
    expect(d4.session.extractedSpec.businessName).toBe('GraceHub Connect');

    // Generate Blueprint while OpenRouter is still 402
    const prevRes = await callWorker(`/api/sessions/${sid}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    expect(prevRes.status).toBe(200);
    const prevData = (await prevRes.json()) as {
      usedFallback: boolean;
      session: {
        previewBlueprint: {
          brandName: string;
          architecture?: {
            heroHeadline: string;
            systemCards: Array<{ title: string; items: string[] }>;
          };
        };
      };
    };
    expect(prevData.usedFallback).toBe(true);
    expect(prevData.session.previewBlueprint.brandName).toBe('GraceHub Connect');
    expect(prevData.session.previewBlueprint.architecture?.heroHeadline).toContain('Enugu');
    const serializedCards = JSON.stringify(prevData.session.previewBlueprint.architecture?.systemCards || []);
    expect(serializedCards).not.toMatch(/Paystack/i);
    expect(serializedCards).toContain('USER ACCESS & ACCOUNTS');
  });

  it('supports Admin Instant Engine Only (0-AI) mode with zero OpenRouter network calls', async () => {
    // Enable instant_only mode via Admin API
    const cfgRes = await callWorker('/api/admin/config', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': 'aliax-admin-2026',
      },
      body: JSON.stringify({ ai_mode: 'instant_only' }),
    });
    expect(cfgRes.status).toBe(200);
    const cfgJson = (await cfgRes.json()) as { config: { ai_mode: string } };
    expect(cfgJson.config.ai_mode).toBe('instant_only');

    try {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = typeof input === 'string' ? input : input.url;
        throw new Error(`OpenRouter should NOT be called in instant_only mode, got: ${url}`);
      });

      const createRes = await callWorker('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'Dispatch App' }),
      });
      const { session } = (await createRes.json()) as { session: { id: string } };

      // Power-user Turn 1 provides idea + name + city + device + payment in one shot
      const t1 = await callWorker(`/api/sessions/${session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: 'I need a dispatch delivery app called OgaDrop for Lagos riders, phones only and customers pay by bank transfer',
        }),
      });
      expect(t1.status).toBe(200);
      const d1 = (await t1.json()) as {
        session: { isReadyForPreview: boolean; extractedSpec: { businessName: string } };
      };
      expect(d1.session.isReadyForPreview).toBe(true);
      expect(d1.session.extractedSpec.businessName).toBe('OgaDrop');

      const prevRes = await callWorker(`/api/sessions/${session.id}/generate-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRegenerate: false }),
      });
      expect(prevRes.status).toBe(200);
      const prevData = (await prevRes.json()) as {
        session: {
          previewBlueprint: {
            brandName: string;
            architecture?: { archetype: string; systemCards: Array<{ title: string; items: string[] }> };
          };
        };
      };
      expect(prevData.session.previewBlueprint.brandName).toBe('OgaDrop');
      expect(prevData.session.previewBlueprint.architecture?.archetype).toBe('mobile_app_suite');
      expect(JSON.stringify(prevData.session.previewBlueprint)).not.toMatch(/Paystack/i);

      // In instant_only (fallback) mode, forceRegenerate must NOT redo the blueprint
      const redoInFallback = await callWorker(`/api/sessions/${session.id}/generate-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRegenerate: true }),
      });
      expect(redoInFallback.status).toBe(200);
      const redoJson = (await redoInFallback.json()) as { reusedExisting?: boolean };
      expect(redoJson.reusedExisting).toBe(true);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      await callWorker('/api/admin/config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-passcode': 'aliax-admin-2026',
        },
        body: JSON.stringify({ ai_mode: 'hybrid' }),
      });
    }
  });

  it('applies color changes and incremental context on live AI blueprint update', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'Ferry' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let capturedUpdatePrompt = '';
    let bpCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.startsWith('https://openrouter.ai/')) {
        const body = JSON.parse(String(init?.body || '{}')) as {
          messages?: Array<{ role: string; content: string }>;
        };
        const userText = body.messages?.[body.messages.length - 1]?.content || '';
        const sysText = body.messages?.[0]?.content || '';

        if (sysText.includes('customizing wireframe copy')) {
          bpCalls += 1;
          if (bpCalls === 2) {
            capturedUpdatePrompt = userText;
          }
          const payload =
            bpCalls === 1
              ? {
                  pal: 'crimson_slate',
                  sub: 'LAGOS FERRY',
                  hero: 'Book Your Boat Seat Fast',
                  tags: ['Ferry', 'Lagos', 'Live'],
                  sec: 'Routes',
                  tabs: ['Book', 'Track', 'Trips'],
                  cta: 'Book Seat',
                  tiles: [
                    { t: 'VI to Ikorodu', s: 'Fast boat crossing', p: '₦1,500', b: 'FAST', i: 'truck', a: 'Book' },
                    { t: 'CMS Express', s: 'Morning commuter boat', p: '₦1,200', b: 'OPEN', i: 'bolt', a: 'Book' },
                    { t: 'Live Jetty Map', s: 'Track boat departures', p: 'Live', b: 'GPS', i: 'globe', a: 'Track' },
                    { t: 'Pass Wallet', s: 'Saved ferry passes', p: 'Ready', b: 'PASS', i: 'wallet', a: 'Open' },
                  ],
                  mh: 'LagFerry Pass',
                  rows: [
                    { l: 'Next Departure', v: '10:00 AM' },
                    { l: 'Route', v: 'VI to Ikorodu' },
                    { l: 'Travel Time', v: '35 Mins' },
                    { l: 'Status', v: 'On Time' },
                  ],
                }
              : {
                  pal: 'forest_emerald',
                  sub: 'LAGOS FERRY VIP',
                  hero: 'Book Standard or VIP Ferry Cabins Fast',
                  tags: ['Green Theme', 'VIP Cabin', 'Lagos'],
                  sec: 'Routes & Cabins',
                  tabs: ['Standard', 'VIP Cabin', 'Track'],
                  cta: 'Book Ferry',
                  tiles: [
                    { t: 'VIP Private Cabin', s: 'Air-conditioned private lounge', p: '₦8,500', b: 'VIP', i: 'shield', a: 'Book' },
                    { t: 'VI to Ikorodu', s: 'Fast boat crossing', p: '₦1,500', b: 'FAST', i: 'truck', a: 'Book' },
                    { t: 'Live Jetty Map', s: 'Track boat departures', p: 'Live', b: 'GPS', i: 'globe', a: 'Track' },
                    { t: 'Pass Wallet', s: 'Saved ferry passes', p: 'Ready', b: 'PASS', i: 'wallet', a: 'Open' },
                  ],
                  mh: 'VIP Boarding Pass',
                  rows: [
                    { l: 'Cabin Tier', v: 'VIP Lounge' },
                    { l: 'Route', v: 'VI to Ikorodu' },
                    { l: 'Departure', v: '10:00 AM' },
                    { l: 'Status', v: 'Confirmed' },
                  ],
                };
          return new Response(
            JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Scoping Turn 1
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    r: ['Got it, a boat ferry booking app.', 'Phones only or laptops too?'],
                    q: ['Phones only', 'Phones & laptops'],
                    c: { idea: true, actions: false, access: false, name: false },
                    n: 'LagFerry Express',
                    s: 'Boat ferry booking app between VI and Ikorodu',
                    m: ['Seat Booking', 'Live Jetty Tracker'],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Private boat ferry app called LagFerry Express in Lagos, phones only, pay online' }),
    });

    const bp1 = await callWorker(`/api/sessions/${session.id}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    const bp1Data = (await bp1.json()) as {
      session: { previewBlueprint: { architecture?: { palette: string } } };
    };
    expect(bp1Data.session.previewBlueprint.architecture?.palette).toBe('crimson_slate');

    // User clicks Back from Blueprint and requests color change + new VIP cabin feature
    await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: "I don't like red and black, change the color to green and add VIP cabin booking" }),
    });

    const bp2 = await callWorker(`/api/sessions/${session.id}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: true }),
    });
    const bp2Data = (await bp2.json()) as {
      session: {
        previewBlueprint: {
          architecture?: { palette: string; tiles: Array<{ title: string }> };
        };
      };
    };
    expect(capturedUpdatePrompt).toContain('current: pal=crimson_slate');
    expect(capturedUpdatePrompt).toContain('client_change: I don\'t like red and black, change the color to green and add VIP cabin booking');
    expect(bp2Data.session.previewBlueprint.architecture?.palette).toBe('forest_emerald');
    expect(bp2Data.session.previewBlueprint.architecture?.tiles[0]?.title).toBe('VIP Private Cabin');
  });

  it('captures Cloudflare visitor geo and adapts market disambiguation, currency, and Stripe vs Paystack cleanly', async () => {
    // Enable instant_only so we deterministically verify Turn 2 market disambiguation + UK £/Stripe blueprint
    await callWorker('/api/admin/config', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': 'aliax-admin-2026',
      },
      body: JSON.stringify({ ai_mode: 'instant_only' }),
    });

    try {
      const createUk = await callWorker('/api/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'cf-ipcountry': 'GB',
        },
        body: JSON.stringify({ projectType: 'website', sectorHint: 'Food' }),
      });
      expect(createUk.status).toBe(201);
      const ukSession = (await createUk.json()) as {
        session: { id: string; visitorCountry: string };
      };
      expect(ukSession.session.visitorCountry).toBe('GB');

      // Turn 1: UK visitor doesn't mention a city/country yet
      await callWorker(`/api/sessions/${ukSession.session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'I want an online catering and food ordering website' }),
      });

      // Turn 2: Picks device -> non-NG visitor gets 1 crisp market disambiguation question (no extra turn!)
      const ukT2 = await callWorker(`/api/sessions/${ukSession.session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'Phones & laptops' }),
      });
      const ukT2Data = (await ukT2.json()) as {
        messages: Array<{ role: string; content: string; suggestedReplies: string[] }>;
      };
      const lastMsg = ukT2Data.messages[ukT2Data.messages.length - 1];
      expect(lastMsg.suggestedReplies).toEqual(['Local (UK · £)', 'Nigeria (₦)', 'International ($)']);

      // Turn 3: Picks Local (UK · £)
      await callWorker(`/api/sessions/${ukSession.session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'Local (UK · £)' }),
      });

      // Turn 4: Gives brand name -> ready!
      await callWorker(`/api/sessions/${ukSession.session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'Thames Spice Kitchen' }),
      });

      const ukBpRes = await callWorker(`/api/sessions/${ukSession.session.id}/generate-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRegenerate: false }),
      });
      const ukBp = (await ukBpRes.json()) as {
        session: {
          previewBlueprint: {
            architecture?: {
              tiles: Array<{ priceOrMeta?: string }>;
              systemCards: Array<{ title: string; items: string[] }>;
            };
          };
        };
      };
      const serialized = JSON.stringify(ukBp.session.previewBlueprint);
      expect(serialized).toContain('£');
      expect(serialized).toContain('STRIPE & CARD CHECKOUT');
      expect(serialized).not.toContain('₦');
    } finally {
      await callWorker('/api/admin/config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-passcode': 'aliax-admin-2026',
        },
        body: JSON.stringify({ ai_mode: 'hybrid' }),
      });
    }
  });

  it('keeps Turns 1-4 on pure live AI, strips Turn 1 chips, and preserves AI spec on zero-cost post-ready fast_path', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'Church' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let aiScopingCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.startsWith('https://openrouter.ai/')) {
        aiScopingCalls += 1;
        if (aiScopingCalls === 1) {
          return mockOpenRouterScopingJson({
            r: [
              'A mobile app for church members to access sermons and updates.',
              'Should members also submit prayer requests or give offerings inside the app, and who approves posts?',
            ],
            q: ['Phones only', 'Phones & laptops'], // Must be stripped on Turn 1!
            c: { idea: true, actions: false, access: false, name: false },
            n: 'ChurchConnect', // Hallucinated early name — must be ignored because user never typed it!
            s: 'Church mobile app for sermons and member updates.',
            m: ['Sermon Library', 'Church Announcements'],
          });
        }
        if (aiScopingCalls === 2) {
          return mockOpenRouterScopingJson({
            r: [
              'Admin approval keeps announcements and sermon uploads controlled by your media desk.',
              'How should members give offerings or seed inside the app?',
            ],
            q: ['Pay online', 'Bank transfer', 'No payment needed'],
            c: { idea: true, actions: true, access: false, name: false },
            n: '',
            s: 'Church mobile app with media-desk approved sermons, prayer requests, and member announcements.',
            m: ['Sermon Library', 'Prayer Request Desk', 'Media Admin Approval'],
          });
        }
        if (aiScopingCalls === 3) {
          return mockOpenRouterScopingJson({
            r: ['What name should appear on this mobile app?'],
            q: ["I don't have a name yet"],
            c: { idea: true, actions: true, access: true, name: false },
            n: '',
            s: 'Church mobile app with media-desk approved sermons, prayer requests, and online Paystack giving.',
            m: ['Sermon Library', 'Prayer Request Desk', 'Media Admin Approval', 'Online Giving'],
          });
        }
        return mockOpenRouterScopingJson({
          r: ['Brief recorded for Power House Church.', 'Open your preview below to see how it comes together.'],
          q: [],
          c: { idea: true, actions: true, access: true, name: true },
          n: 'Power House Church',
          ind: 'Church & Community',
          plt: 'Android & iOS Phones',
          s: 'Church mobile app with media-desk approved sermons, prayer requests, and online Paystack giving.',
          m: ['Sermon Library', 'Prayer Request Desk', 'Media Admin Approval', 'Online Giving'],
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    // Turn 1: Live AI (must strip Turn 1 chips for sunk-cost effort!)
    const t1 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'a mobile app for my church' }),
    });
    const t1Json = (await t1.json()) as {
      session: { extractedSpec: { businessName: string } };
      messages: Array<{ role: string; content: string; suggestedReplies: string[] }>;
      engineSource?: string;
    };
    expect(t1Json.engineSource).toBe('openrouter');
    expect(t1Json.session.extractedSpec.businessName).toBe('');
    expect(t1Json.messages[t1Json.messages.length - 1].suggestedReplies).toEqual([]);

    // Turn 2: Typed operational answer hits live AI
    const t2 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Yes, members submit prayer requests and our media pastor approves posts.' }),
    });
    const t2Json = (await t2.json()) as {
      messages: Array<{ role: string; content: string; suggestedReplies: string[] }>;
      engineSource?: string;
    };
    expect(t2Json.engineSource).toBe('openrouter');
    expect(t2Json.messages[t2Json.messages.length - 1].suggestedReplies).toEqual([
      'Pay online',
      'Bank transfer',
      'No payment needed',
    ]);

    // Turn 3: Even tapping "Pay online" reaches live AI so it updates spec & asks name naturally
    const t3 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Pay online' }),
    });
    const t3Json = (await t3.json()) as { engineSource?: string };
    expect(t3Json.engineSource).toBe('openrouter');
    expect(aiScopingCalls).toBe(3);

    // Turn 4: Answering the naming question ALSO runs on live AI (pure AI-first contract)
    const t4 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Power House Church' }),
    });
    const t4Json = (await t4.json()) as {
      session: {
        isReadyForPreview: boolean;
        extractedSpec: { businessName: string; coreSummary: string; keyModules: string[] };
      };
      usedFallback: boolean;
      engineSource?: string;
    };
    expect(aiScopingCalls).toBe(4);
    expect(t4Json.usedFallback).toBe(false);
    expect(t4Json.engineSource).toBe('openrouter');
    expect(t4Json.session.isReadyForPreview).toBe(true);
    expect(t4Json.session.extractedSpec.businessName).toBe('Power House Church');
    expect(t4Json.session.extractedSpec.coreSummary).toContain('media-desk approved sermons');
    expect(t4Json.session.extractedSpec.keyModules).toContain('Prayer Request Desk');

    // Turn 5 (post-ready extra note): stays ready at 100% on zero-cost fast_path without touching businessName
    const t5 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Please add live YouTube stream link too' }),
    });
    const t5Json = (await t5.json()) as {
      session: { isReadyForPreview: boolean; readinessPercent: number; extractedSpec: { businessName: string } };
      engineSource?: string;
    };
    expect(aiScopingCalls).toBe(4);
    expect(t5Json.engineSource).toBe('fast_path');
    expect(t5Json.session.isReadyForPreview).toBe(true);
    expect(t5Json.session.readinessPercent).toBe(100);
    expect(t5Json.session.extractedSpec.businessName).toBe('Power House Church');
  });

  it('never hijacks live AI Turn 4 into instantEngine or names a project "Obviously They Would See Rsult"', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'Education' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let callNum = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      callNum += 1;
      if (callNum === 1) {
        return mockOpenRouterScopingJson({
          r: ['Students can practice WAEC, NECO, and UTME past questions offline.', 'How will students get access to the app?'],
          q: ['Scratch PINs only', 'School accounts'],
          c: { idea: true, actions: true, access: false, name: false },
          n: '',
          ind: 'Education & Offline CBT',
          plt: 'Android, Tablets & Lab PCs',
          s: 'Offline school CBT app for WAEC, NECO, and UTME past questions.',
          m: ['Offline Exam Runner', 'WAEC/NECO/UTME Bank'],
        });
      }
      if (callNum <= 3) {
        return mockOpenRouterScopingJson({
          r: ['Tell me how teachers will load new questions.'], // intentionally lacks '?' to prove no instantEngine hijack!
          q: [],
          c: { idea: true, actions: true, access: false, name: false },
          n: '',
          ind: 'Education & Offline CBT',
          plt: 'Android, Tablets & Lab PCs',
          s: 'Offline school CBT app for WAEC, NECO, and UTME past questions.',
          m: ['Offline Exam Runner', 'WAEC/NECO/UTME Bank', 'Teacher Uploader'],
        });
      }
      // Turn 4: user replies "Obviously they would see rsult" to a non-name question; even if AI echoed it in `n`, anti-junk guard blocks it!
      return mockOpenRouterScopingJson({
        r: ['Got the result review requirement. How will students unlock access — scratch PINs, school accounts, or payment?'],
        q: ['Scratch PINs only', 'School accounts'],
        c: { idea: true, actions: true, access: false, name: false },
        n: 'Obviously They Would See Rsult',
        ind: 'Education & Offline CBT',
        plt: 'Android, Tablets & Lab PCs',
        s: 'Offline school CBT app for WAEC, NECO, and UTME with result review.',
        m: ['Offline Exam Runner', 'WAEC/NECO/UTME Bank', 'Instant Result Review'],
      });
    });

    await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'I need an offline CBT app for WAEC, NECO and UTME' }),
    });
    await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Individual systems and school computer lab' }),
    });
    const t3 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Yes they do that' }),
    });
    const t3Json = (await t3.json()) as { engineSource?: string; usedFallback: boolean };
    expect(t3Json.engineSource).toBe('openrouter');
    expect(t3Json.usedFallback).toBe(false);

    const t4 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Obviously they would see rsult' }),
    });
    const t4Json = (await t4.json()) as {
      session: { isReadyForPreview: boolean; readinessPercent: number; extractedSpec: { businessName: string } };
      engineSource?: string;
      usedFallback: boolean;
    };
    expect(t4Json.engineSource).toBe('openrouter');
    expect(t4Json.usedFallback).toBe(false);
    expect(t4Json.session.isReadyForPreview).toBe(false);
    expect(t4Json.session.readinessPercent).toBe(70);
    expect(t4Json.session.extractedSpec.businessName).toBe('');
  });

  it('handles true mid-conversation 503 failover using AI saved scopingPillars without misnaming Turn 3 answer', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'Education' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let callNum = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      callNum += 1;
      if (callNum <= 2) {
        return mockOpenRouterScopingJson({
          r: ['Students can run WAEC, NECO, and UTME exams offline.', 'How will students unlock access — scratch PINs, school accounts, or payment?'],
          q: ['Scratch PINs only', 'Online + scratch PINs'],
          c: { idea: true, actions: true, access: false, name: false },
          n: '',
          ind: 'Education & Offline CBT',
          plt: 'Android, Tablets & Lab PCs',
          s: 'Offline school CBT app for WAEC, NECO, and UTME past questions in computer labs.',
          m: ['Offline CBT Runner', 'WAEC/NECO/UTME Bank', 'Lab PC Sync'],
        });
      }
      return new Response(JSON.stringify({ error: { message: 'Service Unavailable' } }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Offline CBT app for WAEC, NECO and UTME' }),
    });
    await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Individual systems and school computer lab' }),
    });

    // Turn 3: OpenRouter throws 503 -> emergency fallback reads prevSpec.scopingPillars, advances to 88% asking for name
    const t3 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Students will use school-issued scratch PINs, no online payment' }),
    });
    const t3Json = (await t3.json()) as {
      session: {
        isReadyForPreview: boolean;
        readinessPercent: number;
        extractedSpec: { businessName: string; coreSummary: string };
      };
      messages: Array<{ role: string; content: string }>;
      engineSource?: string;
      usedFallback: boolean;
    };
    expect(t3Json.engineSource).toBe('fallback');
    expect(t3Json.usedFallback).toBe(true);
    expect(t3Json.session.isReadyForPreview).toBe(false);
    expect(t3Json.session.readinessPercent).toBe(88);
    expect(t3Json.session.extractedSpec.businessName).toBe('');
    expect(t3Json.session.extractedSpec.coreSummary).toContain('Offline school CBT app');
  });

  it('in instant_only mode still continues from pillars live AI saved earlier (never re-guesses or misnames the answer)', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'Education' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      return mockOpenRouterScopingJson({
        r: ['Students can run WAEC, NECO, and UTME exams offline.', 'How will students unlock access?'],
        q: [],
        c: { idea: true, actions: true, access: false, name: false },
        n: '',
        ind: 'Education & Offline CBT',
        plt: 'Android, Tablets & Lab PCs',
        s: 'Offline school CBT app for WAEC, NECO, and UTME past questions in computer labs.',
        m: ['Offline CBT Runner', 'WAEC/NECO/UTME Bank', 'Lab PC Sync'],
      });
    });

    await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Offline CBT app for WAEC, NECO and UTME in our school computer lab' }),
    });

    await callWorker('/api/admin/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': 'aliax-admin-2026' },
      body: JSON.stringify({ ai_mode: 'instant_only' }),
    });
    try {
      const t2 = await callWorker(`/api/sessions/${session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'Students will use school-issued scratch PINs, no online payment' }),
      });
      const t2Json = (await t2.json()) as {
        session: { readinessPercent: number; isReadyForPreview: boolean; extractedSpec: { businessName: string } };
        messages: Array<{ role: string; content: string }>;
        engineSource?: string;
      };
      expect(t2Json.engineSource).toBe('fallback');
      expect(t2Json.session.readinessPercent).toBe(88);
      expect(t2Json.session.isReadyForPreview).toBe(false);
      expect(t2Json.session.extractedSpec.businessName).toBe('');
      expect(t2Json.messages[t2Json.messages.length - 1].content).toContain('What name should appear on this mobile app?');
    } finally {
      await callWorker('/api/admin/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-admin-passcode': 'aliax-admin-2026' },
        body: JSON.stringify({ ai_mode: 'hybrid' }),
      });
    }
  });

  it('never loops on "Take your time": replaces passive stall replies and holds at 25% until user explains real idea', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: '' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let call = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      call += 1;
      if (call === 1) {
        return mockOpenRouterScopingJson({
          r: ['Take your time.', "Whenever you're ready, tell me in plain words what you want this website to help people do."],
          q: ['Sell products online', 'Take bookings', 'Share info & services'],
          c: { idea: false, actions: false, access: false, name: false },
          n: '',
          s: '',
          m: [],
        });
      }
      return mockOpenRouterScopingJson({
        r: ['A campus carpooling app connects students heading the same route.', 'Will riders pay drivers inside the app, via transfer, or arrange free rides?'],
        q: ['Pay online', 'Bank transfer', 'No payment needed'],
        c: { idea: true, actions: true, access: false, name: false },
        n: '',
        ind: 'Campus Carpooling',
        plt: 'Mobile-First Web Platform',
        s: 'Campus ride-sharing idea connecting university students on shared routes.',
        m: ['Route Matching', 'Ride Requests', 'Driver Verification'],
      });
    });

    const send = async (content: string) => {
      const res = await callWorker(`/api/sessions/${session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      expect(res.status).toBe(200);
      return (await res.json()) as {
        session: { readinessPercent: number; extractedSpec: ExtractedSpec };
        messages: Array<{ content: string; suggestedReplies: string[] }>;
      };
    };

    const afterVague = await send('For business');
    expect(afterVague.session.readinessPercent).toBe(25);
    const vagueReply = afterVague.messages[afterVague.messages.length - 1];
    expect(vagueReply.suggestedReplies).toEqual([]);
    expect(vagueReply.content).not.toMatch(/take your time|whenever you'?re ready/i);

    const afterIdea = await send('A campus ride sharing website where students post empty car seats and share rides to school');
    expect(afterIdea.session.readinessPercent).toBe(70);
    expect(afterIdea.session.extractedSpec.scopingPillars?.idea).toBe(true);
    expect(afterIdea.session.extractedSpec.scopingPillars?.actions).toBe(true);
  });

  it('preserves honorific brand names, classifies estate_gate/ajo_thrift/agro-tractor accurately, and blocks pins_only price leaks + junk actionLabels', async () => {
    // 1. Honorific brand extraction (must not truncate at "St.")
    const stJudeSignals = extractClientSignals(
      [{ role: 'assistant', content: 'What name should appear on this mobile app?' }],
      'St. Jude Model Secondary School Onitsha. Please include offline CBT.',
      {
        businessName: '',
        projectTitle: '',
        industry: '',
        coreSummary: '',
        targetUsers: '',
        platforms: 'Mobile App',
        keyModules: [],
        scopeAssuranceBadge: '',
        nigerianOperationalNotes: [],
      },
      'mobile_app'
    );
    expect(stJudeSignals.brandName).toBe('St. Jude Model Secondary School Onitsha');

    // 2. Sub-variant & domain collision checks
    const estateText = 'Estate resident gate-pass and visitor code app for Lekki security guards and service charge deactivation';
    const estateDomain = detectDomain(estateText);
    expect(detectSubVariant(estateDomain, estateText)).toBe('estate_gate');

    const ajoText = 'Cooperative thrift ajo savings group manager with treasurer approval and payout rotation';
    const ajoDomain = detectDomain(ajoText);
    expect(ajoDomain).toBe('lending_fintech');
    expect(detectSubVariant(ajoDomain, ajoText)).toBe('ajo_thrift');

    const agroText = 'A cassava farm tractor sharing and hourly booking cooperative for farmers in Benue';
    expect(detectDomain(agroText)).not.toBe('lending_fintech');

    // 3. pins_only zero ₦ price leak + junk actionLabel ("1w") rejection in generate-preview
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'School CBT System' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.startsWith('https://openrouter.ai/')) {
        return mockOpenRouterScopingJson({
          pal: 'royal_amber',
          sub: 'Offline CBT Lab',
          hero: 'Run Offline CBT Exams',
          tags: ['cbt', 'offline', 'pins'],
          sec: 'Exam Modules',
          tabs: ['Students', 'Teachers'],
          cta: 'Start Exam',
          tiles: [
            { t: 'WAEC Mock Exam', s: 'Timed offline session', p: '₦ 5,000', b: 'LIVE', i: 'clock', a: '1w' },
          ],
          mh: 'Student Portal',
          rows: [{ k: 'Access Fee', v: '₦ 5,000' }],
        });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    await callWorker('/api/admin/config', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': 'aliax-admin-2026',
      },
      body: JSON.stringify({ ai_mode: 'instant_only' }),
    });

    try {
      await callWorker(`/api/sessions/${session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: 'Offline CBT app for St. Jude Model Secondary School Onitsha, students use scratch PINs only.',
        }),
      });
      await callWorker(`/api/sessions/${session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'Students use access PINs only, no online payment' }),
      });

      await callWorker('/api/admin/config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-passcode': 'aliax-admin-2026',
        },
        body: JSON.stringify({ ai_mode: 'hybrid' }),
      });

      const bpRes = await callWorker(`/api/sessions/${session.id}/generate-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRegenerate: false }),
      });
      expect(bpRes.status).toBe(200);
      const bpJson = (await bpRes.json()) as {
        session: {
          previewBlueprint: {
            architecture?: {
              tiles: Array<{ priceOrMeta?: string; actionLabel?: string }>;
            };
          };
        };
      };
      const serialized = JSON.stringify(bpJson.session.previewBlueprint);
      expect(serialized).not.toContain('₦');
      const tiles = bpJson.session.previewBlueprint.architecture?.tiles || [];
      expect(tiles.length).toBeGreaterThan(0);
      expect(tiles.every((tile) => tile.actionLabel !== '1w')).toBe(true);
    } finally {
      await callWorker('/api/admin/config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-passcode': 'aliax-admin-2026',
        },
        body: JSON.stringify({ ai_mode: 'hybrid' }),
      });
    }
  });

  it('persists launchTimeline and budgetRange, computes localized Stage 4 pricing, and supports multi-currency payment init with forceNgn fallback', async () => {
    // 1. Localized pricing assertions
    const ngPricing = getLocalizedStage4Pricing('NG', 5000);
    expect(ngPricing.currency).toBe('NGN');
    expect(ngPricing.commitmentAmount).toBe(5000);

    const gbPricing = getLocalizedStage4Pricing('GB', 5000);
    expect(gbPricing.currency).toBe('GBP');
    expect(gbPricing.commitmentAmount).toBe(3);

    const usPricing = getLocalizedStage4Pricing('US', 5000);
    expect(usPricing.currency).toBe('USD');
    expect(usPricing.commitmentAmount).toBe(4);

    // 2. Create GB session and persist launchTimeline + budgetRange + international phone
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'cf-ipcountry': 'GB',
      },
      body: JSON.stringify({ projectType: 'website', sectorHint: 'UK Catering' }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string; visitorCountry: string } };
    expect(session.visitorCountry).toBe('GB');

    const patchRes = await callWorker(`/api/sessions/${session.id}/funnel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownershipMode: 'managed_business_ownership',
        projectTitle: 'Thames Spice Kitchen',
        ownerName: 'Adaeze Okafor',
        notifMethod: 'whatsapp',
        notifContact: '+44 7700 900077',
        contactCaptured: true,
        launchTimeline: 'As soon as possible',
        budgetRange: '£165 – £300',
        funnelStep: 'final_commitment',
        maxVisitedStep: 'final_commitment',
      }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as {
      session: {
        launchTimeline: string;
        budgetRange: string;
        notifContact: string;
        contactCaptured: boolean;
      };
    };
    expect(patched.session.launchTimeline).toBe('As soon as possible');
    expect(patched.session.budgetRange).toBe('£165 – £300');
    expect(patched.session.notifContact).toBe('447700900077');
    expect(patched.session.contactCaptured).toBe(true);

    // 3. Localized GBP payment init
    const gbpInitRes = await callWorker('/api/payments/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: session.id, channel: 'card' }),
    });
    expect(gbpInitRes.status).toBe(200);
    const gbpInit = (await gbpInitRes.json()) as {
      currency: string;
      amount: number;
      fallbackNgnAmount: number;
    };
    expect(gbpInit.currency).toBe('GBP');
    expect(gbpInit.amount).toBe(3);
    expect(gbpInit.fallbackNgnAmount).toBe(5000);

    // 4. forceNgn fallback payment init
    const ngnFallbackRes = await callWorker('/api/payments/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: session.id, channel: 'bank_transfer', forceNgn: true }),
    });
    expect(ngnFallbackRes.status).toBe(200);
    const ngnFallback = (await ngnFallbackRes.json()) as {
      currency: string;
      amount: number;
    };
    expect(ngnFallback.currency).toBe('NGN');
    expect(ngnFallback.amount).toBe(5000);
  });

  it('never downgrades maxVisitedStep when an earlier funnelStep is sent after final_commitment, and returns official adminWhatsapp in /api/config', async () => {
    const configRes = await callWorker('/api/config');
    expect(configRes.status).toBe(200);
    const { config } = (await configRes.json()) as { config: { adminWhatsapp: string } };
    expect(config.adminWhatsapp).toBe('2347081912104');

    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: 'Peak Monotonicity Test' }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string } };

    const peakRes = await callWorker(`/api/sessions/${session.id}/funnel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownershipMode: 'managed_business_ownership',
        ownerName: 'Chidi Nwosu',
        notifMethod: 'whatsapp',
        notifContact: '+234 803 111 2222',
        launchTimeline: 'Within 2 weeks',
        budgetRange: '₦250k – ₦450k',
        funnelStep: 'final_commitment',
        maxVisitedStep: 'final_commitment',
      }),
    });
    expect(peakRes.status).toBe(200);
    const peakData = (await peakRes.json()) as {
      session: { funnelStep: string; maxVisitedStep: string };
    };
    expect(peakData.session.maxVisitedStep).toBe('final_commitment');

    const downgradeRes = await callWorker(`/api/sessions/${session.id}/funnel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        funnelStep: 'ownership_setup',
        maxVisitedStep: 'workspace_entry',
      }),
    });
    expect(downgradeRes.status).toBe(200);
    const downgradedData = (await downgradeRes.json()) as {
      session: { funnelStep: string; maxVisitedStep: string };
    };
    expect(downgradedData.session.funnelStep).toBe('ownership_setup');
    expect(downgradedData.session.maxVisitedStep).toBe('final_commitment');
  });

  it('backfills pre-session visitorId telemetry, deduplicates eventId, orders out-of-order batches by clientTs/clientSeq, and computes forensicSummary', async () => {
    const visitorId = `vis_forensic_${Date.now()}`;
    const baseTs = 1780000000000;

    // 1. Pre-session telemetry event (sessionId: null, clientSeq: 1)
    const preRes = await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: null,
        visitorId,
        deviceSummary: 'Android 14 · Chrome Mobile',
        referrerSource: 'instagram_ad',
        events: [
          {
            eventId: `${visitorId}_ev1`,
            clientSeq: 1,
            clientTs: baseTs + 1000,
            actionName: 'landing_viewed',
            category: 'funnel',
            step: 'entry',
            meta: { scrollDepth: 30 },
          },
        ],
      }),
    });
    expect(preRes.status).toBe(200);

    // 2. Create session with same visitorId, deviceSummary, referrerSource
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectType: 'website',
        sectorHint: 'Lagos Dental Clinic',
        visitorId,
        deviceSummary: 'Android 14 · Chrome Mobile',
        referrerSource: 'instagram_ad',
      }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as {
      session: { id: string; visitorId: string; deviceSummary: string; referrerSource: string };
    };
    expect(session.visitorId).toBe(visitorId);
    expect(session.deviceSummary).toBe('Android 14 · Chrome Mobile');
    expect(session.referrerSource).toBe('instagram_ad');

    // 3. Send Batch 2 (clientSeq 4, 5, later clientTs) BEFORE Batch 1
    const batch2Res = await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: session.id,
        visitorId,
        events: [
          {
            eventId: `${visitorId}_ev4`,
            clientSeq: 4,
            clientTs: baseTs + 4000,
            actionName: 'scroll_depth_reached',
            category: 'engagement',
            step: 'build_preview',
            meta: { scrollDepth: 88 },
          },
          {
            eventId: `${visitorId}_ev5`,
            clientSeq: 5,
            clientTs: baseTs + 5000,
            actionName: 'voice_note_progress_5',
            category: 'audio',
            step: 'final_commitment',
            meta: { audioProgress: 74 },
          },
        ],
      }),
    });
    expect(batch2Res.status).toBe(200);

    // 4. Send Batch 1 (clientSeq 2, 3, earlier clientTs) + duplicate eventId for ev4
    const batch1Res = await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: session.id,
        visitorId,
        events: [
          {
            eventId: `${visitorId}_ev2`,
            clientSeq: 2,
            clientTs: baseTs + 2000,
            actionName: 'hardware_back_pressed',
            category: 'navigation',
            step: 'scoping',
            meta: {},
          },
          {
            eventId: `${visitorId}_ev3`,
            clientSeq: 3,
            clientTs: baseTs + 3000,
            actionName: 'ui_back_clicked',
            category: 'navigation',
            step: 'scoping',
            meta: {},
          },
          {
            eventId: `${visitorId}_ev4`,
            clientSeq: 4,
            clientTs: baseTs + 4000,
            actionName: 'scroll_depth_reached',
            category: 'engagement',
            step: 'build_preview',
            meta: { scrollDepth: 88 },
          },
        ],
      }),
    });
    expect(batch1Res.status).toBe(200);

    // 5. Inspect via GET /api/admin/sessions/:id
    const adminRes = await callWorker(`/api/admin/sessions/${session.id}`, {
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(adminRes.status).toBe(200);
    const adminData = (await adminRes.json()) as {
      session: { lastEventName: string; eventCount: number };
      events: Array<{ clientSeq: number; actionName: string; sessionId: string | null }>;
      forensicSummary: {
        totalEvents: number;
        hardwareBackCount: number;
        uiBackCount: number;
        maxScrollDepth: number;
        maxAudioProgress: number;
        lastActionName: string;
      };
    };

    expect(adminData.events).toHaveLength(5);
    expect(adminData.events[0].sessionId).toBe(session.id);
    expect(adminData.events.map((e) => e.clientSeq)).toEqual([1, 2, 3, 4, 5]);
    expect(adminData.session.lastEventName).toBe('voice_note_progress_5');
    expect(adminData.session.eventCount).toBe(5);
    expect(adminData.forensicSummary.totalEvents).toBe(5);
    expect(adminData.forensicSummary.hardwareBackCount).toBe(1);
    expect(adminData.forensicSummary.uiBackCount).toBe(1);
    expect(adminData.forensicSummary.maxScrollDepth).toBe(88);
    expect(adminData.forensicSummary.maxAudioProgress).toBe(74);
    expect(adminData.forensicSummary.lastActionName).toBe('voice_note_progress_5');
  });

  it('persists adminFlag and adminNotes via PATCH /api/admin/sessions/:id/manage and returns them with funnelDropoff in /api/admin/overview', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectType: 'both',
        sectorHint: 'Lagos Specialist Clinic',
      }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string } };

    const manageRes = await callWorker(`/api/admin/sessions/${session.id}/manage`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': 'aliax-admin-2026',
      },
      body: JSON.stringify({
        adminFlag: 'vip',
        adminNotes: 'Hot Lagos clinic lead',
      }),
    });
    expect(manageRes.status).toBe(200);
    const managed = (await manageRes.json()) as {
      session: { id: string; adminFlag: string; adminNotes: string };
    };
    expect(managed.session.adminFlag).toBe('vip');
    expect(managed.session.adminNotes).toBe('Hot Lagos clinic lead');

    const overviewRes = await callWorker('/api/admin/overview', {
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as {
      funnelDropoff: Array<{ step: string; label: string; reachedCount: number }>;
      sessions: Array<{ id: string; adminFlag: string; adminNotes: string }>;
    };
    expect(Array.isArray(overview.funnelDropoff)).toBe(true);
    expect(overview.funnelDropoff.length).toBeGreaterThan(0);

    const saved = overview.sessions.find((s) => s.id === session.id);
    expect(saved).toBeDefined();
    expect(saved?.adminFlag).toBe('vip');
    expect(saved?.adminNotes).toBe('Hot Lagos clinic lead');
  });

  it('starts fresh sessions with maxVisitedStep=scoping, cleans legacy untouched ownership_setup rows, and reports truthful funnelDropoff', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectType: 'mobile_app',
        sectorHint: 'Fresh Unpreviewed Clinic',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      session: { id: string; maxVisitedStep: string; funnelStep: string; hasPreview: boolean };
    };
    expect(created.session.funnelStep).toBe('scoping');
    expect(created.session.maxVisitedStep).toBe('scoping');
    expect(created.session.hasPreview).toBe(false);

    // Simulate a legacy row stuck with max_visited_step='ownership_setup' despite no Stage 4 entry
    await env.DB.prepare(
      `UPDATE project_sessions
       SET max_visited_step = 'ownership_setup'
       WHERE id = ?`
    )
      .bind(created.session.id)
      .run();

    const overviewRes = await callWorker('/api/admin/overview', {
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as {
      funnelDropoff: Array<{ key: string; label: string; count: number }>;
      sessions: Array<{ id: string; maxVisitedStep: string }>;
    };

    const repaired = overview.sessions.find((s) => s.id === created.session.id);
    expect(repaired?.maxVisitedStep).toBe('scoping');

    const scopingStep = overview.funnelDropoff.find((d) => d.key === 'scoping');
    const previewStep = overview.funnelDropoff.find((d) => d.key === 'preview_ready');
    const ownershipStep = overview.funnelDropoff.find((d) => d.key === 'ownership_setup');
    expect(scopingStep && previewStep && ownershipStep).toBeTruthy();
    // Fresh unpreviewed session must be in scoping, NOT in preview_ready or ownership_setup
    expect(scopingStep!.count).toBeGreaterThan(previewStep!.count);
    expect(scopingStep!.count).toBeGreaterThan(ownershipStep!.count);

    const detailRes = await callWorker(`/api/admin/sessions/${created.session.id}`, {
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as {
      forensicSummary: { furthestStep: string };
    };
    expect(detail.forensicSummary.furthestStep).toBe('scoping');
  });

  it('links late null/pending_ telemetry via visitorId, rejects JSON null with 400, handles [null] & whitespace actionName, and orders 5 parallel batches', async () => {
    const visitorId = `vis_reg_${Date.now()}`;

    // 1. JSON null body -> 400 (not 500)
    const nullBodyRes = await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'null',
    });
    expect(nullBodyRes.status).toBe(400);

    // 2. events: [null] + whitespace-only actionName -> 200 without 500, whitespace becomes 'event'
    const sanitizedRes = await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: null,
        visitorId,
        events: [
          null,
          {
            eventId: `${visitorId}_ws`,
            clientSeq: 1,
            clientTs: 1_700_000_001_000,
            actionName: '   ',
            category: '   ',
            step: 'entry',
          },
        ],
      }),
    });
    expect(sanitizedRes.status).toBe(200);
    const sanitizedJson = (await sanitizedRes.json()) as { ok: boolean; count: number };
    expect(sanitizedJson.ok).toBe(true);
    expect(sanitizedJson.count).toBe(1);

    // 3. Create session with same visitorId
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectType: 'website',
        sectorHint: 'Telemetry Regression Store',
        visitorId,
      }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string } };

    // 4. Late pre-session batch with sessionId: null AND optimistic pending_* sessionId
    const lateNullRes = await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: null,
        visitorId,
        events: [
          {
            eventId: `${visitorId}_late_null`,
            clientSeq: 2,
            clientTs: 1_700_000_002_000,
            actionName: 'late_null_linked',
            step: 'scoping',
          },
        ],
      }),
    });
    expect(lateNullRes.status).toBe(200);

    const pendingRes = await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'pending_optimistic_123',
        visitorId,
        events: [
          {
            eventId: `${visitorId}_pending`,
            clientSeq: 3,
            clientTs: 1_700_000_003_000,
            actionName: 'pending_normalized_linked',
            step: 'scoping',
          },
        ],
      }),
    });
    expect(pendingRes.status).toBe(200);

    // 5. 5 parallel out-of-order + duplicate batches
    const parallelPayloads = [
      { seq: 8, ts: 1_700_000_008_000, name: 'step_8_latest', dupSeq: 4, dupTs: 1_700_000_004_000, dupName: 'step_4' },
      { seq: 5, ts: 1_700_000_005_000, name: 'step_5', dupSeq: 8, dupTs: 1_700_000_008_000, dupName: 'step_8_latest' },
      { seq: 4, ts: 1_700_000_004_000, name: 'step_4', dupSeq: 5, dupTs: 1_700_000_005_000, dupName: 'step_5' },
      { seq: 7, ts: 1_700_000_007_000, name: 'step_7', dupSeq: 6, dupTs: 1_700_000_006_000, dupName: 'step_6' },
      { seq: 6, ts: 1_700_000_006_000, name: 'step_6', dupSeq: 7, dupTs: 1_700_000_007_000, dupName: 'step_7' },
    ];
    const parallelResponses = await Promise.all(
      parallelPayloads.map((p) =>
        callWorker('/api/telemetry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: session.id,
            visitorId,
            events: [
              {
                eventId: `${visitorId}_p_${p.seq}`,
                clientSeq: p.seq,
                clientTs: p.ts,
                actionName: p.name,
                step: 'scoping',
              },
              {
                eventId: `${visitorId}_p_${p.dupSeq}`,
                clientSeq: p.dupSeq,
                clientTs: p.dupTs,
                actionName: p.dupName,
                step: 'scoping',
              },
            ],
          }),
        })
      )
    );
    for (const res of parallelResponses) {
      expect(res.status).toBe(200);
    }

    const adminRes = await callWorker(`/api/admin/sessions/${session.id}`, {
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(adminRes.status).toBe(200);
    const adminData = (await adminRes.json()) as {
      session: { lastEventName: string; eventCount: number };
      events: Array<{ clientSeq: number; actionName: string; sessionId: string | null }>;
      forensicSummary: { totalEvents: number; lastActionName: string };
    };

    expect(adminData.events.map((e) => e.clientSeq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(adminData.events[0].actionName).toBe('event');
    expect(adminData.events.every((e) => e.sessionId === session.id)).toBe(true);
    expect(adminData.session.eventCount).toBe(8);
    expect(adminData.session.lastEventName).toBe('step_8_latest');
    expect(adminData.forensicSummary.totalEvents).toBe(8);
    expect(adminData.forensicSummary.lastActionName).toBe('step_8_latest');
  });

  it('reports accurate forensicSummary.lastActionName and totalEvents when session exceeds 500 telemetry events', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'High Volume Telemetry' }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string } };

    // Insert 505 events in batches of 55
    const baseTs = 1_700_100_000_000;
    for (let offset = 0; offset < 505; offset += 55) {
      const batch = [];
      for (let i = offset; i < Math.min(505, offset + 55); i++) {
        batch.push({
          eventId: `${session.id}_bulk_${i + 1}`,
          clientSeq: i + 1,
          clientTs: baseTs + (i + 1) * 1000,
          actionName: i === 504 ? 'final_505th_action' : `bulk_action_${i + 1}`,
          step: 'scoping',
        });
      }
      const res = await callWorker('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id, events: batch }),
      });
      expect(res.status).toBe(200);
    }

    const adminRes = await callWorker(`/api/admin/sessions/${session.id}`, {
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(adminRes.status).toBe(200);
    const adminData = (await adminRes.json()) as {
      events: unknown[];
      session: { eventCount: number; lastEventName: string };
      forensicSummary: { totalEvents: number; lastActionName: string };
    };

    expect(adminData.events).toHaveLength(500);
    expect(adminData.session.eventCount).toBe(505);
    expect(adminData.session.lastEventName).toBe('final_505th_action');
    expect(adminData.forensicSummary.totalEvents).toBe(505);
    expect(adminData.forensicSummary.lastActionName).toBe('final_505th_action');
  });

  it('keeps dynamic readiness low on vague answers and lets live AI invent a fitting name on "I don\'t have a name yet"', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: '' }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string } };

    let callCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) {
        throw new Error(`Unexpected fetch URL: ${url}`);
      }
      callCount += 1;
      if (callCount === 1) {
        return mockOpenRouterScopingJson({
          r: [
            'To map this properly, tell me what kind of work you do, like selling items, taking bookings, or tracking orders.',
            'What should people be able to do inside this mobile app?',
          ],
          q: ['Sell products', 'Take bookings', 'Track staff or records'],
          c: { idea: false, actions: false, access: false, name: false },
          n: '',
          s: 'User wants a mobile app for their business; core purpose still being clarified.',
          m: [],
        });
      }
      if (callCount === 2) {
        return mockOpenRouterScopingJson({
          r: [
            'For example, a shop app lets customers order shoes, while a clinic app lets patients book visits.',
            'Which kind of business or service is this app for?',
          ],
          q: ['Online store', 'Bookings & appointments', 'Delivery & dispatch'],
          c: { idea: false, actions: false, access: false, name: false },
          n: '',
          s: 'Clarifying what the mobile app should help people do.',
          m: [],
        });
      }
      if (callCount === 3) {
        return mockOpenRouterScopingJson({
          r: [
            'A shoe store mobile app needs a clear catalog, size selection, and delivery updates.',
            'Will shoppers pay online, send bank transfer, or pay on delivery?',
          ],
          q: ['Pay online', 'Bank transfer', 'Pay on delivery'],
          c: { idea: true, actions: true, access: false, name: false },
          n: '',
          s: 'Lagos shoe store mobile app for browsing sizes and ordering delivery.',
          m: ['Shoe Catalog', 'Size Selection', 'Order Tracking'],
        });
      }
      if (callCount === 4) {
        return mockOpenRouterScopingJson({
          r: ['What name should appear on this mobile app?'],
          q: ["I don't have a name yet"],
          c: { idea: true, actions: true, access: true, name: false },
          n: '',
          s: 'Lagos shoe store mobile app with bank transfer confirmation and order tracking.',
          m: ['Shoe Catalog', 'Bank Transfer Upload', 'Order Tracking'],
        });
      }
      return mockOpenRouterScopingJson({
        r: [
          "We'll use Stride Lagos as a working name for now, and you can change it anytime.",
          'Open your preview below to see how it comes together.',
        ],
        q: [],
        c: { idea: true, actions: true, access: true, name: true },
        n: 'Stride Lagos',
        s: 'Stride Lagos shoe store mobile app with bank transfer confirmation and order tracking.',
        m: ['Shoe Catalog', 'Bank Transfer Upload', 'Order Tracking'],
      });
    });

    const r1 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'My business' }),
    });
    const d1 = (await r1.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean };
      messages: Array<{ suggestedReplies: string[] }>;
    };
    expect(d1.session.readinessPercent).toBe(25);
    expect(d1.session.isReadyForPreview).toBe(false);
    expect(d1.messages[d1.messages.length - 1].suggestedReplies).toEqual([]);

    const r2 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: "I don't understand" }),
    });
    const d2 = (await r2.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean };
    };
    expect(d2.session.readinessPercent).toBe(25);
    expect(d2.session.isReadyForPreview).toBe(false);

    const r3 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'I sell shoes in Lagos and want customers to pick sizes and order' }),
    });
    const d3 = (await r3.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean };
    };
    expect(d3.session.readinessPercent).toBe(70);
    expect(d3.session.isReadyForPreview).toBe(false);

    const r4 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Bank transfer' }),
    });
    const d4 = (await r4.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean };
    };
    expect(d4.session.readinessPercent).toBe(88);
    expect(d4.session.isReadyForPreview).toBe(false);

    const r5 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: "I don't have a name yet" }),
    });
    const d5 = (await r5.json()) as {
      session: {
        readinessPercent: number;
        isReadyForPreview: boolean;
        extractedSpec: { businessName: string };
      };
      engineSource?: string;
    };
    expect(callCount).toBe(5);
    expect(d5.engineSource).toBe('openrouter');
    expect(d5.session.isReadyForPreview).toBe(true);
    expect(d5.session.readinessPercent).toBe(100);
    expect(d5.session.extractedSpec.businessName).toBe('Stride Lagos');
  });

  it('sends enterprise provider pinning and reasoning.exclude for openai/gpt-oss-20b scoping calls', async () => {
    await callWorker('/api/admin/config', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': 'aliax-admin-2026',
      },
      body: JSON.stringify({
        scoping_model: 'openai/gpt-oss-20b',
        ai_mode: 'hybrid',
      }),
    });

    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'Logistics' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let capturedBody: Record<string, unknown> | null = null;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('openrouter.ai/api/v1/chat/completions')) {
        capturedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        return mockOpenRouterScopingJson({
          r: ['What delivery zones should this app cover?'],
          q: ['Lagos only', 'Nationwide', 'Same-day express'],
          c: { idea: true, actions: false, access: false, name: false },
          n: '',
          s: 'Logistics mobile app for managing deliveries.',
          m: ['Dispatch Tracker', 'Rider App', 'Delivery Alerts'],
        });
      }
      return new Response('not found', { status: 404 });
    });

    const res = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'I want a dispatch rider app in Lagos' }),
    });
    expect(res.status).toBe(200);
    expect(capturedBody).not.toBeNull();
    expect(capturedBody!.model).toBe('openai/gpt-oss-20b');
    expect(capturedBody!.max_tokens).toBe(2500);
    expect(capturedBody!.reasoning).toEqual({ effort: 'medium', exclude: true });
    expect(capturedBody!.provider).toEqual({
      only: ['CoreWeave', 'DeepInfra', 'Amazon Bedrock'],
      order: ['CoreWeave', 'DeepInfra', 'Amazon Bedrock'],
      require_parameters: true,
      allow_fallbacks: true,
    });
  });

  it('holds progress at 25% on stalling phrases ("Let me think", "Ok I\'m thinking", "I\'m still thinking") and enforces strict 4-pillar progression', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: '' }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string } };

    let callCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) {
        throw new Error(`Unexpected fetch URL: ${url}`);
      }
      callCount += 1;
      if (callCount === 1) {
        // Even if model mistakenly tries to mark idea=true or invent a name, server stalling guard must block it!
        return mockOpenRouterScopingJson({
          r: ['Take your time.', 'Whenever you are ready, tell me what this website should do.'],
          q: ['Sell products online', 'Take bookings', 'Share info & services'],
          c: { idea: true, actions: false, access: false, name: false },
          n: 'Think Hub',
          s: '',
          m: [],
        });
      }
      if (callCount === 2) {
        // Even if model tries to jump straight to payments on "Ok I'm thinking", server must override to Pillar 1!
        return mockOpenRouterScopingJson({
          r: ['Will people pay inside it, send bank transfers, or is no payment needed?'],
          q: ['Pay online', 'Bank transfer', 'No payment needed'],
          c: { idea: true, actions: true, access: false, name: false },
          n: 'Think Hub',
          s: 'Generic website',
          m: ['User login', 'Content browsing'],
        });
      }
      if (callCount === 3) {
        return mockOpenRouterScopingJson({
          r: ['No rush at all. Tell me in plain words what you want this website to help people do.'],
          q: ['Sell products online', 'Take bookings', 'Share info & services'],
          c: { idea: false, actions: false, access: false, name: false },
          n: '',
          s: '',
          m: [],
        });
      }
      if (callCount === 4) {
        return mockOpenRouterScopingJson({
          r: [
            'A Lagos laundry pickup website makes booking and rider tracking simple.',
            'What main things should customers or staff do inside it each day?',
          ],
          q: ['Schedule pickup & wash type', 'Track rider status', 'Manage orders & drivers'],
          c: { idea: true, actions: false, access: false, name: false },
          n: '',
          s: 'Website for Lagos customers to book home laundry pickup and track delivery.',
          m: ['Pickup Scheduling', 'Delivery Tracking'],
        });
      }
      if (callCount === 5) {
        return mockOpenRouterScopingJson({
          r: ['Will people pay inside it, send bank transfers, or is no payment needed?'],
          q: ['Pay online', 'Bank transfer', 'No payment needed'],
          c: { idea: true, actions: true, access: false, name: false },
          n: '',
          s: 'Lagos laundry pickup website with wash type selection and rider status tracking.',
          m: ['Pickup Scheduling', 'Wash & Fold Selector', 'Rider Status Tracker'],
        });
      }
      if (callCount === 6) {
        return mockOpenRouterScopingJson({
          r: ['What name should appear on this website?'],
          q: ["I don't have a name yet"],
          c: { idea: true, actions: true, access: true, name: false },
          n: '',
          s: 'Lagos laundry pickup website with wash type selection, rider tracking, and free booking.',
          m: ['Pickup Scheduling', 'Wash & Fold Selector', 'Rider Status Tracker'],
        });
      }
      return mockOpenRouterScopingJson({
        r: [
          "We'll use FreshFold Lagos as a working name for now, and you can change it anytime.",
          'Open your preview below to see how it comes together.',
        ],
        q: [],
        c: { idea: true, actions: true, access: true, name: true },
        n: 'FreshFold Lagos',
        s: 'FreshFold Lagos laundry pickup website with wash type selection and rider tracking.',
        m: ['Pickup Scheduling', 'Wash & Fold Selector', 'Rider Status Tracker'],
      });
    });

    // Turn 1: "Let me think" -> MUST stay at 25%, idea=false, businessName=""
    const t1 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Let me think' }),
    });
    const d1 = (await t1.json()) as {
      session: {
        readinessPercent: number;
        isReadyForPreview: boolean;
        extractedSpec: ExtractedSpec;
      };
      messages: Array<{ role: string; content: string }>;
    };
    expect(d1.session.readinessPercent).toBe(25);
    expect(d1.session.isReadyForPreview).toBe(false);
    expect(d1.session.extractedSpec.scopingPillars?.idea).toBe(false);
    expect(d1.session.extractedSpec.businessName).toBe('');
    expect(d1.messages[d1.messages.length - 1].content).not.toMatch(/pay inside|bank transfer|what name/i);

    // Turn 2: "Ok I'm thinking" -> MUST stay at 25%, MUST NOT jump to payments!
    const t2 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: "Ok I'm thinking" }),
    });
    const d2 = (await t2.json()) as {
      session: {
        readinessPercent: number;
        isReadyForPreview: boolean;
        extractedSpec: ExtractedSpec;
      };
      messages: Array<{ role: string; content: string }>;
    };
    expect(d2.session.readinessPercent).toBe(25);
    expect(d2.session.isReadyForPreview).toBe(false);
    expect(d2.session.extractedSpec.scopingPillars?.idea).toBe(false);
    expect(d2.session.extractedSpec.businessName).toBe('');
    expect(d2.messages[d2.messages.length - 1].content).not.toMatch(/pay inside|bank transfer|what name/i);

    // Turn 3: "I'm still thinking" -> MUST STILL stay at 25%
    const t3 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: "I'm still thinking" }),
    });
    const d3 = (await t3.json()) as {
      session: {
        readinessPercent: number;
        isReadyForPreview: boolean;
        extractedSpec: ExtractedSpec;
      };
    };
    expect(d3.session.readinessPercent).toBe(25);
    expect(d3.session.isReadyForPreview).toBe(false);
    expect(d3.session.extractedSpec.scopingPillars?.idea).toBe(false);

    // Turn 4: Real idea -> advances to 48% (idea=true, actions=false)
    const t4 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'I want a website where Lagos customers can book home laundry pickup and track delivery',
      }),
    });
    const d4 = (await t4.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean; extractedSpec: ExtractedSpec };
    };
    expect(d4.session.readinessPercent).toBe(48);
    expect(d4.session.isReadyForPreview).toBe(false);
    expect(d4.session.extractedSpec.scopingPillars).toEqual({
      idea: true,
      actions: false,
      access: false,
      name: false,
    });

    // Turn 5: Main actions -> advances to 70%
    const t5 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'Customers pick a pickup date, choose wash & fold or ironing, and track rider status',
      }),
    });
    const d5 = (await t5.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean; extractedSpec: ExtractedSpec };
    };
    expect(d5.session.readinessPercent).toBe(70);
    expect(d5.session.isReadyForPreview).toBe(false);
    expect(d5.session.extractedSpec.scopingPillars).toEqual({
      idea: true,
      actions: true,
      access: false,
      name: false,
    });

    // Turn 6: Access/payment -> advances to 88%
    const t6 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'No payment needed' }),
    });
    const d6 = (await t6.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean; extractedSpec: ExtractedSpec };
    };
    expect(d6.session.readinessPercent).toBe(88);
    expect(d6.session.isReadyForPreview).toBe(false);
    expect(d6.session.extractedSpec.scopingPillars).toEqual({
      idea: true,
      actions: true,
      access: true,
      name: false,
    });

    // Turn 7: "I don't have a name yet" -> 100% ready with FreshFold Lagos
    const t7 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: "I don't have a name yet" }),
    });
    const d7 = (await t7.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean; extractedSpec: ExtractedSpec };
    };
    expect(d7.session.readinessPercent).toBe(100);
    expect(d7.session.isReadyForPreview).toBe(true);
    expect(d7.session.extractedSpec.businessName).toBe('FreshFold Lagos');
    expect(d7.session.extractedSpec.scopingPillars).toEqual({
      idea: true,
      actions: true,
      access: true,
      name: true,
    });
  });

  it('keeps instant fallback engine at 25% on stalling inputs without jumping to payments', async () => {
    await callWorker('/api/admin/config', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-passcode': 'aliax-admin-2026',
      },
      body: JSON.stringify({ ai_mode: 'instant_only' }),
    });

    try {
      const createRes = await callWorker('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectType: 'website', sectorHint: '' }),
      });
      const { session } = (await createRes.json()) as { session: { id: string } };

      const r1 = await callWorker(`/api/sessions/${session.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'Let me think' }),
      });
      const d1 = (await r1.json()) as {
        session: { readinessPercent: number; isReadyForPreview: boolean; extractedSpec: ExtractedSpec };
        messages: Array<{ content: string; suggestedReplies: string[] }>;
      };
      expect(d1.session.readinessPercent).toBe(25);
      expect(d1.session.isReadyForPreview).toBe(false);
      expect(d1.session.extractedSpec.scopingPillars?.idea).toBe(false);
      expect(d1.messages[d1.messages.length - 1].content).not.toMatch(/pay inside|bank transfer|take your time|whenever you'?re ready/i);
      expect(d1.messages[d1.messages.length - 1].suggestedReplies).toEqual([]);
    } finally {
      await callWorker('/api/admin/config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-passcode': 'aliax-admin-2026',
        },
        body: JSON.stringify({ ai_mode: 'hybrid' }),
      });
    }
  });

  it('persists scopingSource="ai" across D1 reads so mid-conversation 503 failover trusts AI pillars even on custom domains', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: 'Custom Tool' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let calls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      calls += 1;
      if (calls === 1) {
        return mockOpenRouterScopingJson({
          r: ['Got the club roster tracker.', 'Will members pay dues online or is it free?'],
          q: ['Pay online', 'No payment needed'],
          c: { idea: true, actions: true, access: false, name: false },
          n: '',
          ind: 'Club Directory',
          plt: 'Web Portal',
          s: 'Private chess club match pairings and member roster website.',
          m: ['Member Roster', 'Match Pairings', 'Club Standings'],
        });
      }
      return new Response(JSON.stringify({ error: { message: 'Service Unavailable' } }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const t1 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'A private chess club website for pairing weekly matches and tracking member standings.',
      }),
    });
    expect(t1.status).toBe(200);
    const d1 = (await t1.json()) as { session: { extractedSpec: ExtractedSpec } };
    expect(d1.session.extractedSpec.scopingSource).toBe('ai');

    const t2 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Club secretary approves members manually' }),
    });
    expect(t2.status).toBe(200);
    const d2 = (await t2.json()) as {
      engineSource?: string;
      session: { readinessPercent: number; isReadyForPreview: boolean; extractedSpec: ExtractedSpec };
      messages: Array<{ content: string }>;
    };
    expect(d2.engineSource).toBe('fallback');
    expect(d2.session.readinessPercent).toBe(88);
    expect(d2.session.isReadyForPreview).toBe(false);
    expect(d2.session.extractedSpec.businessName).toBe('');
    expect(d2.messages[d2.messages.length - 1].content).toContain(
      'What name should appear on this website?'
    );
  });

  it('computes maxScrollDepth and maxAudioProgress from real browser telemetry keys (depthPct, pct, completed_voice_note)', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', sectorHint: 'Browser Telemetry Keys' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };
    const baseTs = 1785000000000;

    const telRes = await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: session.id,
        events: [
          {
            eventId: `${session.id}_s1`,
            clientSeq: 1,
            clientTs: baseTs + 1000,
            actionName: 'scroll_depth',
            category: 'engagement',
            step: 'preview_ready',
            meta: { depthPct: 75 },
          },
          {
            eventId: `${session.id}_a1`,
            clientSeq: 2,
            clientTs: baseTs + 2000,
            actionName: 'audio_milestone',
            category: 'engagement',
            step: 'final_commitment',
            meta: { pct: 50 },
          },
          {
            eventId: `${session.id}_a2`,
            clientSeq: 3,
            clientTs: baseTs + 3000,
            actionName: 'completed_voice_note',
            category: 'engagement',
            step: 'final_commitment',
            meta: { pct: 100 },
          },
        ],
      }),
    });
    expect(telRes.status).toBe(200);

    const adminRes = await callWorker(`/api/admin/sessions/${session.id}`, {
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(adminRes.status).toBe(200);
    const adminData = (await adminRes.json()) as {
      forensicSummary: { maxScrollDepth: number; maxAudioProgress: number };
    };
    expect(adminData.forensicSummary.maxScrollDepth).toBe(75);
    expect(adminData.forensicSummary.maxAudioProgress).toBe(100);
  });

  it('replaces passive "Take your time" and strips Pillar 1 starter chips on vague "For business" input', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: '' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let call = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      call += 1;
      if (call === 1) {
        return mockOpenRouterScopingJson({
          r: ['Take your time.', "Whenever you're ready, tell me what this website should do."],
          q: ['Sell products online', 'Take bookings', 'Share info & services'],
          c: { idea: false, actions: false, access: false, name: false },
          n: '',
          s: '',
          m: [],
        });
      }
      return mockOpenRouterScopingJson({
        r: [
          'An Abuja interior design website focused on project portfolios and consultation bookings.',
          'Will clients pay a consultation fee online, via bank transfer, or book free?',
        ],
        q: ['Pay online', 'Bank transfer', 'No payment needed'],
        c: { idea: true, actions: true, access: false, name: false },
        n: '',
        ind: 'Interior Design Studio',
        plt: 'Mobile-First Web Platform',
        s: 'Abuja interior design portfolio and consultation booking website.',
        m: ['Project Portfolio', 'Consultation Booking', 'Client Inquiry Desk'],
      });
    });

    const t1 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'For business' }),
    });
    expect(t1.status).toBe(200);
    const d1 = (await t1.json()) as {
      session: { readinessPercent: number; isReadyForPreview: boolean; extractedSpec: ExtractedSpec };
      messages: Array<{ content: string; suggestedReplies: string[] }>;
    };
    expect(d1.session.readinessPercent).toBe(25);
    expect(d1.session.isReadyForPreview).toBe(false);
    expect(d1.session.extractedSpec.scopingPillars?.idea).toBe(false);
    const lastT1 = d1.messages[d1.messages.length - 1];
    expect(lastT1.suggestedReplies).toEqual([]);
    expect(lastT1.content).not.toMatch(/take your time|whenever you'?re ready|no rush/i);

    const t2 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'I run an interior design studio in Abuja where clients view past rooms and book consultations',
      }),
    });
    expect(t2.status).toBe(200);
    const d2 = (await t2.json()) as {
      session: { readinessPercent: number; extractedSpec: ExtractedSpec };
    };
    expect(d2.session.readinessPercent).toBe(70);
    expect(d2.session.extractedSpec.scopingPillars?.idea).toBe(true);
    expect(d2.session.extractedSpec.scopingPillars?.actions).toBe(true);
  });

  it('never falsely stalls valid 2-word domains or actions like "Interior design", "Law firm", or "View gallery"', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: '' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let call = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      call += 1;
      if (call === 1) {
        return mockOpenRouterScopingJson({
          r: ['An interior design website puts your work front and center.', 'What should visitors mainly do when they land on it?'],
          q: [],
          c: { idea: true, actions: false, access: false, name: false },
          n: '',
          ind: 'Interior Design',
          plt: 'Mobile-First Web Platform',
          s: 'Interior design business website.',
          m: ['Project Showcase', 'Contact Form'],
        });
      }
      return mockOpenRouterScopingJson({
        r: ['A clean gallery showcase keeps past projects easy to browse.', 'Will visitors pay anything online or is no payment needed?'],
        q: ['Pay online', 'Bank transfer', 'No payment needed'],
        c: { idea: true, actions: true, access: false, name: false },
        n: '',
        ind: 'Interior Design',
        plt: 'Mobile-First Web Platform',
        s: 'Interior design website where visitors browse a project gallery.',
        m: ['Project Gallery', 'Inquiry Desk'],
      });
    });

    const t1 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Interior design' }),
    });
    const d1 = (await t1.json()) as { session: { readinessPercent: number; extractedSpec: ExtractedSpec } };
    expect(d1.session.readinessPercent).toBe(48);
    expect(d1.session.extractedSpec.scopingPillars?.idea).toBe(true);

    const t2 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'View gallery' }),
    });
    const d2 = (await t2.json()) as { session: { readinessPercent: number; extractedSpec: ExtractedSpec } };
    expect(d2.session.readinessPercent).toBe(70);
    expect(d2.session.extractedSpec.scopingPillars?.actions).toBe(true);
  });

  it('preserves real ₦5,000 prices and AI-chosen palette on paid blueprints while allowing transfer/receipt/History on free apps', async () => {
    const paidCreate = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: 'Laundry' }),
    });
    const { session: paidSession } = (await paidCreate.json()) as { session: { id: string } };

    let step = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      step += 1;
      if (step === 1) {
        return mockOpenRouterScopingJson({
          r: ['Brief recorded for FreshPress Lagos.', 'Open your preview below.'],
          q: [],
          c: { idea: true, actions: true, access: true, name: true },
          n: 'FreshPress Lagos',
          ind: 'Laundry & Dry Cleaning',
          plt: 'Mobile-First Web Platform',
          s: 'Lagos laundry pickup and wash-and-fold booking website with online payment.',
          m: ['Wash & Fold', 'Pickup Tracker', 'Online Checkout'],
        });
      }
      return mockOpenRouterScopingJson({
        pal: 'royal_amber',
        tag: 'Fast doorstep laundry pickup in Lagos',
        sub: 'LAGOS LAUNDRY',
        hero: 'Book Wash & Fold Pickup Today',
        tags: ['Pickup', 'Lagos', 'Express'],
        pil: [
          { t: 'Same-Day Pickup', s: 'Riders collect at your door' },
          { t: 'Wash & Press', s: 'Clean folded clothes fast' },
          { t: 'Order Alerts', s: 'Live WhatsApp delivery updates' },
        ],
        sec: 'Popular Bundles',
        tabs: ['Bundles', 'Express', 'Orders'],
        cta: 'Book Pickup',
        tiles: [
          { t: 'Weekly Wash Bundle', s: 'Up to 15 everyday items', p: '₦5,000', b: 'POPULAR', i: 'bag', a: 'Book' },
          { t: 'Express Suit Press', s: 'Same-day iron and press', p: '₦3,500', b: 'FAST', i: 'bolt', a: 'Book' },
          { t: 'Duvet Deep Clean', s: 'Fresh king-size wash', p: '₦8,000', b: 'CARE', i: 'home', a: 'Book' },
          { t: 'Rider Pickup', s: 'Doorstep collection & drop', p: '₦1,500', b: 'LIVE', i: 'truck', a: 'Track' },
        ],
        mh: 'Active Laundry',
        rows: [
          { l: 'Weekly Bundle', v: '₦5,000 Paid' },
          { l: 'Rider Status', v: 'En Route' },
        ],
        sc: [
          { t: 'ORDER APPROVAL', d: 'Approve incoming laundry pickups fast.', items: ['Approve', 'Hold'] },
          { t: 'RECORDS & ALERTS', d: 'Keep full order logs.', items: ['History', 'Users'] },
        ],
      });
    });

    await callWorker(`/api/sessions/${paidSession.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'FreshPress Lagos website for customers to book laundry pickup and pay online via card.',
      }),
    });

    const paidBpRes = await callWorker(`/api/sessions/${paidSession.id}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    const paidBp = (await paidBpRes.json()) as {
      session: {
        previewBlueprint: {
          architecture?: {
            palette: string;
            tiles: Array<{ title: string; priceOrMeta?: string }>;
            mobileScreen: { rows: Array<{ label: string; value?: string }> };
            systemCards: Array<{ items: string[] }>;
          };
        };
      };
    };
    expect(paidBp.session.previewBlueprint.architecture?.palette).toBe('royal_amber');
    expect(paidBp.session.previewBlueprint.architecture?.tiles[0]?.priceOrMeta).toBe('₦5,000');
    expect(paidBp.session.previewBlueprint.architecture?.mobileScreen.rows[0]?.value).toBe('₦5,000 Paid');
    expect(paidBp.session.previewBlueprint.architecture?.systemCards[2]?.items).toEqual(['History', 'Users']);

    vi.restoreAllMocks();
    const freeCreate = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: 'Club Shuttle' }),
    });
    const { session: freeSession } = (await freeCreate.json()) as { session: { id: string } };

    let freeStep = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      freeStep += 1;
      if (freeStep === 1) {
        return mockOpenRouterScopingJson({
          r: ['Brief recorded for Ikoyi Shuttle.', 'Open your preview below.'],
          q: [],
          c: { idea: true, actions: true, access: true, name: true },
          n: 'Ikoyi Shuttle',
          ind: 'Private Shuttle Coordination',
          plt: 'Mobile-First Web Platform',
          s: 'Private club shuttle schedule where secretary approves members manually.',
          m: ['Airport Transfer', 'Pickup Receipt', 'Member Roster'],
        });
      }
      return mockOpenRouterScopingJson({
        pal: 'forest_emerald',
        tag: 'Coordinate private club shuttle rides',
        sub: 'CLUB SHUTTLE',
        hero: 'Book Club Airport Transfer Easily',
        tags: ['Shuttle', 'Members', 'Free'],
        sec: 'Shuttle Services',
        tabs: ['Rides', 'Schedule', 'Passes'],
        cta: 'Book Shuttle',
        tiles: [
          { t: 'Airport Transfer', s: 'Scheduled member airport drop', p: 'Open', b: 'FREE', i: 'truck', a: 'Book' },
          { t: 'Pickup Receipt', s: 'Digital boarding confirmation pass', p: 'Live', b: 'PASS', i: 'file', a: 'Open' },
        ],
        mh: 'Member Pass',
        rows: [
          { l: 'Airport Transfer', v: 'Confirmed' },
          { l: 'Pickup Receipt', v: 'Issued' },
        ],
        sc: [
          { t: 'MEMBER APPROVAL', d: 'Secretary approves riders.', items: ['Approve', 'Hold'] },
          { t: 'RIDE LOGS', d: 'Track completed rides.', items: ['History', 'Calendar'] },
        ],
      });
    });

    await callWorker(`/api/sessions/${freeSession.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'Ikoyi Shuttle website for private airport transfer rides where the secretary approves members manually.',
      }),
    });

    const freeBpRes = await callWorker(`/api/sessions/${freeSession.id}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    const freeBp = (await freeBpRes.json()) as {
      session: {
        previewBlueprint: {
          architecture?: {
            tiles: Array<{ title: string }>;
            systemCards: Array<{ title: string; items: string[] }>;
          };
        };
      };
    };
    const freeSerialized = JSON.stringify(freeBp.session.previewBlueprint);
    expect(freeSerialized).not.toMatch(/Paystack/i);
    expect(freeBp.session.previewBlueprint.architecture?.tiles[0]?.title).toBe('Airport Transfer');
    expect(freeBp.session.previewBlueprint.architecture?.tiles[1]?.title).toBe('Pickup Receipt');
    expect(freeBp.session.previewBlueprint.architecture?.systemCards[2]?.items).toEqual(['History', 'Calendar']);
  });

  it('does not treat "free delivery" as payment answered, catches repeated "What is the main thing" questions, keeps ₦ on pay-at-desk apps, and filters stray lowercase icon keys', async () => {
    // 1. "free delivery" must NOT mark access=true; repeated "What is the main thing..." advances to Pillar 3
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: 'Retail' }),
    });
    const { session } = (await createRes.json()) as { session: { id: string } };

    let step = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      step += 1;
      if (step === 1) {
        return mockOpenRouterScopingJson({
          r: ['What is the main thing people or staff will do inside this website?'],
          q: [],
          c: { idea: true, actions: false, access: false, name: false },
          n: '',
          ind: 'Bakery & Orders',
          plt: 'Mobile-First Web Platform',
          s: 'Bakery website.',
          m: ['Catalog', 'Orders', 'Delivery'],
        });
      }
      if (step === 2) {
        return mockOpenRouterScopingJson({
          r: ['What is the main thing people or staff will do inside this website?'],
          q: [],
          c: { idea: true, actions: false, access: false, name: false },
          n: '',
          ind: 'Bakery & Orders',
          plt: 'Mobile-First Web Platform',
          s: 'Bakery website with free delivery options.',
          m: ['Catalog', 'Orders', 'Delivery'],
        });
      }
      return mockOpenRouterScopingJson({
        r: ['Book appointments and pay at the clinic desk.'],
        q: [],
        c: { idea: true, actions: true, access: true, name: true },
        n: 'Lekki Clinic',
        ind: 'Healthcare Clinic',
        plt: 'Mobile-First Web Platform',
        s: 'Clinic booking site where patients pay at the clinic desk.',
        m: ['Booking', 'Desk Pay', 'Records'],
      });
    });

    const t1 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'I run a small bakery website in Abuja' }),
    });
    const d1 = (await t1.json()) as { session: { readinessPercent: number } };
    expect(d1.session.readinessPercent).toBe(48);

    // "free delivery" is NOT a payment answer -> must advance only to 70% (not 88% naming!) via repeatedActionsQuestion
    const t2 = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Customers browse cakes and request free delivery' }),
    });
    const d2 = (await t2.json()) as {
      session: { readinessPercent: number; extractedSpec: { scopingPillars?: { access: boolean } } };
      messages: Array<{ content: string }>;
    };
    expect(d2.session.readinessPercent).toBe(70);
    expect(d2.session.extractedSpec.scopingPillars?.access).toBe(false);
    expect(d2.messages[d2.messages.length - 1].content).toMatch(/pay inside|bank transfer|no payment/i);

    // 2. "pay at the clinic" classifies as bank_transfer (keeps ₦ prices, blocks Paystack/Stripe)
    const clinicSignals = extractClientSignals(
      [{ role: 'assistant', content: 'Will people pay online, by bank transfer, or at the desk?' }],
      'Patients book online and pay at the clinic',
      {
        businessName: 'Lekki Clinic',
        projectTitle: 'Lekki Clinic',
        industry: 'Clinic',
        coreSummary: 'Clinic bookings',
        targetUsers: 'Patients',
        platforms: 'Web',
        keyModules: [],
        scopeAssuranceBadge: '',
        nigerianOperationalNotes: [],
      },
      'website'
    );
    expect(clinicSignals.paymentPref).toBe('bank_transfer');

    // 3. Per-item RAW_ICON_KEY_RE filter drops lowercase "users" while preserving "History" & "Calendar"
    const iconRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', sectorHint: 'Clinic' }),
    });
    const { session: iconSession } = (await iconRes.json()) as { session: { id: string } };

    let iconStep = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      iconStep += 1;
      if (iconStep === 1) {
        return mockOpenRouterScopingJson({
          r: ['Brief recorded for Lekki Clinic.', 'Open your preview below.'],
          q: [],
          c: { idea: true, actions: true, access: true, name: true },
          n: 'Lekki Clinic',
          ind: 'Healthcare Clinic',
          plt: 'Mobile-First Web Platform',
          s: 'Clinic booking site where patients pay at the clinic desk.',
          m: ['Consult Booking', 'Desk Payment', 'Patient Records'],
        });
      }
      return mockOpenRouterScopingJson({
        pal: 'forest_emerald',
        tag: 'Book clinic visits easily',
        sub: 'CLINIC DESK',
        hero: 'Book Your Visit Today',
        tags: ['Clinic', 'Desk Pay', 'Records'],
        sec: 'Services',
        tabs: ['Visits', 'Doctors'],
        cta: 'Book Visit',
        tiles: [
          { t: 'Consultation', s: 'Doctor checkup with Paystack option', p: '₦10,000', b: 'DESK', i: 'check', a: 'Book' },
          { t: 'Lab Test', s: 'Pay at the clinic reception', p: '₦5,000', b: 'DESK', i: 'file', a: 'Book' },
        ],
        mh: 'Visit Queue',
        rows: [{ l: 'Lab Test', v: '₦5,000' }],
        sc: [
          { t: 'RECEPTION', d: 'Check-in desk.', items: ['Check-In', 'Queue'] },
          { t: 'RECORDS', d: 'Patient logs.', items: ['History', 'users', 'Calendar'] },
        ],
      });
    });

    await callWorker(`/api/sessions/${iconSession.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Lekki Clinic website where patients book and pay at the clinic desk' }),
    });
    const iconBpRes = await callWorker(`/api/sessions/${iconSession.id}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    const iconBp = (await iconBpRes.json()) as {
      session: {
        previewBlueprint: {
          architecture?: {
            tiles: Array<{ title: string; priceOrMeta: string }>;
            systemCards: Array<{ items: string[] }>;
          };
        };
      };
    };
    const iconSerialized = JSON.stringify(iconBp.session.previewBlueprint);
    expect(iconSerialized).not.toMatch(/Paystack/i);
    expect(iconBp.session.previewBlueprint.architecture?.tiles[1]?.priceOrMeta).toBe('₦5,000');
    expect(iconBp.session.previewBlueprint.architecture?.systemCards[2]?.items).toEqual(['History', 'Calendar']);
  });

  it('allows admin to delete a single session or wipe all user data while preserving platform_config and R2 audio', async () => {
    // Reject unauthenticated calls
    const unauthOne = await callWorker('/api/admin/sessions/fake-id', { method: 'DELETE' });
    expect(unauthOne.status).toBe(401);
    const unauthAll = await callWorker('/api/admin/data', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE_ALL_USER_DATA' }),
    });
    expect(unauthAll.status).toBe(401);

    // Seed 2 sessions + 1 R2 proof + 1 R2 audio asset
    const s1Res = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', visitorId: 'vis-del-1' }),
    });
    const { session: s1 } = (await s1Res.json()) as { session: { id: string } };
    const s2Res = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', visitorId: 'vis-keep-2' }),
    });
    const { session: s2 } = (await s2Res.json()) as { session: { id: string } };

    // Seed telemetry attached to s1 and s2
    await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: s1.id,
        visitorId: 'vis-del-1',
        events: [{ eventId: 'ev-del-1', actionName: 'viewed_landing', category: 'navigation', step: 'entry' }],
      }),
    });
    await callWorker('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: s2.id,
        visitorId: 'vis-keep-2',
        events: [{ eventId: 'ev-keep-2', actionName: 'viewed_landing', category: 'navigation', step: 'entry' }],
      }),
    });

    // Put a proof image and an audio file in R2
    await env.MEDIA_BUCKET.put('proofs/test-wipe-proof.png', new Uint8Array([1, 2, 3]));
    await env.MEDIA_BUCKET.put('audio/keep-me.mp3', new Uint8Array([4, 5, 6]));

    // Delete ONLY s1
    const delOneRes = await callWorker(`/api/admin/sessions/${s1.id}`, {
      method: 'DELETE',
      headers: { 'x-admin-passcode': 'aliax-admin-2026' },
    });
    expect(delOneRes.status).toBe(200);
    const delOne = (await delOneRes.json()) as { ok: boolean; deletedCounts: { sessions: number; messages: number; telemetry: number } };
    expect(delOne.ok).toBe(true);
    expect(delOne.deletedCounts.sessions).toBe(1);
    expect(delOne.deletedCounts.messages).toBeGreaterThanOrEqual(3);
    expect(delOne.deletedCounts.telemetry).toBeGreaterThanOrEqual(1);

    // s1 is gone (404), s2 still exists (200)
    expect((await callWorker(`/api/sessions/${s1.id}`)).status).toBe(404);
    expect((await callWorker(`/api/sessions/${s2.id}`)).status).toBe(200);

    // Reject wipe-all without exact confirmation string
    const badConfirm = await callWorker('/api/admin/data', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': 'aliax-admin-2026' },
      body: JSON.stringify({ confirm: 'NOPE' }),
    });
    expect(badConfirm.status).toBe(400);

    // Wipe ALL remaining user data
    const wipeRes = await callWorker('/api/admin/data', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'x-admin-passcode': 'aliax-admin-2026' },
      body: JSON.stringify({ confirm: 'DELETE_ALL_USER_DATA' }),
    });
    expect(wipeRes.status).toBe(200);
    const wipe = (await wipeRes.json()) as { ok: boolean; deletedCounts: { sessions: number; r2Proofs: number } };
    expect(wipe.ok).toBe(true);
    expect(wipe.deletedCounts.sessions).toBeGreaterThanOrEqual(1);
    expect(wipe.deletedCounts.r2Proofs).toBeGreaterThanOrEqual(1);

    // Overview is completely empty, s2 is gone, config still exists, R2 proof deleted, R2 audio preserved
    const afterOverview = (await (
      await callWorker('/api/admin/overview', {
        headers: { 'x-admin-passcode': 'aliax-admin-2026' },
      })
    ).json()) as { metrics: { totalSessions: number } };
    expect(afterOverview.metrics.totalSessions).toBe(0);
    expect((await callWorker(`/api/sessions/${s2.id}`)).status).toBe(404);
    expect((await callWorker('/api/config')).status).toBe(200);
    expect(await env.MEDIA_BUCKET.get('proofs/test-wipe-proof.png')).toBeNull();
    expect(await env.MEDIA_BUCKET.get('audio/keep-me.mp3')).not.toBeNull();
  });

  it('saves warmupContext into sector_hint and forwards ctx= to OpenRouter without mutating the user message text', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', visitorId: 'vis-warmup-ctx' }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string } };

    let capturedSystem = '';
    let capturedUserPrompt = '';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      const payload = JSON.parse(String(init?.body || '{}')) as {
        messages?: Array<{ role: string; content: string }>;
      };
      capturedSystem = payload.messages?.find((m) => m.role === 'system')?.content || '';
      const lastUser = [...(payload.messages || [])].reverse().find((m) => m.role === 'user');
      capturedUserPrompt = lastUser?.content || '';
      return mockOpenRouterScopingJson({
        r: ['Wigs and hair extensions storefront is clear.', 'Will customers pay online, by bank transfer, or cash on delivery?'],
        q: ['Online card/transfer', 'Bank transfer only', 'Cash on delivery'],
        c: { idea: true, actions: true, access: false, name: false },
        n: '',
        ind: 'Beauty & Hair Store',
        plt: 'Mobile-First Web Store',
        s: 'Online storefront for selling wigs and hair extensions in Lagos.',
        m: ['Product Catalog', 'Cart & Checkout', 'Delivery Notes'],
      });
    });

    const userText = 'Wigs and hair in Lagos';
    const warmupContext = 'A Business or Service · Yes, starting fresh · Sell or Take Orders';
    const msgRes = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: userText, warmupContext }),
    });
    expect(msgRes.status).toBe(200);
    const msgData = (await msgRes.json()) as {
      session: { readinessPercent: number };
      messages: Array<{ role: string; content: string }>;
    };

    // Visible user message bubble stays completely clean (no bracket tags or ctx prefix)
    const savedUserMsg = msgData.messages.filter((m) => m.role === 'user').pop();
    expect(savedUserMsg?.content).toBe(userText);

    // D1 sector_hint stores the warmupContext when previously empty
    const row = await env.DB.prepare('SELECT sector_hint FROM project_sessions WHERE id = ?')
      .bind(session.id)
      .first<{ sector_hint: string }>();
    expect(row?.sector_hint).toBe(warmupContext);

    // OpenRouter prompt receives |ctx= and system rule saying typed words override ctx=
    expect(capturedSystem).toContain("user's typed words ALWAYS override ctx=");
    expect(capturedUserPrompt).toContain(`|ctx=${warmupContext}`);
    expect(capturedUserPrompt.endsWith(`\n${userText}`)).toBe(true);
    expect(msgData.session.readinessPercent).toBe(70);
  });

  it('remains backward-compatible when warmupContext is omitted and omits ctx= from the prompt', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', visitorId: 'vis-warmup-none' }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string } };

    let capturedUserPrompt = '';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      const payload = JSON.parse(String(init?.body || '{}')) as {
        messages?: Array<{ role: string; content: string }>;
      };
      const lastUser = [...(payload.messages || [])].reverse().find((m) => m.role === 'user');
      capturedUserPrompt = lastUser?.content || '';
      return mockOpenRouterScopingJson({
        r: ['An offline school exam app is clear.', 'How will students get access to take tests?'],
        q: ['School-issued PINs', 'Student accounts'],
        c: { idea: true, actions: true, access: false, name: false },
        n: '',
        ind: 'Education & Offline CBT',
        plt: 'Android App & Lab PCs',
        s: 'Offline school CBT app for past exam practice.',
        m: ['Offline Exam Runner', 'Past Question Bank', 'Result Review'],
      });
    });

    const userText = 'Offline CBT app for our secondary school students';
    const msgRes = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: userText }),
    });
    expect(msgRes.status).toBe(200);
    const row = await env.DB.prepare('SELECT sector_hint FROM project_sessions WHERE id = ?')
      .bind(session.id)
      .first<{ sector_hint: string }>();
    expect(row?.sector_hint).toBe('');
    expect(capturedUserPrompt).not.toContain('|ctx=');
    expect(capturedUserPrompt.endsWith(`\n${userText}`)).toBe(true);
  });

  it('routes confidential NDA / existing-app rescue onto Track B (audit_nda) with no fake name and $0 wireframe preview skip', async () => {
    const createRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'both', visitorId: 'vis-audit-nda' }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: { id: string } };

    let fetchCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      fetchCount += 1;
      if (fetchCount === 1) {
        return mockOpenRouterScopingJson({
          r: [
            'We sign a 1-page written confidentiality agreement before reviewing private code or specs.',
            'Do you have access to the existing source code or admin login, and what needs attention most right now?',
          ],
          q: ['I have the source code', 'Live site/app only', 'Need NDA before sharing'],
          ready: false,
          ind: 'Existing App Rescue',
          plt: 'Website, Android & iOS',
          s: 'Confidential 80%-built social platform needing bug fixes and new features.',
          m: ['Written NDA Protection', 'Codebase & Bug Audit', 'Feature Upgrade Plan'],
        });
      }
      return mockOpenRouterScopingJson({
        r: [
          'Your confidential engineering brief is recorded.',
          'Review your NDA and audit summary below to begin.',
        ],
        q: [],
        ready: true,
        ind: 'Existing App Rescue',
        plt: 'Website, Android & iOS',
        s: 'Confidential 80%-built social platform with source code access ready for NDA review.',
        m: ['Written NDA Protection', 'Codebase & Bug Audit', 'Feature Upgrade Plan'],
      });
    });

    // Turn 1: confidential existing app (Abraham's exact scenario)
    const t1Res = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'It is confidential and already built to 80%, fix bugs and add new features',
        warmupContext: 'A New Idea · Fixing or upgrading an existing one · Existing Project / NDA',
      }),
    });
    expect(t1Res.status).toBe(200);
    const t1 = (await t1Res.json()) as {
      session: {
        readinessPercent: number;
        isReadyForPreview: boolean;
        extractedSpec: { scopingTrack?: string; businessName: string };
      };
    };
    expect(t1.session.extractedSpec.scopingTrack).toBe('audit_nda');
    expect(t1.session.extractedSpec.businessName).toBe('');
    expect(t1.session.readinessPercent).toBe(65);
    expect(t1.session.isReadyForPreview).toBe(false);

    // Turn 2: answers source code access -> 100% ready without ever asking for a fake name
    const t2Res = await callWorker(`/api/sessions/${session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'I have the source code' }),
    });
    expect(t2Res.status).toBe(200);
    const t2 = (await t2Res.json()) as {
      session: {
        readinessPercent: number;
        isReadyForPreview: boolean;
        extractedSpec: { scopingTrack?: string; businessName: string };
      };
    };
    expect(t2.session.extractedSpec.scopingTrack).toBe('audit_nda');
    expect(t2.session.extractedSpec.businessName).toBe('');
    expect(t2.session.readinessPercent).toBe(100);
    expect(t2.session.isReadyForPreview).toBe(true);
    expect(fetchCount).toBe(2);

    // Generate preview on Track B runs 1 fast AI executive summary call (no wireframe blueprint)
    const prevRes = await callWorker(`/api/sessions/${session.id}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    expect(prevRes.status).toBe(200);
    const prevData = (await prevRes.json()) as {
      session: { hasPreview: boolean; previewBlueprint: unknown; extractedSpec: { scopingTrack?: string } };
    };
    expect(prevData.session.hasPreview).toBe(true);
    expect(prevData.session.previewBlueprint).toBeNull();
    expect(prevData.session.extractedSpec.scopingTrack).toBe('audit_nda');
    expect(fetchCount).toBe(3); // 1 executive summary call, zero wireframe calls!

    // Optional Track A NDA-first toggle routes a fresh-idea Turn 1 cleanly onto Track B too
    const freshNdaRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', visitorId: 'vis-fresh-nda-toggle' }),
    });
    const { session: freshNda } = (await freshNdaRes.json()) as { session: { id: string } };
    const freshTurn = await callWorker(`/api/sessions/${freshNda.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'Fintech savings platform',
        warmupContext:
          'A New Idea · Yes, starting fresh · Something Else · Confidential NDA First (audit_nda)',
      }),
    });
    expect(freshTurn.status).toBe(200);
    const freshData = (await freshTurn.json()) as {
      session: { extractedSpec: { scopingTrack?: string; businessName: string } };
    };
    expect(freshData.session.extractedSpec.scopingTrack).toBe('audit_nda');
    expect(freshData.session.extractedSpec.businessName).toBe('');
    expect(freshData.session.projectTitle).toBe('');
  });

  it('guards Track B against stalling, avoids bare "confidential" false positives, allows Turn 1 completion with Step 3 access ctx, and uses Confidential Setup narration', async () => {
    // 1. Bare "confidential whistleblowing app" stays on Track A (new_build)
    const wbRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', visitorId: 'vis-whistle' }),
    });
    const { session: wbSession } = (await wbRes.json()) as { session: { id: string } };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      return mockOpenRouterScopingJson({
        r: ['An anonymous reporting app is clear.', 'Who will review submitted reports?'],
        q: ['HR team', 'Admin desk'],
        c: { idea: true, actions: true, access: false, name: false },
        n: '',
        ind: 'Anonymous Reporting',
        plt: 'Android & iOS App',
        s: 'Mobile app for confidential whistleblowing reports.',
        m: ['Anonymous Reports', 'Admin Review Desk'],
      });
    });
    const wbTurn = await callWorker(`/api/sessions/${wbSession.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'I want to build a confidential whistleblowing app for employees',
      }),
    });
    expect(wbTurn.status).toBe(200);
    const wbData = (await wbTurn.json()) as {
      session: { extractedSpec: { scopingTrack?: string } };
    };
    expect(wbData.session.extractedSpec.scopingTrack).not.toBe('audit_nda');

    // 2. Explicit NDA + Step 3 code access context finishes cleanly on Turn 1 with empty projectTitle
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      return mockOpenRouterScopingJson({
        r: [
          'Your confidential project details are recorded.',
          'Open your confidential project file below to proceed.',
        ],
        q: [],
        ready: true,
        ind: 'Existing App Rescue',
        plt: 'Android & iOS App',
        s: 'Confidential existing app takeover needing bug fixes.',
        m: ['Written NDA Protection', 'Codebase & Bug Audit', 'Feature Completion Plan'],
      });
    });
    const aRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', visitorId: 'vis-trackb-polish' }),
    });
    const { session: aSession } = (await aRes.json()) as { session: { id: string } };

    // Turn 1 stalling ("wait") must NOT mark Track B ready
    const stall1 = await callWorker(`/api/sessions/${aSession.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'wait',
        warmupContext:
          "Fixing or upgrading an existing one · Fix bugs & finish what's left · Private — need NDA first (audit_nda)",
      }),
    });
    expect(stall1.status).toBe(200);
    const s1Data = (await stall1.json()) as {
      session: { isReadyForPreview: boolean; projectTitle: string; extractedSpec: { scopingTrack?: string } };
    };
    expect(s1Data.session.extractedSpec.scopingTrack).toBe('audit_nda');
    expect(s1Data.session.isReadyForPreview).toBe(false);
    expect(s1Data.session.projectTitle).toBe('');

    // Turn 2 stalling ("let me think") must STILL NOT force ready=true
    const stall2 = await callWorker(`/api/sessions/${aSession.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'let me think' }),
    });
    expect(stall2.status).toBe(200);
    const s2Data = (await stall2.json()) as {
      session: { isReadyForPreview: boolean; projectTitle: string };
    };
    expect(s2Data.session.isReadyForPreview).toBe(false);
    expect(s2Data.session.projectTitle).toBe('');

    // Real Track B description with Step 3 access ctx marks ready immediately (empty projectTitle)
    const fastRes = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'both', visitorId: 'vis-trackb-turn1-ready' }),
    });
    const { session: fastSession } = (await fastRes.json()) as { session: { id: string } };
    const fastTurn = await callWorker(`/api/sessions/${fastSession.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'It is confidential, need NDA before sharing details on bug fixes',
        warmupContext:
          "Fixing or upgrading an existing one · Fix bugs & finish what's left · Private — need NDA first (audit_nda)",
      }),
    });
    expect(fastTurn.status).toBe(200);
    const fastData = (await fastTurn.json()) as {
      session: {
        isReadyForPreview: boolean;
        readinessPercent: number;
        projectTitle: string;
        extractedSpec: { scopingTrack?: string };
      };
    };
    expect(fastData.session.extractedSpec.scopingTrack).toBe('audit_nda');
    expect(fastData.session.isReadyForPreview).toBe(true);
    expect(fastData.session.readinessPercent).toBe(100);
    expect(fastData.session.projectTitle).toBe('');

    // Post-ready note via /messages returns Track B copy (no "updated layout")
    const noteRes = await callWorker(`/api/sessions/${fastSession.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Built with Flutter and Firebase' }),
    });
    expect(noteRes.status).toBe(200);
    const noteData = (await noteRes.json()) as {
      messages: Array<{ role: string; content: string }>;
      engineSource?: string;
    };
    const lastReplies = noteData.messages.slice(-2).map((m) => m.content).join(' ');
    expect(noteData.engineSource).toBe('fast_path');
    expect(lastReplies).toContain('Note saved for your confidential project file.');
    expect(lastReplies).not.toMatch(/updated layout/i);

    // Korapay /api/payments/init narration uses "Confidential Setup" (never "Stage-1 Setup")
    const payRes = await callWorker('/api/payments/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: fastSession.id, channel: 'bank_transfer' }),
    });
    expect(payRes.status).toBe(200);
    const payData = (await payRes.json()) as { narration: string };
    expect(payData.narration).toContain('Confidential Setup');
    expect(payData.narration).not.toContain('Stage-1 Setup');
  });

  it('supports deterministic submit-brief for Track A (1-call name invention + explicit paymentPref) and Track B (1-call summary + 503 fallback) plus early preview unlock', async () => {
    // 1. Track A: submit-brief with pickNameForMe + Free / No payment needed
    const createA = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'website', visitorId: 'vis-brief-a' }),
    });
    const { session: sA } = (await createA.json()) as { session: { id: string } };

    let aiCallsA = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('https://openrouter.ai/')) throw new Error(`Unexpected fetch: ${url}`);
      aiCallsA += 1;
      const body = JSON.parse(String(init?.body || '{}')) as {
        messages?: Array<{ role: string; content: string }>;
      };
      const userPrompt = body.messages?.[body.messages.length - 1]?.content || '';
      expect(userPrompt).toContain('brand=|');
      expect(userPrompt).toContain('payment=no_payment');
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  bn: 'Campus Roots',
                  pal: 'forest_emerald',
                  tag: 'Student community directory',
                  sub: 'STUDENT HUB',
                  hero: 'Find Verified Campus Clubs Fast',
                  tags: ['Clubs', 'Events', 'Open'],
                  pil: [
                    { t: 'Easy Discovery', s: 'Browse active clubs' },
                    { t: 'Live Events', s: 'See weekly meetups' },
                    { t: 'Member Roster', s: 'Join with campus ID' },
                  ],
                  sec: 'Directory',
                  tabs: ['Clubs', 'Events', 'Notices'],
                  cta: 'Join Club',
                  tiles: [
                    { t: 'Tech Society', s: 'Coding workshops weekly', p: 'Open', b: 'OPEN', i: 'users', a: 'Open' },
                    { t: 'Drama Troupe', s: 'Stage rehearsals Friday', p: 'Live', b: 'LIVE', i: 'calendar', a: 'View' },
                    { t: 'Debate Club', s: 'Campus rounds monthly', p: 'Daily', b: 'JOIN', i: 'book', a: 'Join' },
                    { t: 'Study Circle', s: 'Peer exam revision', p: 'Free', b: 'FREE', i: 'check', a: 'Open' },
                  ],
                  mh: 'Club Feed',
                  rows: [
                    { l: 'Tech Meetup', v: 'Today' },
                    { l: 'Drama Audition', v: 'Tomorrow' },
                    { l: 'Debate Round', v: 'Fri' },
                    { l: 'Study Hall', v: 'Open' },
                  ],
                  sc: [
                    { t: 'MEMBER APPROVAL', d: 'Admins approve campus club signups quickly.', items: ['Approve', 'Hold'] },
                    { t: 'CLUB NOTICES', d: 'Keep member alerts and event records synced.', items: ['Event History', 'Notice Board'] },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const briefA = await callWorker(`/api/sessions/${sA.id}/submit-brief`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intent: 'Build something new',
        ideaText: 'Free campus club directory for students',
        paymentOrGoal: 'Free / No payment needed',
        pickNameForMe: true,
        scopingTrack: 'standard',
      }),
    });
    expect(briefA.status).toBe(200);
    const briefAData = (await briefA.json()) as {
      session: { isReadyForPreview: boolean; extractedSpec: { paymentPref?: string; pickNameForMe?: boolean } };
    };
    expect(briefAData.session.isReadyForPreview).toBe(true);
    expect(briefAData.session.extractedSpec.paymentPref).toBe('no_payment');
    expect(briefAData.session.extractedSpec.pickNameForMe).toBe(true);
    expect(aiCallsA).toBe(0); // Zero AI calls during structured brief!

    const prevA = await callWorker(`/api/sessions/${sA.id}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    expect(prevA.status).toBe(200);
    const prevAData = (await prevA.json()) as {
      session: {
        projectTitle: string;
        slug: string;
        extractedSpec: { businessName: string };
        previewBlueprint: { brandName: string };
      };
    };
    expect(aiCallsA).toBe(1); // Strictly 1 AI call total!
    expect(prevAData.session.extractedSpec.businessName).toBe('Campus Roots');
    expect(prevAData.session.projectTitle).toBe('Campus Roots');
    expect(prevAData.session.previewBlueprint.brandName).toBe('Campus Roots');
    expect(prevAData.session.slug).toContain('campus-roots');
    expect(JSON.stringify(prevAData.session.previewBlueprint)).not.toMatch(/Paystack|₦/i);

    // Early WhatsApp unlock at preview_ready sets contactCaptured without moving funnel_step into Stage 4
    const unlockA = await callWorker(`/api/sessions/${sA.id}/funnel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        notifMethod: 'whatsapp',
        notifContact: '08031234567',
        notifDisplay: '+234 803 123 4567',
        contactCaptured: true,
        funnelStep: 'preview_ready',
      }),
    });
    expect(unlockA.status).toBe(200);
    const unlockData = (await unlockA.json()) as {
      session: { contactCaptured: boolean; funnelStep: string; notifContact: string };
    };
    expect(unlockData.session.contactCaptured).toBe(true);
    expect(unlockData.session.funnelStep).toBe('preview_ready');
    expect(unlockData.session.notifContact).toBe('2348031234567');

    // 2. Track B: 1-call executive summary succeeds cleanly, then 503 falls back cleanly
    vi.restoreAllMocks();
    const createB = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'both', visitorId: 'vis-brief-b' }),
    });
    const { session: sB } = (await createB.json()) as { session: { id: string } };
    await callWorker(`/api/sessions/${sB.id}/submit-brief`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intent: 'Fix or upgrade an existing one',
        ideaText: 'app is 80% bult, fix login bugs and finish checkout',
        paymentOrGoal: "Fix bugs & finish what's left",
        scopingTrack: 'audit_nda',
      }),
    });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      mockOpenRouterScopingJson({
        ind: 'Existing Platform Rescue',
        plt: 'Web & Mobile App',
        s: 'Confidential technical review covering login diagnostics and checkout completion under written NDA.',
        m: ['Written NDA Protection', 'Login Bug Diagnostics', 'Checkout Completion Plan', 'Fixed Timeline & Cost'],
      })
    );
    const prevB = await callWorker(`/api/sessions/${sB.id}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    expect(prevB.status).toBe(200);
    const prevBData = (await prevB.json()) as {
      usedFallback: boolean;
      session: { projectTitle: string; extractedSpec: { coreSummary: string; keyModules: string[]; businessName: string } };
    };
    expect(prevBData.usedFallback).toBe(false);
    expect(prevBData.session.projectTitle).toBe('');
    expect(prevBData.session.extractedSpec.businessName).toBe('');
    expect(prevBData.session.extractedSpec.coreSummary).toContain('login diagnostics');
    expect(prevBData.session.extractedSpec.keyModules).toContain('Login Bug Diagnostics');

    // Track B 503 fallback test
    vi.restoreAllMocks();
    const createBFail = await callWorker('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectType: 'mobile_app', visitorId: 'vis-brief-b-503' }),
    });
    const { session: sBF } = (await createBFail.json()) as { session: { id: string } };
    await callWorker(`/api/sessions/${sBF.id}/submit-brief`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intent: 'Build something new',
        ideaText: 'Confidential fintech tool',
        paymentOrGoal: 'Confidential New Project (NDA)',
        scopingTrack: 'audit_nda',
      }),
    });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(JSON.stringify({ error: { message: 'Service Unavailable 503' } }), { status: 503 })
    );
    const prevBFail = await callWorker(`/api/sessions/${sBF.id}/generate-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegenerate: false }),
    });
    expect(prevBFail.status).toBe(200);
    const prevBFailData = (await prevBFail.json()) as {
      usedFallback: boolean;
      session: { projectTitle: string; extractedSpec: { scopingTrack?: string; keyModules: string[] } };
    };
    expect(prevBFailData.usedFallback).toBe(true);
    expect(prevBFailData.session.projectTitle).toBe('');
    expect(prevBFailData.session.extractedSpec.scopingTrack).toBe('audit_nda');
    expect(prevBFailData.session.extractedSpec.keyModules.length).toBeGreaterThanOrEqual(3);
  });
});
