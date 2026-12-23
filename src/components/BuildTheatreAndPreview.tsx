import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Layers,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ProjectSessionDTO, PublicPlatformConfig } from '../types';
import { patchFunnelState } from '../lib/api';
import { EngineeringMotionMark } from './BlueprintWireframeIcons';
import { InteractivePreviewCanvas } from './InteractivePreviewCanvas';
import { recordTelemetryEvent, useScrollDepthTracker } from '../lib/telemetry';
import { triggerHaptic } from '../lib/haptics';
import {
  formatPhoneDisplay,
  getDefaultDialCode,
  isNigerianPhoneComplete,
  isValidInternationalOrNgPhone,
  sanitizeNigerianPhoneInput,
} from '../lib/phoneUtils';
import { trackMetaAddToCart, trackMetaLead } from '../lib/metaPixel';
import { getLocalizedStage4Pricing } from '../lib/stage4Pricing';

function getTypeShortLabel(projectType: ProjectSessionDTO['projectType']): string {
  if (projectType === 'mobile_app') return 'MOBILE APP';
  if (projectType === 'website') return 'WEBSITE';
  return 'WEB + APP';
}

interface BuildTheatreAndPreviewProps {
  session: ProjectSessionDTO;
  config: PublicPlatformConfig;
  isBuilding: boolean;
  animateWiring?: boolean;
  onSessionUpdated?: (updated: ProjectSessionDTO) => void;
  onEnterMainSystem: (featureLabel: string) => void;
  onBackToChat: () => void;
}

