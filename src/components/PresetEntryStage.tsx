import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  FileCheck2,
  Globe,
  Layers,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  ProjectSessionDTO,
  ProjectType,
  PublicPlatformConfig,
  SavedPaidProject,
  SavedStep4Progress,
} from '../types';
import { formatMoney } from '../lib/stage4Pricing';
import { triggerHaptic } from '../lib/haptics';
import {
  getDeviceSummary,
  getReferrerSource,
  recordTelemetryEvent,
  useScrollDepthTracker,
} from '../lib/telemetry';

interface PresetEntryStageProps {
  config: PublicPlatformConfig;
  loading?: boolean;
  savedStep4: SavedStep4Progress | null;
  paidProjects?: SavedPaidProject[];
  activeSession?: ProjectSessionDTO | null;
  onSelectPreset: (projectType: ProjectType) => void;
  onContinueActiveProject?: () => void;
  onClearAndStartFresh?: (projectType: ProjectType) => void;
  onResumeSavedStep4: () => void;
  onDismissSavedStep4: () => void;
}

function getFriendlyProjectType(projectType: ProjectType): string {
  if (projectType === 'mobile_app') return 'Mobile App';
  if (projectType === 'website') return 'Website';
  return 'Website + Mobile App';
}

function buildPaidWhatsAppLink(project: SavedPaidProject, config: PublicPlatformConfig): string {
  const digits = (config.adminWhatsapp || '2347081912104').replace(/\D/g, '') || '2347081912104';
  const amountText = formatMoney(
    project.paymentAmount || project.amountNgn || config.commitmentFee,
    project.paymentCurrency || 'NGN'
  );
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://build.aliax.xyz';
  const kickoffUrl = `${origin}/project/${project.slug}`;
  const statusLine =
    project.paymentStatus === 'proof_uploaded'
      ? 'Transfer Receipt Submitted'
      : 'Paid';
  const leadFirstName = (config.leadEngineerName || 'Victor').trim().split(/\s+/)[0] || 'Victor';
  const message = [
    `Hello ${leadFirstName},`,
    `I am checking in on my active Aliax project.`,
    `Ref: #${project.referenceCode}`,
    `Project: ${project.projectTitle || getFriendlyProjectType(project.projectType)}`,
    `Setup Deposit: ${amountText} (${statusLine})`,
    `Project Link: ${kickoffUrl}`,
  ].join('\n');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

const TYPEWRITER_PHRASES = [
  'business website',
  'mobile app',
  'website & app',
  'custom website',
  'Android & iOS app',
];

export function PresetEntryStage({
  config,
  loading = false,
  savedStep4,
  paidProjects = [],
  activeSession = null,
  onSelectPreset,
  onContinueActiveProject,
  onClearAndStartFresh,
  onResumeSavedStep4,
  onDismissSavedStep4,
}: PresetEntryStageProps) {
  const certSectionRef = useRef<HTMLElement>(null);

  const [phraseIndex, setPhraseIndex] = useState(0);
  const [typedText, setTypedText] = useState(TYPEWRITER_PHRASES[0]);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingSwitchType, setPendingSwitchType] = useState<ProjectType | null>(null);
  const [tappedPreset, setTappedPreset] = useState<ProjectType | null>(null);
  const presetTapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (presetTapTimerRef.current !== null) {
        window.clearTimeout(presetTapTimerRef.current);
      }
    };
  }, []);

  // Expandable 1-page agreement summary inside the Certification Card
  const [agreementOpen, setAgreementOpen] = useState(false);

  // Scroll-into-view reveal for the Certification Card
  const [certRevealed, setCertRevealed] = useState(false);

  useScrollDepthTracker(activeSession?.id ?? null, 'entry');

  useEffect(() => {
    recordTelemetryEvent(activeSession?.id ?? null, 'viewed_landing', 'navigation', 'entry', {
      paidCount: paidProjects.length,
      hasActiveSession: Boolean(activeSession),
      deviceSummary: getDeviceSummary(),
      referrerSource: getReferrerSource(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Typewriter loop (respects reduced motion)
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const currentPhrase = TYPEWRITER_PHRASES[phraseIndex];
    let delay = isDeleting ? 32 : 58;

    if (!isDeleting && typedText === currentPhrase) {
      delay = 1850;
    } else if (isDeleting && typedText === '') {
      delay = 240;
    }

    const timer = window.setTimeout(() => {
      if (!isDeleting && typedText === currentPhrase) {
        setIsDeleting(true);
        return;
      }
      if (isDeleting && typedText === '') {
        setIsDeleting(false);
        setPhraseIndex((prev) => (prev + 1) % TYPEWRITER_PHRASES.length);
        return;
      }
      if (isDeleting) {
        setTypedText(currentPhrase.slice(0, Math.max(0, typedText.length - 1)));
      } else {
        setTypedText(currentPhrase.slice(0, typedText.length + 1));
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [phraseIndex, typedText, isDeleting]);

  // Smoothly reveal Section 2 when scrolled into view
  useEffect(() => {
    const node = certSectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setCertRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.14 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const handleHeaderTermsClick = () => {
    triggerHaptic('medium');
    recordTelemetryEvent(activeSession?.id ?? null, 'clicked_our_terms', 'engagement', 'entry');
    setAgreementOpen(true);
    certSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePresetTap = (projectType: ProjectType) => {
    if (presetTapTimerRef.current !== null) return;
    triggerHaptic('medium');
    setTappedPreset(projectType);
    recordTelemetryEvent(activeSession?.id ?? null, 'tapped_preset_card', 'funnel', 'entry', {
      projectType,
      hasActiveSession: Boolean(activeSession),
    });

    presetTapTimerRef.current = window.setTimeout(() => {
      presetTapTimerRef.current = null;
      setTappedPreset(null);
      if (activeSession && onContinueActiveProject && onClearAndStartFresh) {
        recordTelemetryEvent(activeSession.id, 'opened_project_switch_modal', 'funnel', 'entry', {
          requestedType: projectType,
          activeType: activeSession.projectType,
        });
        setPendingSwitchType(projectType);
        return;
      }
      onSelectPreset(projectType);
    }, 140);
  };

  const existingProjectName =
    activeSession?.extractedSpec?.businessName?.trim() ||
    (activeSession?.projectTitle &&
    !/^Custom (Mobile App|Business Website)|^Website & Mobile App Platform$/i.test(activeSession.projectTitle)
      ? activeSession.projectTitle.trim()
      : '');
  const isActiveAudit =
    activeSession?.extractedSpec?.scopingTrack === 'audit_nda' ||
    Boolean(activeSession?.previewHtml?.includes('ALIAX_AUDIT_BRIEF'));
  const existingTypeLabel = activeSession ? getFriendlyProjectType(activeSession.projectType) : '';
  const requestedTypeLabel = pendingSwitchType ? getFriendlyProjectType(pendingSwitchType) : '';
  const isSameProjectType = Boolean(activeSession && pendingSwitchType === activeSession.projectType);
  const primaryPaid = paidProjects[0] ?? null;
  const extraPaid = paidProjects.slice(1);
  const primaryPaidAmountText = primaryPaid
    ? formatMoney(
        primaryPaid.paymentAmount || primaryPaid.amountNgn || config.commitmentFee,
        primaryPaid.paymentCurrency || 'NGN'
      )
    : '';

  return (
    <main className="entry-screen anim-stage-enter">
      {/* Floating Pill Header */}
      <header className="entry-topbar-pill">
        <div className="entry-brand-lockup">
          <div className="entry-logo-slot">
            <img
              src="/aliax-logo.svg"
              alt="Aliax logo"
              width={30}
              height={30}
              className="entry-logo-img"
            />
          </div>
          <span className="entry-wordmark">aliax</span>
          <span className="entry-webdev-badge">
            <span className="entry-status-dot" />
            <span>WEBDEV</span>
          </span>
        </div>

        <button
          type="button"
          className="entry-header-terms-pill"
          onClick={handleHeaderTermsClick}
        >
          <FileCheck2 size={12.5} strokeWidth={2.3} />
          <span>our terms</span>
        </button>
      </header>

      {/* SECTION 1: Hero + Authority Seal + Typewriter Headline + 3 Selection Cards */}
      <section className="entry-hero-fold">
        {primaryPaid && (() => {
          const isPendingVerification = primaryPaid.paymentStatus === 'proof_uploaded';
          return (
          <div
            className={`entry-paid-card anim-step-panel${isPendingVerification ? ' entry-paid-card--pending' : ''}`}
            role="region"
            aria-label={isPendingVerification ? 'Pending verification project' : 'Active paid project'}
          >
            <div className="entry-paid-header">
              <div className="entry-paid-status">
                <span className="entry-paid-dot" aria-hidden="true" />
                <span>
                  {isPendingVerification
                    ? 'PENDING VERIFICATION'
                    : 'PAID · ACTIVE PROJECT'}
                </span>
              </div>
              <span className="entry-paid-ref">#{primaryPaid.referenceCode}</span>
            </div>

            <div className="entry-paid-body">
              <div className="entry-paid-top-row">
                <div className="entry-paid-info">
                  <div className="entry-paid-title">
                    {primaryPaid.projectTitle || getFriendlyProjectType(primaryPaid.projectType)}
                  </div>
                  <div className="entry-paid-subtitle">
                    {isPendingVerification
                      ? 'Transfer under review · Usually confirmed within 30–60 mins'
                      : primaryPaid.stage1Published
                        ? 'Sample preview ready to view'
                        : primaryPaid.scopingTrack === 'audit_nda'
                          ? 'Senior Engineer assigned · Written NDA & technical review in progress'
                          : 'Senior Engineer assigned · Sample preview in progress'}
                  </div>
                </div>
                <span className="entry-paid-amount-pill">
                  {primaryPaidAmountText} {isPendingVerification ? '· pending' : 'paid'}
                </span>
              </div>

              <div className="entry-paid-actions">
                <Link
                  id="inspect-paid-project-btn"
                  to={`/project/${primaryPaid.slug}`}
                  className="entry-paid-primary-btn anim-sheen"
                  onClick={() => {
                    triggerHaptic('medium');
                    recordTelemetryEvent(primaryPaid.id, 'clicked_paid_card_inspect', 'engagement', 'entry', {
                      slug: primaryPaid.slug,
                      ref: primaryPaid.referenceCode,
                      paymentStatus: primaryPaid.paymentStatus,
                    });
                  }}
                >
                  <span>
                    {isPendingVerification
                      ? 'Check Verification Status'
                      : 'Inspect Project & Receipt'}
                  </span>
                  <ArrowRight size={15} strokeWidth={2.4} />
                </Link>

                {primaryPaid.paymentStatus === 'paid' && (
                  <a
                    id="whatsapp-paid-engineer-btn"
                    href={buildPaidWhatsAppLink(primaryPaid, config)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="entry-paid-wa-btn"
                    onClick={() => {
                      triggerHaptic('medium');
                      recordTelemetryEvent(primaryPaid.id, 'clicked_paid_card_whatsapp', 'engagement', 'entry', {
                        slug: primaryPaid.slug,
                        ref: primaryPaid.referenceCode,
                      });
                    }}
                  >
                    <MessageCircle size={15} strokeWidth={2.2} />
                    <span>WhatsApp Engineer</span>
                  </a>
                )}
              </div>

              {extraPaid.length > 0 && (
                <div className="entry-paid-extra-list" aria-label="Other paid projects">
                  {extraPaid.map((project) => (
                    <Link
                      key={project.id}
                      to={`/project/${project.slug}`}
                      className="entry-paid-extra-pill"
                    >
                      #{project.referenceCode} ·{' '}
                      {project.projectTitle || getFriendlyProjectType(project.projectType)} →
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
          );
        })()}

        {savedStep4 && (
          <div className="entry-resume-pill">
            <div className="entry-resume-title">
              Resume Setup: {savedStep4.projectTitle}
            </div>
            <div className="entry-resume-actions">
              <button
                id="resume-saved-step4-btn"
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  onResumeSavedStep4();
                }}
                className="entry-resume-continue"
              >
                <span>Continue</span>
                <ArrowRight size={13} />
              </button>
              <button
                type="button"
                onClick={onDismissSavedStep4}
                className="entry-resume-dismiss"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* High-Authority Certification & Agreement Bar */}
        <div className="entry-cert-bar anim-sheen">
          <div className="entry-cert-seal">
            <ShieldCheck size={15} strokeWidth={2.4} className="entry-cert-shield" />
            <div className="entry-cert-seal-text">
              <span className="entry-cert-kicker">CAC REGISTERED</span>
              <strong className="entry-cert-number">{config.cacNumber}</strong>
            </div>
          </div>

          <div className="entry-cert-divider" aria-hidden="true" />

          <div className="entry-cert-contract">
            <FileCheck2 size={15} strokeWidth={2.2} className="entry-cert-contract-icon" />
            <div className="entry-cert-contract-text">
              <span className="entry-cert-contract-title">Signed Agreement</span>
              <span className="entry-cert-contract-sub">1-Page Contract</span>
            </div>
          </div>
        </div>

        {/* Typewriter Headline + Subhead */}
        <div className="entry-hero-copy">
          <h1 className="entry-headline" aria-label="Let's build your website or mobile app">
            Let&apos;s build your{' '}
            <span className="entry-headline-dynamic">
              <span className="entry-headline-accent">{typedText}</span>
              <span className="typewriter-caret" aria-hidden="true" />
            </span>
          </h1>
          <p className="entry-subhead">
            {paidProjects.length > 0
              ? 'Want to build another project? Tap below to start a new one.'
              : 'Tap below to select what you want to build.'}
          </p>
          <p className="entry-process-line">
            1. Share your idea &rarr; 2. Free live preview &rarr; 3. Pay only to build
          </p>
        </div>

        {/* Interactive Build Selection Stack */}
        <div className="entry-options-stack">
          <button
            id="preset-mobile-app"
            type="button"
            className={`entry-option-btn entry-option-btn-primary anim-sheen ${
              tappedPreset === 'mobile_app' ? 'is-tapped' : ''
            }`}
            disabled={loading}
            onClick={() => handlePresetTap('mobile_app')}
          >
            <div className="entry-option-left">
              <div className="entry-option-icon">
                <Smartphone size={20} strokeWidth={2.2} />
              </div>
              <div className="entry-option-copy">
                <span className="entry-option-label">I want to build a Mobile App</span>
                <span className="entry-option-meta">ANDROID &amp; IOS</span>
              </div>
            </div>
            <ArrowRight size={18} strokeWidth={2.3} className="entry-option-arrow" />
          </button>

          <button
            id="preset-website"
            type="button"
            className={`entry-option-btn ${tappedPreset === 'website' ? 'is-tapped' : ''}`}
            disabled={loading}
            onClick={() => handlePresetTap('website')}
          >
            <div className="entry-option-left">
              <div className="entry-option-icon">
                <Globe size={20} strokeWidth={2.2} />
              </div>
              <div className="entry-option-copy">
                <span className="entry-option-label">I want to build a Website</span>
                <span className="entry-option-meta">CUSTOM WEBSITE</span>
              </div>
            </div>
            <ArrowRight size={18} strokeWidth={2.3} className="entry-option-arrow" />
          </button>

          <button
            id="preset-both"
            type="button"
            className={`entry-option-btn ${tappedPreset === 'both' ? 'is-tapped' : ''}`}
            disabled={loading}
            onClick={() => handlePresetTap('both')}
          >
            <div className="entry-option-left">
              <div className="entry-option-icon">
                <Layers size={20} strokeWidth={2.2} />
              </div>
              <div className="entry-option-copy">
                <span className="entry-option-label">I want Both (Website + Mobile App)</span>
                <span className="entry-option-meta">WEBSITE + MOBILE APP</span>
              </div>
            </div>
            <ArrowRight size={18} strokeWidth={2.3} className="entry-option-arrow" />
          </button>
        </div>

        {/* Gentle Scroll Cue */}
        <button
          type="button"
          className="entry-scroll-cue"
          onClick={() => {
            triggerHaptic('medium');
            certSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        >
          <span>CAC Registration &amp; Written Agreement</span>
          <ArrowDown size={14} className="anim-float-cue" />
        </button>
      </section>

      {/* SECTION 2: Crisp CAC Certification & Written Agreement Authority Card */}
      <section
        ref={certSectionRef}
        className={`entry-cert-section entry-reveal ${certRevealed ? 'is-visible' : ''}`}
      >
        <div className="entry-cert-card">
          {/* Top Authority Banner matching the hero certification bar */}
          <div className="entry-cert-card-banner anim-sheen">
            <div className="entry-cert-card-emblem">
              <ShieldCheck size={20} strokeWidth={2.3} />
            </div>
            <div className="entry-cert-card-kicker">CAC REGISTERED</div>
            <span className="entry-cert-card-badge">VERIFIED</span>
            <div className="entry-cert-card-title">
              {config.companyName} · {config.cacNumber}
            </div>
          </div>

          {/* Crisp Structured Terms Table */}
          <div className="entry-cert-card-rows">
            <div className="entry-cert-card-row">
              <span className="entry-cert-row-label">Registered Name</span>
              <span className="entry-cert-row-value">{config.companyName}</span>
            </div>
            <div className="entry-cert-card-row">
              <span className="entry-cert-row-label">CAC Number</span>
              <span className="entry-cert-row-value entry-cert-row-mono">{config.cacNumber}</span>
            </div>
            <div className="entry-cert-card-row">
              <span className="entry-cert-row-label">Written Contract</span>
              <span className="entry-cert-row-value">Signed 1-Page Agreement</span>
            </div>
            <div className="entry-cert-card-row">
              <span className="entry-cert-row-label">Payment Terms</span>
              <span className="entry-cert-row-value">Stage-by-Stage</span>
            </div>
            <div className="entry-cert-card-row">
              <span className="entry-cert-row-label">Ownership</span>
              <span className="entry-cert-row-value">100% Owned by You</span>
            </div>
          </div>

          {/* Expandable Written Agreement Summary */}
          <div className="entry-cert-card-footer">
            <button
              type="button"
              className="entry-agreement-toggle"
              aria-expanded={agreementOpen}
              onClick={() => {
                triggerHaptic('medium');
                setAgreementOpen((prev) => {
                  const next = !prev;
                  recordTelemetryEvent(
                    activeSession?.id ?? null,
                    'toggled_agreement_summary',
                    'engagement',
                    'entry',
                    { open: next }
                  );
                  return next;
                });
              }}
            >
              <span className="entry-agreement-toggle-left">
                <FileCheck2 size={15} strokeWidth={2.2} />
                <span>View 1-Page Written Agreement Terms</span>
              </span>
              <ChevronDown
                size={16}
                className={`entry-agreement-chevron ${agreementOpen ? 'is-open' : ''}`}
              />
            </button>

            {agreementOpen && (
              <ul className="entry-agreement-details anim-step-panel">
                <li>
                  <Check size={14} strokeWidth={2.6} className="entry-trust-check" />
                  <span>
                    <strong>Signed before work begins:</strong> Exact deliverables, timeline, and stage price in writing.
                  </span>
                </li>
                <li>
                  <Check size={14} strokeWidth={2.6} className="entry-trust-check" />
                  <span>
                    <strong>Pay in stages:</strong> You inspect real working progress before each next stage.
                  </span>
                </li>
                <li>
                  <Check size={14} strokeWidth={2.6} className="entry-trust-check" />
                  <span>
                    <strong>Full ownership:</strong> Your website, mobile app, and domain belong solely to you.
                  </span>
                </li>
              </ul>
            )}
          </div>
        </div>
      </section>

      <footer className="entry-footer-note">
        aliax.xyz · {config.companyName} · CAC Reg: {config.cacNumber}
      </footer>

      {/* Active Project Switcher Modal (Continue Existing vs. Clear & Start Fresh) */}
      {pendingSwitchType && activeSession && (
        <div
          className="entry-switch-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="entry-switch-title"
          onClick={() => setPendingSwitchType(null)}
        >
          <div
            className="entry-switch-card anim-step-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="entry-switch-banner">
              <div>
                <span className="entry-switch-kicker">
                  {isSameProjectType ? 'ACTIVE PROJECT FOUND' : 'OPEN PROJECT FOUND'}
                </span>
                <div className="entry-switch-existing-label">
                  {existingProjectName
                    ? `${existingProjectName} · ${existingTypeLabel}`
                    : `${existingTypeLabel} Brief`}
                </div>
              </div>
              <button
                type="button"
                className="entry-switch-close"
                aria-label="Close dialog"
                onClick={() => setPendingSwitchType(null)}
              >
                <X size={16} strokeWidth={2.4} />
              </button>
            </div>

            <div className="entry-switch-body">
              <h2 id="entry-switch-title" className="entry-switch-title">
                {isSameProjectType
                  ? existingProjectName
                    ? `Continue with ${existingProjectName}?`
                    : `Continue your ${existingTypeLabel} project?`
                  : `You already have a ${existingTypeLabel} open`}
              </h2>

              <p className="entry-switch-desc">
                {isSameProjectType
                  ? `You already started this ${existingTypeLabel} project${activeSession.hasPreview ? (isActiveAudit ? ' and your confidential file is ready' : ' and your blueprint is ready') : ''}. Would you like to continue where you stopped, or clear it and start a fresh ${requestedTypeLabel}?`
                  : `You were working on ${existingProjectName ? `${existingProjectName} (${existingTypeLabel})` : `a ${existingTypeLabel}`}. Would you like to continue it, or clear it permanently and start fresh with a ${requestedTypeLabel}?`}
              </p>

              <div className="entry-switch-actions">
                <button
                  id="continue-existing-project-btn"
                  type="button"
                  className="entry-switch-primary anim-sheen"
                  onClick={() => {
                    triggerHaptic('heavy');
                    setPendingSwitchType(null);
                    onContinueActiveProject?.();
                  }}
                >
                  <span>
                    {existingProjectName
                      ? `Continue ${existingProjectName}`
                      : `Continue ${existingTypeLabel}`}
                  </span>
                  <ArrowRight size={17} strokeWidth={2.4} />
                </button>

                <button
                  id="start-fresh-project-btn"
                  type="button"
                  className="entry-switch-secondary"
                  onClick={() => {
                    triggerHaptic('medium');
                    const nextType = pendingSwitchType;
                    setPendingSwitchType(null);
                    onClearAndStartFresh?.(nextType);
                  }}
                >
                  <RotateCcw size={15} strokeWidth={2.3} />
                  <span>Clear &amp; Start Fresh {requestedTypeLabel}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
