import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import type { ProjectSessionDTO } from '../types';
import { InteractivePreviewCanvas } from './InteractivePreviewCanvas';

interface BuildTheatreAndPreviewProps {
  session: ProjectSessionDTO;
  isBuilding: boolean;
  onEnterMainSystem: (featureLabel: string) => void;
  onBackToChat: () => void;
  onRegeneratePreview: () => void;
}

function BuildLoadingTheatre({ projectName }: { projectName: string }) {
  const [buildStep, setBuildStep] = useState(0);

  useEffect(() => {
    const t1 = window.setTimeout(() => setBuildStep(1), 1100);
    const t2 = window.setTimeout(() => setBuildStep(2), 2600);
    const t3 = window.setTimeout(() => setBuildStep(3), 4000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, []);

  const steps = [
    `Mapping ${projectName} workflows`,
    'Structuring mobile screens & controls',
    'Finalizing interactive preview',
  ];

  return (
    <section className="build-fullscreen anim-stage-enter">
      <div>
        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: '#34d399',
            marginBottom: 6,
          }}
        >
          Engineering Assembly
        </div>
        <h2
          style={{
            margin: 0,
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: '-0.02em',
            color: '#ffffff',
          }}
        >
          Preparing {projectName}
        </h2>
      </div>

      {/* Minimal Wireframe Preview Skeleton */}
      <div className="build-wireframe-box">
        <div className="build-wf-top">
          <div className="build-wf-bar wireframe-shimmer" style={{ width: '48%' }} />
          <div className="build-wf-bar wireframe-shimmer" style={{ width: '24%' }} />
        </div>
        <div className="build-wf-bar wireframe-shimmer" style={{ width: '75%', height: 22 }} />
        <div className="build-wf-grid">
          <div className="build-wf-tile wireframe-shimmer" />
          <div className="build-wf-tile wireframe-shimmer" />
        </div>
        <div className="build-wf-bar wireframe-shimmer" style={{ width: '100%', height: 42 }} />
      </div>

      <div className="build-stages-list">
        {steps.map((label, idx) => {
          const done = buildStep > idx;
          const current = buildStep === idx;
          return (
            <div
              key={label}
              className={`build-stage-row ${done || current ? 'active' : ''}`}
            >
              {done ? (
                <CheckCircle2 size={16} color="#10b981" />
              ) : (
                <Loader2 size={16} color={current ? '#34d399' : '#64748b'} className={current ? 'spin' : ''} />
              )}
              <span>{label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function BuildTheatreAndPreview({
  session,
  isBuilding,
  onEnterMainSystem,
  onBackToChat,
  onRegeneratePreview,
}: BuildTheatreAndPreviewProps) {
  // Keep postMessage bridge active only if viewing legacy raw-HTML preview
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; feature?: string } | null;
      if (data && data.type === 'ALIAX_ENTER_MAIN_SYSTEM') {
        onEnterMainSystem(data.feature || 'Main Working System');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onEnterMainSystem]);

  const projectName =
    session.extractedSpec.businessName || session.projectTitle || 'Your Custom System';

  if (isBuilding) {
    return <BuildLoadingTheatre key={projectName} projectName={projectName} />;
  }

  return (
    <section className="preview-fullscreen anim-stage-enter">
      <div className="preview-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="preview-pill-btn" onClick={onBackToChat}>
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>

          {session.previewGenerationCount < 2 && (
            <button type="button" className="preview-pill-btn" onClick={onRegeneratePreview}>
              <RefreshCw size={13} />
              <span>Rebuild</span>
            </button>
          )}
        </div>

        <div className="preview-live-tag">
          <span className="preview-live-dot" />
          <span>Live Mobile Preview</span>
        </div>
      </div>

      {session.previewBlueprint ? (
        <InteractivePreviewCanvas
          blueprint={session.previewBlueprint}
          onOpenFeature={onEnterMainSystem}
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

      <div className="preview-sticky-bottom">
        <div className="preview-sticky-inner">
          <button
            id="open-commitment-modal-btn"
            type="button"
            className="btn btn-emerald btn-full"
            onClick={() => onEnterMainSystem('Main Working System')}
          >
            <span>
              {session.previewBlueprint?.primaryActionLabel ||
                `Unlock Full ${projectName} System`}
            </span>
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}
