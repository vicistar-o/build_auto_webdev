import { ArrowRight, ChevronRight, Globe, Layers, ShieldCheck, Smartphone } from 'lucide-react';
import type { ProjectType, PublicPlatformConfig, SavedStep4Progress } from '../types';

interface PresetEntryStageProps {
  config: PublicPlatformConfig;
  loading?: boolean;
  savedStep4: SavedStep4Progress | null;
  onSelectPreset: (projectType: ProjectType) => void;
  onResumeSavedStep4: () => void;
  onDismissSavedStep4: () => void;
}

export function PresetEntryStage({
  config,
  loading = false,
  savedStep4,
  onSelectPreset,
  onResumeSavedStep4,
  onDismissSavedStep4,
}: PresetEntryStageProps) {
  return (
    <main className="entry-screen anim-stage-enter">
      {/* Top Minimal Brand + CAC Bar */}
      <header className="entry-topbar">
        <div className="entry-brand-lockup">
          <div className="entry-brand-mark">AX</div>
          <div>
            <div className="entry-brand-title">{config.companyName}</div>
            <div className="entry-brand-sub">Engineering Portal</div>
          </div>
        </div>

        <span className="entry-cac-pill">
          <ShieldCheck size={13} />
          <span>CAC Reg: {config.cacNumber}</span>
        </span>
      </header>

      {/* Center Minimal Decision Stage */}
      <section className="entry-center-stage">
        {savedStep4 && (
          <div className="entry-resume-pill">
            <div style={{ fontSize: 12, fontWeight: 700, color: '#a7f3d0' }}>
              Resume Setup: {savedStep4.projectTitle}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                id="resume-saved-step4-btn"
                type="button"
                onClick={onResumeSavedStep4}
                style={{
                  border: 'none',
                  borderRadius: 8,
                  padding: '6px 10px',
                  background: '#10b981',
                  color: '#042416',
                  fontSize: 12,
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <span>Continue</span>
                <ArrowRight size={13} />
              </button>
              <button
                type="button"
                onClick={onDismissSavedStep4}
                style={{
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: 8,
                  padding: '6px 9px',
                  background: 'transparent',
                  color: '#94a3b8',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <h1 className="entry-headline">
          Tap below to select what you are looking to build.
        </h1>

        <div className="entry-options-stack">
          <button
            id="preset-mobile-app"
            type="button"
            className="entry-option-btn"
            disabled={loading}
            onClick={() => onSelectPreset('mobile_app')}
          >
            <div className="entry-option-left">
              <div className="entry-option-icon">
                <Smartphone size={21} />
              </div>
              <span className="entry-option-label">I want to build a Mobile App</span>
            </div>
            <ChevronRight size={19} className="entry-option-arrow" />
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
                <Globe size={21} />
              </div>
              <span className="entry-option-label">I want to build a Website</span>
            </div>
            <ChevronRight size={19} className="entry-option-arrow" />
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
                <Layers size={21} />
              </div>
              <span className="entry-option-label">I want Both (Website + Mobile App)</span>
            </div>
            <ChevronRight size={19} className="entry-option-arrow" />
          </button>
        </div>
      </section>

      <footer className="entry-footer-note">
        {config.companyName} · Verified {config.cacNumber}
      </footer>
    </main>
  );
}
