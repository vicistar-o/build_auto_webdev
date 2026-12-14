import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  FileCheck2,
  Globe,
  Layers,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { ProjectType, PublicPlatformConfig, SavedStep4Progress } from '../types';

interface PresetEntryStageProps {
  config: PublicPlatformConfig;
  loading?: boolean;
  savedStep4: SavedStep4Progress | null;
  onSelectPreset: (projectType: ProjectType) => void;
  onResumeSavedStep4: () => void;
  onDismissSavedStep4: () => void;
}

const TYPEWRITER_PHRASES = [
  'business website',
  'mobile app',
  'website & app',
  'custom website',
  'Android & iOS app',
];

/**
 * Temporary geometric AX monogram placeholder until the user supplies
 * the final logo asset.
 */
function AliaxLogoMark() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="entry-logo-svg"
    >
      <path
        d="M5.5 25L13.5 7L17.5 16M8.5 19.5H16"
        stroke="#0f172a"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 7L26.5 25M26.5 7L15.5 25"
        stroke="#0f172a"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18.5 12.2L22.2 18.2"
        stroke="#00c46a"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PresetEntryStage({
  config,
  loading = false,
  savedStep4,
  onSelectPreset,
  onResumeSavedStep4,
  onDismissSavedStep4,
}: PresetEntryStageProps) {
  const optionsRef = useRef<HTMLDivElement>(null);
  const certSectionRef = useRef<HTMLElement>(null);

  const [pulseOptions, setPulseOptions] = useState(false);

  // Typewriter headline state
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [typedText, setTypedText] = useState(TYPEWRITER_PHRASES[0]);
  const [isDeleting, setIsDeleting] = useState(false);

  // Expandable 1-page agreement summary inside the Certification Card
  const [agreementOpen, setAgreementOpen] = useState(false);

  // Scroll-into-view reveal for the Certification Card
  const [certRevealed, setCertRevealed] = useState(false);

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

  const handleHeaderStartClick = () => {
    optionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setPulseOptions(true);
    window.setTimeout(() => setPulseOptions(false), 900);
  };

  return (
    <main className="entry-screen anim-stage-enter">
      {/* Floating Pill Header */}
      <header className="entry-topbar-pill">
        <div className="entry-brand-lockup">
          <div className="entry-logo-slot" title="Aliax Logo">
            <AliaxLogoMark />
          </div>
          <span className="entry-wordmark">aliax</span>
          <span className="entry-webdev-badge">
            <span className="entry-status-dot" />
            <span>WEBDEV</span>
          </span>
        </div>

        <button
          type="button"
          className="entry-header-cta"
          onClick={handleHeaderStartClick}
        >
          <span>get started</span>
          <ArrowRight size={13} strokeWidth={2.5} />
        </button>
      </header>

      {/* SECTION 1: Hero + Authority Seal + Typewriter Headline + 3 Selection Cards */}
      <section className="entry-hero-fold">
        {savedStep4 && (
          <div className="entry-resume-pill">
            <div className="entry-resume-title">
              Resume Setup: {savedStep4.projectTitle}
            </div>
            <div className="entry-resume-actions">
              <button
                id="resume-saved-step4-btn"
                type="button"
                onClick={onResumeSavedStep4}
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
              <span className="entry-cert-contract-sub">1-Page Written Contract</span>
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
            Tap below to select what you want to build.
          </p>
        </div>

        {/* Interactive Build Selection Stack */}
        <div
          ref={optionsRef}
          className={`entry-options-stack ${pulseOptions ? 'is-pulsing' : ''}`}
        >
          <div className="entry-options-caption">
            TAP ONE TO START
          </div>

          <button
            id="preset-mobile-app"
            type="button"
            className="entry-option-btn entry-option-btn-primary anim-sheen"
            disabled={loading}
            onClick={() => onSelectPreset('mobile_app')}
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
            className="entry-option-btn"
            disabled={loading}
            onClick={() => onSelectPreset('website')}
          >
            <div className="entry-option-left">
              <div className="entry-option-icon">
                <Globe size={20} strokeWidth={2.2} />
              </div>
              <div className="entry-option-copy">
                <span className="entry-option-label">I want to build a Website</span>
                <span className="entry-option-meta">CUSTOM BUSINESS WEBSITE</span>
              </div>
            </div>
            <ArrowRight size={18} strokeWidth={2.3} className="entry-option-arrow" />
          </button>

          <button
            id="preset-both"
            type="button"
            className="entry-option-btn"
            disabled={loading}
            onClick={() => onSelectPreset('both')}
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
          onClick={() =>
            certSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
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
            <div className="entry-cert-card-id">
              <div className="entry-cert-card-emblem">
                <ShieldCheck size={20} strokeWidth={2.3} />
              </div>
              <div>
                <div className="entry-cert-card-kicker">CAC REGISTERED BUSINESS</div>
                <div className="entry-cert-card-title">
                  {config.companyName} · {config.cacNumber}
                </div>
              </div>
            </div>

            <span className="entry-cert-card-badge">VERIFIED</span>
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
              onClick={() => setAgreementOpen((prev) => !prev)}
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
    </main>
  );
}