function BuildLoadingTheatre({
  projectName,
  isAuditTrack,
}: {
  projectName: string;
  isAuditTrack: boolean;
}) {
  const [buildStep, setBuildStep] = useState(0);
  const [draftPercent, setDraftPercent] = useState(15);

  useEffect(() => {
    const t1 = window.setTimeout(() => setBuildStep(1), 650);
    const t2 = window.setTimeout(() => setBuildStep(2), 1450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    const start = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const progress = 1 - Math.exp(-elapsed * 0.62);
      const next = Math.min(95, Math.round(15 + (95 - 15) * progress));
      setDraftPercent(next);
      if (next < 95) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const steps = isAuditTrack
    ? [
        'Preparing written NDA protection',
        'Structuring technical review focus',
        'Drafting your confidential project file',
      ]
    : [
        `Mapping ${projectName} screens`,
        'Structuring mobile & admin controls',
        'Wiring your system blueprint',
      ];

  return (
    <section className="bpa-theatre-screen anim-stage-enter" aria-live="polite">
      <div className="bpa-theatre-card">
        <div className="bpa-theatre-top">
          <EngineeringMotionMark size={44} />
          <div className="bpa-theatre-heading-col">
            <span className="bpa-theatre-kicker">ALIAX ENGINEERING DESK</span>
            <h2 className="bpa-theatre-title">
              {isAuditTrack ? 'Drafting Confidential File' : `Drafting ${projectName}`}
            </h2>
          </div>
        </div>

        <div className="bpa-cad-sketch-box">
          <div className="bpa-cad-sketch-head">
            <div className="bpa-cad-sketch-title">
              <span className="brief-spec-pulse-dot" />
              <span>
                {isAuditTrack ? 'CONFIDENTIAL REVIEW · STRUCTURING' : 'SYSTEM BLUEPRINT · WIRING LAYOUT'}
              </span>
            </div>
            <span className="bpa-cad-percent" aria-live="off">
              {draftPercent}%
            </span>
          </div>

          <svg className="bpa-cad-svg" viewBox="0 0 360 156" fill="none" aria-hidden="true">
            <rect
              x="8"
              y="10"
              width="178"
              height="136"
              rx="8"
              stroke="#052617"
              strokeWidth="1.4"
              className="bpa-cad-draw-1"
            />
            <line x1="8" y1="28" x2="186" y2="28" stroke="#cbd5e1" strokeWidth="1.1" />
            <circle cx="19" cy="19" r="2.6" fill="#00c46a" className="bpa-cad-node-pulse" />
            <circle cx="28" cy="19" r="2.6" fill="#cbd5e1" />
            <circle cx="37" cy="19" r="2.6" fill="#cbd5e1" />
            <rect
              x="16"
              y="36"
              width="34"
              height="100"
              rx="4"
              stroke="#94a3b8"
              strokeWidth="1.1"
              strokeDasharray="3 3"
              className="bpa-cad-draw-2"
            />
            <rect
              x="58"
              y="36"
              width="120"
              height="34"
              rx="5"
              fill="#e7f5ee"
              stroke="#00c46a"
              strokeWidth="1.2"
              className="bpa-cad-draw-2"
            />
            <rect x="58" y="78" width="56" height="28" rx="4" stroke="#94a3b8" strokeWidth="1.1" className="bpa-cad-draw-3" />
            <rect x="122" y="78" width="56" height="28" rx="4" stroke="#94a3b8" strokeWidth="1.1" className="bpa-cad-draw-3" />
            <rect x="58" y="114" width="120" height="22" rx="4" fill="#052617" fillOpacity="0.1" stroke="#052617" strokeWidth="1.1" className="bpa-cad-draw-3" />
            <line x1="188" y1="78" x2="206" y2="78" stroke="#00c46a" strokeWidth="1.6" strokeDasharray="3 3" className="bpa-cad-wire-flow" />
            <circle cx="188" cy="78" r="2.4" fill="#00c46a" className="bpa-cad-node-pulse" />
            <circle cx="206" cy="78" r="2.4" fill="#00c46a" className="bpa-cad-node-pulse" />
            <rect x="208" y="18" width="60" height="120" rx="10" stroke="#052617" strokeWidth="1.5" className="bpa-cad-draw-2" />
            <rect x="228" y="24" width="20" height="3" rx="1.5" fill="#052617" />
            <rect x="216" y="36" width="44" height="18" rx="3" fill="#e7f5ee" stroke="#00c46a" strokeWidth="1" className="bpa-cad-node-pulse" />
            <rect x="216" y="60" width="44" height="14" rx="3" stroke="#cbd5e1" strokeWidth="1" className="bpa-cad-draw-3" />
            <rect x="216" y="80" width="44" height="14" rx="3" stroke="#cbd5e1" strokeWidth="1" className="bpa-cad-draw-3" />
            <rect x="216" y="100" width="44" height="14" rx="3" stroke="#cbd5e1" strokeWidth="1" className="bpa-cad-draw-3" />
            <line x1="270" y1="42" x2="290" y2="42" stroke="#052617" strokeWidth="1.3" strokeDasharray="3 3" className="bpa-cad-wire-flow" />
            <line x1="270" y1="78" x2="290" y2="78" stroke="#00c46a" strokeWidth="1.3" strokeDasharray="3 3" className="bpa-cad-wire-flow" />
            <line x1="270" y1="114" x2="290" y2="114" stroke="#052617" strokeWidth="1.3" strokeDasharray="3 3" className="bpa-cad-wire-flow" />
            <circle cx="290" cy="42" r="2.2" fill="#052617" className="bpa-cad-node-pulse" />
            <circle cx="290" cy="78" r="2.4" fill="#00c46a" className="bpa-cad-node-pulse" />
            <circle cx="290" cy="114" r="2.2" fill="#052617" className="bpa-cad-node-pulse" />
            <rect x="292" y="24" width="60" height="32" rx="5" stroke="#052617" strokeWidth="1.2" className="bpa-cad-draw-3" />
            <rect x="292" y="62" width="60" height="32" rx="5" stroke="#00c46a" strokeWidth="1.2" className="bpa-cad-draw-3" />
            <rect x="292" y="100" width="60" height="32" rx="5" stroke="#052617" strokeWidth="1.2" className="bpa-cad-draw-3" />
          </svg>
        </div>

        <div className="bpa-theatre-steps">
          {steps.map((label, idx) => {
            const done = buildStep > idx;
            const active = buildStep === idx;
            return (
              <div
                key={label}
                className={`bpa-theatre-step-row ${done ? 'is-done' : active ? 'is-active' : ''}`}
              >
                {done ? (
                  <CheckCircle2 size={16} strokeWidth={2.4} className="bpa-step-check" />
                ) : (
                  <span className={`bpa-step-dot ${active ? 'is-pulsing' : ''}`} />
                )}
                <span>{label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function BuildTheatreAndPreview({
  session,
  config,
  isBuilding,
  animateWiring = true,
  onSessionUpdated,
  onEnterMainSystem,
  onBackToChat,
}: BuildTheatreAndPreviewProps) {
  const [wiringDone, setWiringDone] = useState(!animateWiring);
  const [inspectedFeature, setInspectedFeature] = useState<string | null>(null);
  const [unlockPhone, setUnlockPhone] = useState(session.notifContact || '');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  const isAuditTrack =
    session.extractedSpec?.scopingTrack === 'audit_nda' ||
    Boolean(session.previewHtml?.includes('ALIAX_AUDIT_BRIEF'));
  const isLockedBehindContact = !session.contactCaptured;

  const visitorCountry = (session.visitorCountry || 'NG').trim().toUpperCase() || 'NG';
  const isNgMarket = visitorCountry === 'NG';
  const defaultDialCode = getDefaultDialCode(visitorCountry);
  const pricing = getLocalizedStage4Pricing(visitorCountry, config.commitmentFee || 5000);
  const phoneValid = isValidInternationalOrNgPhone(unlockPhone, visitorCountry);

  useScrollDepthTracker(session.id, isBuilding ? '' : 'preview_ready');

  useEffect(() => {
    if (isBuilding) return;
    recordTelemetryEvent(
      session.id,
      isAuditTrack ? 'viewed_audit_brief' : 'viewed_system_blueprint',
      'navigation',
      'preview_ready',
      {
        projectType: session.projectType,
        hasBlueprint: Boolean(session.previewBlueprint),
        scopingTrack: isAuditTrack ? 'audit_nda' : 'new_build',
        lockedBehindContact: isLockedBehindContact,
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, isBuilding, isAuditTrack]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; feature?: string } | null;
      if (data && data.type === 'ALIAX_ENTER_MAIN_SYSTEM') {
        setInspectedFeature(data.feature || 'Main Working System');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const handleWiringComplete = useCallback(() => {
    setWiringDone(true);
  }, []);

  const handleInspectFeature = useCallback(
    (featureLabel: string) => {
      recordTelemetryEvent(session.id, 'clicked_blueprint_tab', 'engagement', 'preview_ready', {
        feature: featureLabel,
      });
      setInspectedFeature(featureLabel);
    },
    [session.id]
  );

  const projectName =
    session.previewBlueprint?.brandName ||
    session.extractedSpec.businessName ||
    session.projectTitle ||
    'Your Project';

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (unlockBusy) return;
    if (!phoneValid) {
      setUnlockError(
        isNgMarket
          ? 'Enter a valid 11-digit Nigerian number (e.g. 0803 860 1217).'
          : `Enter a valid phone number starting with ${defaultDialCode}.`
      );
      return;
    }

    setUnlockBusy(true);
    setUnlockError('');
    triggerHaptic('heavy');
    const cleanPhone = unlockPhone.trim();
    const display = formatPhoneDisplay(cleanPhone, visitorCountry);

    try {
      const res = await patchFunnelState(session.id, {
        notifMethod: 'whatsapp',
        notifContact: cleanPhone,
        notifDisplay: display,
        contactCaptured: true,
        funnelStep: 'preview_ready',
      });
      recordTelemetryEvent(
        session.id,
        'unlocked_preview_with_contact',
        'conversion',
        'preview_ready',
        {
          channel: 'whatsapp',
          track: isAuditTrack ? 'audit_nda' : 'new_build',
        }
      );
      trackMetaLead(
        session.id,
        session.projectType,
        projectName,
        pricing.commitmentAmount,
        pricing.currency
      );
      trackMetaAddToCart(
        session.id,
        session.projectType,
        pricing.commitmentAmount,
        pricing.currency,
        projectName
      );
      if (res?.session) {
        onSessionUpdated?.(res.session);
      } else {
        onSessionUpdated?.({
          ...session,
          notifMethod: 'whatsapp',
          notifContact: cleanPhone,
          notifDisplay: display,
          contactCaptured: true,
        });
      }
      triggerHaptic('celebration');
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : 'Could not save your number — please try again.'
      );
    } finally {
      setUnlockBusy(false);
    }
  };

  if (isBuilding) {
    return <BuildLoadingTheatre key={projectName} projectName={projectName} isAuditTrack={isAuditTrack} />;
  }

  if (isLockedBehindContact) {
    const hasPhoneInput = unlockPhone.trim().length > 0;
    return (
      <main className="brief-screen anim-stage-enter">
        <header className="brief-topbar-pill">
          <div className="brief-header-left">
            <button
              type="button"
              className="brief-back-btn"
              aria-label="Back"
              onClick={onBackToChat}
            >
              <ArrowLeft size={16} strokeWidth={2.4} />
            </button>
            <img
              src="/aliax-logo.svg"
              alt="Aliax logo"
              width={26}
              height={26}
              className="brief-logo-img"
            />
            <span className="brief-wordmark">aliax</span>
          </div>

          <span className="brief-type-pill">
            <span className="entry-status-dot" />
            <span>{getTypeShortLabel(session.projectType)}</span>
          </span>
        </header>

        <section className="brief-stage-wrap">
          <div className="brief-card">
            <div className="brief-card-banner">
              <div className="brief-banner-left">
                <span className="brief-banner-kicker">
                  {isAuditTrack ? 'CONFIDENTIAL FILE READY' : 'PREVIEW READY'}
                </span>
                <div className="brief-banner-title">
                  {isAuditTrack ? 'NDA Protected' : projectName}
                </div>
              </div>
              <span className="brief-progress-badge">95%</span>
            </div>

            <div
              className="brief-progress-track"
              role="progressbar"
              aria-valuenow={95}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Project preview readiness"
            >
              <div className="brief-progress-fill" style={{ width: '95%' }} />
            </div>

            <div className="brief-card-body">
              <form className="brief-form brief-card-enter" onSubmit={handleUnlockSubmit}>
                <div className="brief-question-block">
                  <h1 className="brief-question-title">
                    {isAuditTrack
                      ? 'Where should we send your NDA & file?'
                      : 'Where should we save your preview link?'}
                  </h1>
                  <p className="brief-question-helper">
                    Opens right here as soon as you continue.
                  </p>
                </div>

                <div className={`brief-composer-frame ${hasPhoneInput ? 'has-value' : ''}`}>
                  <div className="brief-composer-header">
                    <label htmlFor="preview-unlock-phone" className="brief-composer-label">
                      WHATSAPP / PHONE NUMBER
                    </label>
                    <span className={`brief-composer-status ${phoneValid ? 'is-active' : ''}`}>
                      <span className="brief-composer-dot" />
                      <span>{phoneValid ? 'Ready' : 'Required'}</span>
                    </span>
                  </div>

                  {isNgMarket && !unlockPhone.trim().startsWith('+') ? (
                    <div className="brief-phone-row">
                      <span className="brief-phone-prefix">+234</span>
                      <input
                        id="preview-unlock-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        className="brief-phone-input"
                        placeholder="0803 860 1217"
                        value={unlockPhone}
                        disabled={unlockBusy}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw.trim().startsWith('+')) {
                            setUnlockPhone(raw);
                          } else {
                            const sanitized = sanitizeNigerianPhoneInput(raw);
                            setUnlockPhone(sanitized);
                            if (isNigerianPhoneComplete(sanitized)) {
                              triggerHaptic('accountFilled');
                            }
                          }
                          if (unlockError) setUnlockError('');
                        }}
                      />
                    </div>
                  ) : (
                    <input
                      id="preview-unlock-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      className="brief-single-input"
                      placeholder={`${defaultDialCode} 7911 123456`}
                      value={unlockPhone}
                      disabled={unlockBusy}
                      onChange={(e) => {
                        setUnlockPhone(e.target.value);
                        if (unlockError) setUnlockError('');
                      }}
                    />
                  )}
                </div>

                {unlockError && (
                  <p className="brief-inline-error" role="alert">
                    {unlockError}
                  </p>
                )}

                <div className="brief-actions-col">
                  <button
                    id="unlock-preview-submit-btn"
                    type="submit"
                    className={`brief-submit-btn ${phoneValid ? 'is-ready anim-sheen' : ''}`}
                    disabled={unlockBusy}
                  >
                    <span>
                      {unlockBusy
                        ? 'Opening...'
                        : isAuditTrack
                        ? 'Open Confidential File'
                        : 'Open My Free Preview'}
                    </span>
                    <ArrowRight size={18} strokeWidth={2.4} />
                  </button>

                  <p className="brief-lock-subnote">
                    <Lock size={12} strokeWidth={2.4} />
                    <span>Private &middot; No spam calls &middot; CAC {config.cacNumber}</span>
                  </p>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (isAuditTrack) {
    const auditSummary =
      session.extractedSpec.coreSummary ||
      'Confidential codebase review, bug resolution, and feature upgrade plan under written NDA protection.';
    const auditItems =
      session.extractedSpec.keyModules && session.extractedSpec.keyModules.length > 0
        ? session.extractedSpec.keyModules
        : [
            'Written NDA Protection',
            'Codebase & Bug Diagnostics',
            'Feature Completion Roadmap',
            'Fixed Timeline & Cost Plan',
          ];

    return (
      <section className="bpa-stage-shell">
        <div className="bpa-topbar-wrap">
          <div className="bpa-topbar-pill">
            <button type="button" className="bpa-back-btn" onClick={onBackToChat} aria-label="Back">
              <ArrowLeft size={15} strokeWidth={2.4} />
              <span>Back</span>
            </button>

            <div className="bpa-topbar-center">
              <img src="/aliax-logo.svg" alt="Aliax" width={20} height={20} className="bpa-topbar-logo" />
              <span className="bpa-topbar-wordmark">aliax</span>
            </div>

            <div className="bpa-wiring-pill is-ready">
              <span className="bpa-wiring-dot" />
              <span>NDA File Ready</span>
            </div>
          </div>
        </div>

        <div
          className="bpa-canvas-container"
          style={{ maxWidth: 560, paddingBottom: 112 }}
        >
          <div
            className="brief-card anim-stage-enter"
            style={{
              background: '#ffffff',
              borderRadius: 22,
              border: '1px solid #d5e6dc',
              boxShadow: '0 14px 36px rgba(5, 38, 23, 0.08)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                background: '#052617',
                color: '#ffffff',
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  color: '#6ee7b7',
                }}
              >
                <ShieldCheck size={14} strokeWidth={2.4} />
                <span>NDA &middot; WRITTEN CONFIDENTIALITY PROTECTED</span>
              </div>
              <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, lineHeight: 1.25 }}>
                Confidential Technical Review File
              </h1>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.55, color: '#1e293b' }}>
                {auditSummary}
              </p>

              <div className="brief-modules-box" style={{ margin: 0 }}>
                <div className="brief-modules-label">WHAT YOU RECEIVE FIRST</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
                  {[
                    '1-Page Written Confidentiality / NDA Agreement before reviewing private code or specs',
                    'Senior Engineer review of your project goals, bugs, or technical scope',
                    'Clear written technical plan, timeline, and fixed cost before any large engineering fee',
                  ].map((line) => (
                    <div
                      key={line}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8,
                        fontSize: 13.5,
                        lineHeight: 1.45,
                        color: '#0f172a',
                      }}
                    >
                      <CheckCircle2
                        size={16}
                        strokeWidth={2.4}
                        style={{ color: '#059669', flexShrink: 0, marginTop: 2 }}
                      />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="brief-modules-box" style={{ margin: 0 }}>
                <div className="brief-modules-label">TECHNICAL REVIEW FOCUS</div>
                <div className="brief-modules-grid">
                  {auditItems.slice(0, 5).map((item) => (
                    <span key={item} className="brief-module-tag">
                      <CheckCircle2 size={12} strokeWidth={2.5} />
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bpa-sticky-dock is-ready">
          <div className="bpa-sticky-inner">
            <div className="bpa-sticky-meta">
              <span className="bpa-sticky-meta-dot" />
              <span>Written NDA &amp; Senior Engineer Technical Review</span>
            </div>
            <button
              id="open-commitment-modal-btn"
              type="button"
              className="bpa-proceed-cta anim-sheen"
              onClick={() => {
                triggerHaptic('heavy');
                recordTelemetryEvent(
                  session.id,
                  'clicked_proceed_to_development',
                  'funnel',
                  'preview_ready',
                  { feature: 'Confidential Technical Review', source: 'audit_brief_dock' }
                );
                onEnterMainSystem('Confidential Technical Review');
              }}
            >
              <span>Proceed to Project Setup</span>
              <ArrowRight size={18} strokeWidth={2.4} />
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bpa-stage-shell">
      <div className="bpa-topbar-wrap">
        <div className="bpa-topbar-pill">
          <button type="button" className="bpa-back-btn" onClick={onBackToChat} aria-label="Back">
            <ArrowLeft size={15} strokeWidth={2.4} />
            <span>Back</span>
          </button>

          <div className="bpa-topbar-center">
            <img src="/aliax-logo.svg" alt="Aliax" width={20} height={20} className="bpa-topbar-logo" />
            <span className="bpa-topbar-wordmark">aliax</span>
          </div>

          <div className={`bpa-wiring-pill ${wiringDone ? 'is-ready' : 'is-wiring'}`}>
            <span className="bpa-wiring-dot" />
            <span>{wiringDone ? 'Blueprint Ready' : 'Wiring...'}</span>
          </div>
        </div>
      </div>

      <div className="bpa-canvas-container">
        {session.previewBlueprint ? (
          <InteractivePreviewCanvas
            key={`${session.id}-${session.previewGenerationCount}`}
            blueprint={session.previewBlueprint}
            animateWiring={animateWiring}
            onInspectFeature={handleInspectFeature}
            onWiringComplete={handleWiringComplete}
          />
        ) : session.previewHtml ? (
          <iframe
            id="live-preview-iframe"
            title={`${projectName} Live Preview`}
            sandbox="allow-scripts"
            srcDoc={session.previewHtml}
            className="preview-iframe-fallback"
          />
        ) : null}
      </div>

      {inspectedFeature && (
        <div className="bpa-inspect-toast-wrap" role="dialog" aria-label="Blueprint feature note">
          <div className="bpa-inspect-sheet anim-stage-enter">
            <div className="bpa-inspect-head">
              <div className="bpa-inspect-badge">
                <Layers size={13} strokeWidth={2.4} />
                <span>{inspectedFeature}</span>
              </div>
              <button
                type="button"
                className="bpa-inspect-close"
                aria-label="Close note"
                onClick={() => setInspectedFeature(null)}
              >
                <X size={15} strokeWidth={2.4} />
              </button>
            </div>

            <p className="bpa-inspect-copy">
              This is your interactive blueprint preview. Real working features are built in the
              development phase with a Senior Expert.
            </p>

            <div className="bpa-inspect-actions">
              <button
                type="button"
                className="bpa-inspect-keep-btn"
                onClick={() => setInspectedFeature(null)}
              >
                Keep Exploring
              </button>
              <button
                type="button"
                className="bpa-inspect-go-btn"
                onClick={() => {
                  triggerHaptic('heavy');
                  const feature = inspectedFeature;
                  recordTelemetryEvent(
                    session.id,
                    'clicked_proceed_to_development',
                    'funnel',
                    'preview_ready',
                    { feature, source: 'inspect_sheet' }
                  );
                  setInspectedFeature(null);
                  onEnterMainSystem(feature);
                }}
              >
                <span>Proceed to Development</span>
                <ArrowRight size={14} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`bpa-sticky-dock ${wiringDone ? 'is-ready' : ''}`}>
        <div className="bpa-sticky-inner">
          <div className="bpa-sticky-meta">
            <span className="bpa-sticky-meta-dot" />
            <span>Senior Engineer Review &amp; Sample Preview</span>
          </div>
          <button
            id="open-commitment-modal-btn"
            type="button"
            className="bpa-proceed-cta anim-sheen"
            onClick={() => {
              triggerHaptic('heavy');
              recordTelemetryEvent(
                session.id,
                'clicked_proceed_to_development',
                'funnel',
                'preview_ready',
                { feature: 'Proceed to Development', source: 'sticky_dock' }
              );
              onEnterMainSystem('Proceed to Development');
            }}
          >
            <span>Proceed to Development</span>
            <ArrowRight size={18} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </section>
  );
}
