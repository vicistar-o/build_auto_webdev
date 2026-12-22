import { describe, expect, it } from 'vitest';
import { buildPaidWhatsAppReceiptText, isAuditNdaSession } from '../src/lib/receiptCard';
import type { ProjectSessionDTO, PublicPlatformConfig } from '../src/types';

const baseConfig: PublicPlatformConfig = {
  commitmentFee: 5000,
  standardAnchorFee: 25000,
  textGateEnabled: false,
  audioEnabled: true,
  simulatedFailureEnabled: false,
  audioUrl: '/audio/final-cta-ng.mp3',
  adminWhatsapp: '2347081912104',
  leadEngineerName: 'Victor Ogazie',
  companyName: 'Aliax Services',
  cacNumber: 'BN 9763151',
  korapayPublicKey: '',
  hasLiveKorapayKey: false,
  fallbackBankName: 'Access Bank',
  fallbackAccountNumber: '1483504360',
  fallbackAccountName: 'Victor Chiemerie Ogazie (Aliax Services)',
};

function makeSession(overrides: Partial<ProjectSessionDTO> = {}): ProjectSessionDTO {
  return {
    id: 'sess-test-1',
    referenceCode: 'ALX-1234',
    slug: 'project-alpha-alx-1234',
    projectType: 'both',
    sectorHint: '',
    visitorCountry: 'NG',
    turnCount: 2,
    readinessPercent: 100,
    isReadyForPreview: true,
    extractedSpec: {
      businessName: '',
      projectTitle: '',
      industry: 'Existing System & NDA Audit',
      coreSummary: 'Confidential codebase review and bug fixes.',
      targetUsers: 'Users & Admin',
      platforms: 'Website, Android & iOS',
      keyModules: ['Written NDA Protection', 'Codebase & Bug Audit'],
      scopeAssuranceBadge: 'Confidential Review',
      nigerianOperationalNotes: [],
      scopingTrack: 'new_build',
    },
    previewHtml: '',
    previewBlueprint: null,
    hasPreview: true,
    previewGenerationCount: 1,
    triggeredFeature: 'Confidential Technical Review',
    ownershipMode: 'managed_business_ownership',
    projectTitle: 'Project Alpha',
    ownerName: 'Abraham Adeoye',
    notifMethod: 'whatsapp',
    notifContact: '08031234567',
    notifDisplay: '+234 803 123 4567',
    derivedEmail: 'abraham@example.com',
    contactCaptured: true,
    funnelStep: 'final_commitment',
    maxVisitedStep: 'final_commitment',
    launchTimeline: 'As soon as possible',
    budgetRange: '₦800,000 – ₦1,200,000',
    audioQualified: true,
    paymentStatus: 'paid',
    paymentChannel: 'bank_transfer',
    paymentCurrency: 'NGN',
    paymentAmount: 5000,
    amountNgn: 5000,
    anchorAmountNgn: 25000,
    korapayReference: 'ALX-PAY-123',
    proofUrl: '',
    stage1Published: false,
    hasStage1Prototype: false,
    stage1EngineerNotes: '',
    paidAt: '2026-12-22T10:00:00.000Z',
    createdAt: '2026-12-22T09:50:00.000Z',
    updatedAt: '2026-12-22T10:00:00.000Z',
    ...overrides,
  };
}

describe('Track B (audit_nda) post-payment copy & sentinel guards', () => {
  it('detects Track B from either scopingTrack or ALIAX_AUDIT_BRIEF previewHtml sentinel', () => {
    const byTrack = makeSession({
      extractedSpec: { ...makeSession().extractedSpec, scopingTrack: 'audit_nda' },
      previewHtml: '',
    });
    const bySentinel = makeSession({
      extractedSpec: { ...makeSession().extractedSpec, scopingTrack: 'new_build' },
      previewHtml: '<!-- ALIAX_AUDIT_BRIEF -->',
    });
    const standard = makeSession({
      extractedSpec: { ...makeSession().extractedSpec, scopingTrack: 'new_build' },
      previewHtml: '{"__type":"aliax_preview_blueprint_v1"}',
    });

    expect(isAuditNdaSession(byTrack)).toBe(true);
    expect(isAuditNdaSession(bySentinel)).toBe(true);
    expect(isAuditNdaSession(standard)).toBe(false);
  });

  it('builds NDA-specific WhatsApp receipt text without mentioning clickable sample preview on Track B', () => {
    const auditSession = makeSession({
      extractedSpec: { ...makeSession().extractedSpec, scopingTrack: 'audit_nda' },
      previewHtml: '<!-- ALIAX_AUDIT_BRIEF -->',
    });
    const text = buildPaidWhatsAppReceiptText(auditSession, baseConfig);

    expect(text).toContain('written confidentiality agreement (NDA)');
    expect(text).toContain('Start Timeline: As soon as possible');
    expect(text).toContain('Project Room:');
    expect(text).not.toMatch(/clickable sample preview/i);
    expect(text).not.toMatch(/Kickoff Room:/i);
  });

  it('keeps clickable sample preview WhatsApp receipt text for Track A', () => {
    const standardSession = makeSession({
      extractedSpec: { ...makeSession().extractedSpec, scopingTrack: 'new_build' },
      previewHtml: '{"__type":"aliax_preview_blueprint_v1"}',
    });
    const text = buildPaidWhatsAppReceiptText(standardSession, baseConfig);

    expect(text).toContain('clickable sample preview');
    expect(text).toContain('Launch Timeline: As soon as possible');
    expect(text).toContain('Kickoff Room:');
  });
});
