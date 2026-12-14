import { useState } from 'react';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import type { PreviewBlueprint } from '../types';

interface InteractivePreviewCanvasProps {
  blueprint: PreviewBlueprint;
  onOpenFeature: (featureLabel: string) => void;
}

const ACCENT_PALETTE: Record<
  PreviewBlueprint['accentColor'],
  { soft: string; border: string; text: string }
> = {
  emerald: {
    soft: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.34)',
    text: '#6ee7b7',
  },
  blue: {
    soft: 'rgba(59, 130, 246, 0.14)',
    border: 'rgba(59, 130, 246, 0.36)',
    text: '#93c5fd',
  },
  amber: {
    soft: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.36)',
    text: '#fcd34d',
  },
  teal: {
    soft: 'rgba(20, 184, 166, 0.14)',
    border: 'rgba(20, 184, 166, 0.36)',
    text: '#5eead4',
  },
  rose: {
    soft: 'rgba(244, 63, 94, 0.14)',
    border: 'rgba(244, 63, 94, 0.36)',
    text: '#fda4af',
  },
};

export function InteractivePreviewCanvas({
  blueprint,
  onOpenFeature,
}: InteractivePreviewCanvasProps) {
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const views = blueprint.views && blueprint.views.length > 0 ? blueprint.views : [];
  const activeView = views[activeTabIdx] || views[0];
  const accent = ACCENT_PALETTE[blueprint.accentColor] || ACCENT_PALETTE.emerald;
  const monogram =
    blueprint.brandName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'AX';

  return (
    <div className="bp-shell anim-stage-enter" id="interactive-preview-canvas">
      {/* Brand Top Header */}
      <div className="bp-header">
        <div className="bp-brand-row">
          <div
            className="bp-monogram"
            style={{
              background: accent.soft,
              borderColor: accent.border,
              color: accent.text,
            }}
          >
            {monogram}
          </div>
          <div>
            <h2 className="bp-brand-name">{blueprint.brandName}</h2>
            <p className="bp-tagline">{blueprint.tagline}</p>
          </div>
        </div>
        <span
          className="bp-status-badge"
          style={{
            background: accent.soft,
            borderColor: accent.border,
            color: accent.text,
          }}
        >
          {blueprint.statusBadge}
        </span>
      </div>

      {/* Hero KPI + Quick Stats */}
      <div className="bp-metrics-grid">
        <div className="bp-hero-metric">
          <span className="bp-metric-label">{blueprint.heroMetric.label}</span>
          <span className="bp-metric-val">{blueprint.heroMetric.value}</span>
          <span className="bp-metric-delta" style={{ color: accent.text }}>
            {blueprint.heroMetric.delta}
          </span>
        </div>

        <div className="bp-quick-stack">
          {blueprint.quickStats.slice(0, 2).map((stat) => (
            <div key={stat.label} className="bp-quick-tile">
              <span>{stat.label}</span>
              <strong>{stat.value}</strong>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Surface Tabs */}
      {views.length > 0 && (
        <div className="bp-tabs-wrap" role="tablist">
          {views.map((view, idx) => {
            const isActive = idx === activeTabIdx;
            return (
              <button
                key={view.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`bp-tab-btn ${isActive ? 'active' : ''}`}
                style={
                  isActive
                    ? {
                        background: accent.soft,
                        borderColor: accent.border,
                        color: accent.text,
                      }
                    : undefined
                }
                onClick={() => setActiveTabIdx(idx)}
              >
                {view.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Active View Action Modules */}
      {activeView && (
        <div className="bp-view-body" key={activeView.id}>
          <div>
            <h3 className="bp-view-title">{activeView.headline}</h3>
            {activeView.description && (
              <p className="bp-view-desc">{activeView.description}</p>
            )}
          </div>

          {activeView.items.map((item) => (
            <button
              key={item.title}
              type="button"
              className="bp-item-btn"
              onClick={() => onOpenFeature(item.title)}
            >
              <div>
                <span className="bp-item-title">{item.title}</span>
                <span className="bp-item-sub">{item.subtitle}</span>
              </div>
              <div className="bp-item-right">
                <span className="bp-item-badge">{item.badge}</span>
                <span
                  className="bp-item-action"
                  style={{
                    background: accent.soft,
                    borderColor: accent.border,
                    color: accent.text,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                  }}
                >
                  <span>{item.actionLabel}</span>
                  <ChevronRight size={12} />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      <div className="bp-guarantee-note">
        <ShieldCheck size={15} color="#34d399" style={{ flexShrink: 0 }} />
        <span>{blueprint.scopeGuarantee}</span>
      </div>
    </div>
  );
}
