import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Layers,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  BlueprintArchitecture,
  BlueprintSystemCard,
  PreviewBlueprint,
} from '../types';
import {
  BLUEPRINT_PALETTES,
  BlueprintBrandBadge,
  WireframeIcon,
  type BlueprintThemeTokens,
} from './BlueprintWireframeIcons';

interface InteractivePreviewCanvasProps {
  blueprint: PreviewBlueprint;
  animateWiring?: boolean;
  onInspectFeature: (featureLabel: string) => void;
  onWiringComplete?: () => void;
}

function synthesizeArchitecture(blueprint: PreviewBlueprint): BlueprintArchitecture {
  const brand = blueprint.brandName || 'Custom System';
  const brandUpper = brand.toUpperCase().slice(0, 22);
  const slug = brand.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 18) || 'aliaxproject';
  const firstView = blueprint.views[0];
  const secondView = blueprint.views[1];
  const thirdView = blueprint.views[2];

  const palette =
    blueprint.accentColor === 'blue'
      ? 'navy_gold'
      : blueprint.accentColor === 'amber'
      ? 'orange_charcoal'
      : blueprint.accentColor === 'rose'
      ? 'crimson_slate'
      : 'forest_emerald';

  return {
    archetype: 'service_booking',
    palette,
    brandSubtitle: (blueprint.tagline || 'CUSTOM SOFTWARE SYSTEM').toUpperCase().slice(0, 42),
    blueprintTag: `${brandUpper} · SYSTEM BLUEPRINT`,
    domainOrWindowTitle: `${slug}.com`,
    pillars: [
      { title: blueprint.heroMetric.label, subtitle: blueprint.heroMetric.value, tone: 'primary' },
      {
        title: blueprint.quickStats[0]?.label || 'Fast Access',
        subtitle: blueprint.quickStats[0]?.value || 'Mobile & Web Ready',
        tone: 'accent',
      },
      {
        title: blueprint.quickStats[1]?.label || 'Admin Control',
        subtitle: blueprint.quickStats[1]?.value || 'Real-Time Sync',
        tone: 'green',
      },
    ],
    sidebarItems: blueprint.views.map((v) => v.label).concat(['Payments', 'Records']).slice(0, 5),
    topActionLabel: firstView?.items[0]?.actionLabel || 'Get Started',
    heroHeadline: `${brand} — ${blueprint.tagline}`,
    heroTags: [blueprint.statusBadge || 'Live System', 'Mobile Friendly', 'Admin Sync'],
    modeLabel: firstView?.headline || 'Main System Modules',
    modeTabs: blueprint.views.map((v) => v.label),
    subFilters: ['Active View', 'Instant Sync'],
    tiles: (firstView?.items || []).slice(0, 4).map((item, idx) => ({
      title: item.title,
      subtitle: item.subtitle,
      priceOrMeta: item.badge,
      badge: idx === 0 ? 'CORE' : 'INCLUDED',
      icon: idx === 0 ? 'calendar' : idx === 1 ? 'wallet' : idx === 2 ? 'shield' : 'grid',
      actionLabel: item.actionLabel || 'Open',
    })),
    primaryCtaLabel: `Start ${brand}`,
    mobileScreen: {
      title: 'LIVE MOBILE SCREEN',
      statusLeft: blueprint.statusBadge || 'Synced',
      statusRight: 'Live',
      headline: secondView?.headline || `${brand} Mobile`,
      rows: (secondView?.items || firstView?.items || []).slice(0, 4).map((it, idx) => ({
        label: it.title,
        value: it.badge,
        active: idx === 0,
      })),
      footerStatus: 'Everything syncs live with your Admin Dashboard',
    },
    systemCards: [
      {
        title: (secondView?.headline || 'ADMIN CONTROL PANEL').toUpperCase().slice(0, 32),
        description: secondView?.description || 'Approve requests and manage every record cleanly.',
        kind: 'approve_reject',
        accent: 'green',
        items: ['Approve', 'Review'],
      },
      {
        title: (thirdView?.headline || 'PAYMENTS & RECEIPTS').toUpperCase().slice(0, 32),
        description: thirdView?.description || 'Accept Paystack online or verify bank transfers.',
        kind: 'dual_tiles',
        accent: 'primary',
        items: ['Paystack Online', 'Bank Transfer'],
      },
      {
        title: 'AUTOMATED ALERTS & SYNC',
        description: blueprint.scopeGuarantee || 'Instant WhatsApp updates and cloud backups included.',
        kind: 'checklist',
        accent: 'accent',
        items: ['Instant WhatsApp Alerts', 'Cloud Backup Records', 'Full Owner Control'],
      },
    ],
  };
}

function splitBrandName(name: string): { first: string; rest: string } {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return { first: name, rest: '' };
  return {
    first: parts.slice(0, -1).join(' '),
    rest: parts[parts.length - 1],
  };
}

function formatSystemRowTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'System Module';
  // Convert ALL-CAPS architectural headers into crisp, scannable Title Case
  if (trimmed === trimmed.toUpperCase()) {
    const minor = new Set(['and', 'or', 'of', 'the', 'in', 'to', 'for', '&']);
    return trimmed
      .toLowerCase()
      .split(/\s+/)
      .map((word, idx) => {
        if (idx > 0 && minor.has(word)) return word;
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ');
  }
  return trimmed;
}

function BackendIncludedCard({
  cards,
  palette,
  visible,
}: {
  cards: BlueprintSystemCard[];
  palette: BlueprintThemeTokens;
  visible: boolean;
}) {
  return (
    <div className={`bpa-backend-card ${visible ? 'is-wired' : ''}`}>
      <div className="bpa-backend-card-head">
        <div className="bpa-backend-head-left">
          <span className="bpa-backend-head-dot" style={{ background: palette.green }} />
          <h4 className="bpa-backend-card-title">WHAT RUNS BEHIND THE SCENES</h4>
        </div>
        <span className="bpa-backend-included-pill">INCLUDED</span>
      </div>

      <div className="bpa-backend-rows">
        {cards.slice(0, 3).map((card, idx) => {
          const accentColor =
            card.accent === 'primary'
              ? palette.primary
              : card.accent === 'accent'
              ? palette.accent
              : palette.green;
          const accentSoft =
            card.accent === 'primary'
              ? palette.primarySoft
              : card.accent === 'accent'
              ? palette.accentSoft
              : palette.greenSoft;

          const IconComponent =
            card.kind === 'approve_reject'
              ? ShieldCheck
              : card.kind === 'dual_tiles'
              ? CreditCard
              : Activity;

          return (
            <div
              key={`${card.title}-${idx}`}
              className={`bpa-backend-row ${visible ? 'is-wired' : ''}`}
              style={{ transitionDelay: visible ? `${idx * 95}ms` : '0ms' }}
            >
              <div
                className="bpa-backend-icon-badge"
                style={{ background: accentSoft, color: accentColor }}
                aria-hidden="true"
              >
                <IconComponent size={17} strokeWidth={2.2} />
              </div>
              <div className="bpa-backend-row-copy">
                <div className="bpa-backend-row-title">{formatSystemRowTitle(card.title)}</div>
                <p className="bpa-backend-row-desc">{card.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function InteractivePreviewCanvas({
  blueprint,
  animateWiring = true,
  onInspectFeature,
  onWiringComplete,
}: InteractivePreviewCanvasProps) {
  const arch = useMemo(
    () => blueprint.architecture || synthesizeArchitecture(blueprint),
    [blueprint]
  );
  const palette = BLUEPRINT_PALETTES[arch.palette] || BLUEPRINT_PALETTES.forest_emerald;
  const brandParts = useMemo(() => splitBrandName(blueprint.brandName), [blueprint.brandName]);

  // Progressive 6-beat CAD line-by-line wiring animation state
  const [wireStep, setWireStep] = useState<number>(() => {
    if (!animateWiring) return 6;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return 6;
    }
    return 0;
  });

  // Live interactive UI state inside the blueprint (so tapping controls feels alive!)
  const [activeSidebarIdx, setActiveSidebarIdx] = useState(0);
  const [activeModeIdx, setActiveModeIdx] = useState(0);
  const [activeSubFilterIdx, setActiveSubFilterIdx] = useState(0);
  const [activeMobileRowIdx, setActiveMobileRowIdx] = useState(() => {
    const idx = arch.mobileScreen.rows.findIndex((r) => r.active);
    return idx >= 0 ? idx : 0;
  });
  const [activeExamCell, setActiveExamCell] = useState(12);

  useEffect(() => {
    if (!animateWiring) {
      onWiringComplete?.();
      return;
    }
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      const done = window.setTimeout(() => {
        setWireStep(6);
        onWiringComplete?.();
      }, 0);
      return () => window.clearTimeout(done);
    }

    const timers = [
      window.setTimeout(() => setWireStep(1), 70),
      window.setTimeout(() => setWireStep(2), 450),
      window.setTimeout(() => setWireStep(3), 920),
      window.setTimeout(() => setWireStep(4), 1480),
      window.setTimeout(() => setWireStep(5), 2050),
      window.setTimeout(() => {
        setWireStep(6);
        onWiringComplete?.();
      }, 2620),
    ];

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [animateWiring, onWiringComplete]);

  const themeVars = {
    '--bpa-primary': palette.primary,
    '--bpa-primary-mid': palette.primaryMid,
    '--bpa-primary-dark': palette.primaryDark,
    '--bpa-primary-soft': palette.primarySoft,
    '--bpa-accent': palette.accent,
    '--bpa-accent-dark': palette.accentDark,
    '--bpa-accent-soft': palette.accentSoft,
    '--bpa-green': palette.green,
    '--bpa-green-dark': palette.greenDark,
    '--bpa-green-soft': palette.greenSoft,
    '--bpa-green-text': palette.greenText,
  } as CSSProperties;

  const isMobileSuite = arch.archetype === 'mobile_app_suite';
  const isMarketplace = arch.archetype === 'marketplace_store';
  const isWorkspace = arch.archetype === 'workspace_portal';

  const activeModeName = arch.modeTabs[activeModeIdx] || arch.modeTabs[0] || '';
  const activeSidebarName = arch.sidebarItems[activeSidebarIdx] || arch.sidebarItems[0] || '';

  return (
    <div
      id="interactive-preview-canvas"
      className={`bpa-root archetype-${arch.archetype} ${
        wireStep >= 1 && wireStep < 6 ? 'is-wiring-active' : ''
      } ${wireStep >= 1 ? 'is-wired' : ''}`}
      style={themeVars}
    >
      {/* 1. ARCHITECTURAL BLUEPRINT HEADER (Beat 1 + Beat 2) */}
      <header className={`bpa-header-bar ${wireStep >= 1 ? 'is-wired' : ''}`}>
        <div className="bpa-header-top-row">
          <div className="bpa-brand-lockup">
            <BlueprintBrandBadge brandName={blueprint.brandName} palette={palette} size={44} />
            <div className="bpa-brand-copy">
              <h2 className="bpa-brand-name">
                <span className="bpa-brand-first">{brandParts.first}</span>
                {brandParts.rest && (
                  <>
                    {' '}
                    <span className="bpa-brand-rest">{brandParts.rest}</span>
                  </>
                )}
              </h2>
              <span className="bpa-brand-sub">{arch.brandSubtitle}</span>
            </div>
          </div>

          <div className="bpa-stamp-box">
            <span>{arch.blueprintTag}</span>
          </div>
        </div>

        {/* 3 Color-Coded Architectural Pillar Pills (Beat 2) */}
        <div className="bpa-pillars-row">
          {arch.pillars.slice(0, 3).map((pillar, idx) => (
            <div
              key={`${pillar.title}-${idx}`}
              className={`bpa-pillar-pill tone-${pillar.tone} ${wireStep >= 2 ? 'is-wired' : ''}`}
              style={{ transitionDelay: wireStep >= 2 ? `${idx * 110}ms` : '0ms' }}
            >
              <strong>{pillar.title}</strong>
              <span>{pillar.subtitle}</span>
            </div>
          ))}
        </div>
      </header>

      {/* 2. MAIN ARCHITECTURAL BENTO WORKSPACE (Desktop 3-col / Mobile Vertical Sheet) */}
      <div className="bpa-workspace-grid">
        {/* COLUMN A: PRIMARY DEVICE FRAME (Beat 3 + Beat 4) */}
        <div className={`bpa-col-primary ${wireStep >= 3 ? 'is-wired' : ''}`}>
          {isMobileSuite ? (
            /* PURE MOBILE APP ARCHETYPE — PHONE 1 (Main App Home Screen) */
            <div className="bpa-phone-frame bpa-phone-primary">
              <div className="bpa-phone-notch" aria-hidden="true">
                <span className="bpa-phone-pill" />
              </div>
              <div className="bpa-phone-statusbar">
                <span>9:41</span>
                <span className="bpa-phone-status-tag">{blueprint.statusBadge}</span>
              </div>

              <div className="bpa-phone-app-top">
                <div className="bpa-mini-brand-row">
                  <BlueprintBrandBadge brandName={blueprint.brandName} palette={palette} size={26} />
                  <strong>{blueprint.brandName}</strong>
                </div>
                <button
                  type="button"
                  className="bpa-top-cta-pill"
                  onClick={() => onInspectFeature(arch.topActionLabel)}
                >
                  {arch.topActionLabel}
                </button>
              </div>

              <div className="bpa-hero-banner is-compact" style={{ background: palette.heroBg }}>
                <div className="bpa-hero-headline">{arch.heroHeadline}</div>
                <div className="bpa-hero-tags">
                  {arch.heroTags.slice(0, 3).map((tag) => (
                    <span key={tag} className="bpa-hero-tag">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className={`bpa-section-inner ${wireStep >= 4 ? 'is-wired' : ''}`}>
                <div className="bpa-mode-tabs is-compact" role="tablist">
                  {arch.modeTabs.slice(0, 3).map((tab, idx) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={activeModeIdx === idx}
                      className={`bpa-mode-tab ${activeModeIdx === idx ? 'is-active' : ''}`}
                      onClick={() => setActiveModeIdx(idx)}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <div className="bpa-tiles-grid is-two-col">
                  {arch.tiles.slice(0, 4).map((tile, idx) => (
                    <button
                      key={`${tile.title}-${idx}`}
                      type="button"
                      className={`bpa-tile-card ${wireStep >= 4 ? 'is-wired' : ''}`}
                      style={{ transitionDelay: wireStep >= 4 ? `${idx * 85}ms` : '0ms' }}
                      onClick={() => onInspectFeature(tile.title)}
                    >
                      <div className="bpa-tile-icon-box">
                        <WireframeIcon icon={tile.icon} size={28} stroke={palette.primary} />
                      </div>
                      <div className="bpa-tile-title">{tile.title}</div>
                      {tile.priceOrMeta && <div className="bpa-tile-meta">{tile.priceOrMeta}</div>}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="bpa-primary-wire-btn"
                  onClick={() => onInspectFeature(arch.primaryCtaLabel)}
                >
                  <span>{arch.primaryCtaLabel}</span>
                </button>
              </div>

              <div className="bpa-phone-bottom-nav">
                {arch.sidebarItems.slice(0, 4).map((item, idx) => (
                  <button
                    key={item}
                    type="button"
                    className={`bpa-phone-nav-item ${activeSidebarIdx === idx ? 'is-active' : ''}`}
                    onClick={() => setActiveSidebarIdx(idx)}
                  >
                    <span className="bpa-phone-nav-dot" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* DESKTOP BROWSER / WORKSPACE WINDOW (Wrightsville CBT / eliMama / Service Booking) */
            <div className="bpa-window-frame">
              {/* Window / Browser Top Chrome */}
              <div className={`bpa-window-chrome ${isWorkspace ? 'is-desktop-app' : 'is-browser'}`}>
                <div className="bpa-chrome-dots">
                  <span className={isWorkspace ? 'hollow' : 'red'} />
                  <span className={isWorkspace ? 'hollow' : 'yellow'} />
                  <span className={isWorkspace ? 'hollow' : 'green'} />
                </div>
                {isWorkspace ? (
                  <div className="bpa-chrome-title">{arch.domainOrWindowTitle}</div>
                ) : (
                  <div className="bpa-chrome-url">
                    <Lock size={10} strokeWidth={2.4} />
                    <span>{arch.domainOrWindowTitle}</span>
                  </div>
                )}
                <div className="bpa-chrome-right-tag">{activeModeName || blueprint.statusBadge}</div>
              </div>

              {/* Inner App Top Bar */}
              <div className="bpa-app-topbar">
                <div className="bpa-mini-brand-row">
                  <BlueprintBrandBadge brandName={blueprint.brandName} palette={palette} size={26} />
                  <strong>{blueprint.brandName}</strong>
                </div>

                {isMarketplace ? (
                  <div className="bpa-wire-searchbar" aria-hidden="true">
                    <Search size={12} />
                    <span>Search {activeSidebarName.toLowerCase()}...</span>
                  </div>
                ) : (
                  <div className="bpa-live-status-pill">
                    <span className="bpa-live-status-dot" />
                    <span>{blueprint.statusBadge}</span>
                  </div>
                )}

                <button
                  type="button"
                  className="bpa-top-cta-pill"
                  onClick={() => onInspectFeature(arch.topActionLabel)}
                >
                  {arch.topActionLabel}
                </button>
              </div>

              {/* Inner Body: Sidebar + Main Canvas */}
              <div className="bpa-window-body">
                {/* Interactive Sidebar Navigation */}
                <aside className="bpa-sidebar">
                  {arch.sidebarItems.slice(0, 6).map((item, idx) => (
                    <button
                      key={item}
                      type="button"
                      className={`bpa-sidebar-item ${activeSidebarIdx === idx ? 'is-active' : ''}`}
                      onClick={() => setActiveSidebarIdx(idx)}
                    >
                      <span className="bpa-sidebar-bullet" />
                      <span>{item}</span>
                    </button>
                  ))}
                </aside>

                {/* Main Content Panel */}
                <div className="bpa-main-panel">
                  {/* Branded Hero Banner */}
                  <div className="bpa-hero-banner" style={{ background: palette.heroBg }}>
                    <div className="bpa-hero-kicker">
                      {activeSidebarName} · {activeModeName}
                    </div>
                    <div className="bpa-hero-headline">{arch.heroHeadline}</div>
                    <div className="bpa-hero-tags">
                      {arch.heroTags.slice(0, 3).map((tag) => (
                        <span key={tag} className="bpa-hero-tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Interactive Mode Tabs + Tiles (Beat 4) */}
                  <div className={`bpa-module-stage ${wireStep >= 4 ? 'is-wired' : ''}`}>
                    <div className="bpa-mode-header-row">
                      <span className="bpa-mode-label">{arch.modeLabel}</span>
                      {arch.subFilters.length > 0 && (
                        <div className="bpa-subfilters-row">
                          {arch.subFilters.slice(0, 3).map((flt, idx) => (
                            <button
                              key={flt}
                              type="button"
                              className={`bpa-subfilter-pill ${
                                activeSubFilterIdx === idx ? 'is-active' : ''
                              }`}
                              onClick={() => setActiveSubFilterIdx(idx)}
                            >
                              {flt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bpa-mode-tabs" role="tablist">
                      {arch.modeTabs.slice(0, 4).map((tab, idx) => (
                        <button
                          key={tab}
                          type="button"
                          role="tab"
                          aria-selected={activeModeIdx === idx}
                          className={`bpa-mode-tab ${activeModeIdx === idx ? 'is-active' : ''}`}
                          onClick={() => setActiveModeIdx(idx)}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>

                    {/* 4 Wireframe Feature / Product Tiles */}
                    <div className="bpa-tiles-grid">
                      {arch.tiles.slice(0, 4).map((tile, idx) => (
                        <div
                          key={`${tile.title}-${idx}`}
                          className={`bpa-tile-card ${wireStep >= 4 ? 'is-wired' : ''}`}
                          style={{ transitionDelay: wireStep >= 4 ? `${idx * 90}ms` : '0ms' }}
                        >
                          {tile.badge && <span className="bpa-tile-badge">{tile.badge}</span>}
                          <div className="bpa-tile-icon-box">
                            <WireframeIcon icon={tile.icon} size={30} stroke={palette.primary} />
                          </div>
                          <div className="bpa-tile-title">{tile.title}</div>
                          {tile.subtitle && <div className="bpa-tile-sub">{tile.subtitle}</div>}
                          {tile.priceOrMeta && (
                            <div className="bpa-tile-meta">{tile.priceOrMeta}</div>
                          )}
                          <button
                            type="button"
                            className={`bpa-tile-action-btn ${
                              isMarketplace ? 'is-whatsapp' : ''
                            }`}
                            onClick={() => onInspectFeature(`${tile.title} (${tile.actionLabel || 'Open'})`)}
                          >
                            <span>{tile.actionLabel || 'Open'}</span>
                            <ChevronRight size={12} strokeWidth={2.4} />
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="bpa-primary-wire-btn"
                      onClick={() => onInspectFeature(arch.primaryCtaLabel)}
                    >
                      <span>{arch.primaryCtaLabel}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* DESKTOP CONNECTOR 1 (Primary Screen <-> Live Mobile Screen) */}
        <div
          className={`bpa-h-connector ${wireStep >= 5 ? 'is-wired' : ''}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 36 120" fill="none" preserveAspectRatio="none">
            <line
              x1="2"
              y1="60"
              x2="32"
              y2="60"
              stroke={palette.primary}
              strokeWidth="1.8"
              strokeDasharray="4 4"
              className="bpa-wire-path"
            />
            <polygon points="34,60 27,56 27,64" fill={palette.primary} />
          </svg>
        </div>

        {/* MOBILE COMPACT KEY FLOWS STRIP (replaces dead tab toggle on < 980px) */}
        <div className={`bpa-key-flows-card ${wireStep >= 5 ? 'is-wired' : ''}`}>
          <div className="bpa-key-flows-head">
            <div className="bpa-key-flows-title-wrap">
              <Layers size={14} strokeWidth={2.3} style={{ color: palette.primary }} />
              <span className="bpa-key-flows-kicker">KEY FLOWS INCLUDED</span>
            </div>
            <span className="bpa-key-flows-status">{arch.mobileScreen.statusLeft}</span>
          </div>

          <div className="bpa-key-flows-sub">{arch.mobileScreen.headline}</div>

          <div className="bpa-key-flows-rows">
            {arch.mobileScreen.rows.slice(0, 4).map((row, idx) => (
              <div
                key={`${row.label}-${idx}`}
                className={`bpa-key-flow-row ${row.active ? 'is-highlighted' : ''}`}
              >
                <div className="bpa-key-flow-left">
                  <span
                    className="bpa-key-flow-dot"
                    style={{ background: row.active ? palette.green : palette.primary }}
                  />
                  <span className="bpa-key-flow-label">{row.label}</span>
                </div>
                {row.value && <span className="bpa-key-flow-val">{row.value}</span>}
              </div>
            ))}
          </div>

          <div className="bpa-key-flows-footer">
            <CheckCircle2 size={13} strokeWidth={2.4} style={{ color: palette.green, flexShrink: 0 }} />
            <span>{arch.mobileScreen.footerStatus}</span>
          </div>
        </div>

        {/* COLUMN B: LIVE MOBILE ACTION SCREEN (Desktop 3-Col Bento, Beat 5) */}
        <div
          className={`bpa-col-mobile bpa-desktop-only-col ${wireStep >= 5 ? 'is-wired' : ''}`}
        >
          <div className="bpa-phone-frame">
            <div className="bpa-phone-notch" aria-hidden="true">
              <span className="bpa-phone-pill" />
            </div>

            <div className="bpa-phone-header">
              <span className="bpa-phone-title">{arch.mobileScreen.title}</span>
              <span className="bpa-phone-live-badge">{arch.mobileScreen.statusRight}</span>
            </div>

            <div className="bpa-phone-subbar">
              <span>{arch.mobileScreen.statusLeft}</span>
              <button
                type="button"
                className="bpa-phone-mini-submit"
                onClick={() => onInspectFeature(arch.mobileScreen.title)}
              >
                Action
              </button>
            </div>

            <div className="bpa-phone-body">
              <div className="bpa-phone-headline">{arch.mobileScreen.headline}</div>

              <div className="bpa-phone-rows">
                {arch.mobileScreen.rows.slice(0, 4).map((row, idx) => {
                  const isActive = activeMobileRowIdx === idx;
                  return (
                    <button
                      key={`${row.label}-${idx}`}
                      type="button"
                      className={`bpa-phone-row-btn ${isActive ? 'is-active' : ''}`}
                      onClick={() => setActiveMobileRowIdx(idx)}
                    >
                      <span className="bpa-phone-row-label">{row.label}</span>
                      {row.value && <span className="bpa-phone-row-val">{row.value}</span>}
                    </button>
                  );
                })}
              </div>

              {/* Interactive compact matrix for workspace/CBT archetype */}
              {isWorkspace && (
                <div className="bpa-exam-matrix" aria-label="Interactive question navigator">
                  {Array.from({ length: 15 }, (_, idx) => {
                    const num = idx + 1;
                    const answered = num < 10 && num !== 5;
                    const current = num === activeExamCell;
                    return (
                      <button
                        key={num}
                        type="button"
                        className={`bpa-matrix-cell ${answered ? 'is-done' : ''} ${
                          current ? 'is-current' : ''
                        }`}
                        onClick={() => setActiveExamCell(num)}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Balanced Live Summary Tiles (eliminates dead space inside tall desktop phone frame) */}
              {!isWorkspace && (
                <div className="bpa-phone-summary-box">
                  <div className="bpa-phone-summary-head">
                    <span className="bpa-live-status-dot" />
                    <span>LIVE SYNC OVERVIEW</span>
                  </div>
                  <div className="bpa-phone-stats-pair">
                    <div className="bpa-phone-stat-card">
                      <span>{blueprint.quickStats[0]?.label || 'Access'}</span>
                      <strong>{blueprint.quickStats[0]?.value || 'Mobile & Web'}</strong>
                    </div>
                    <div className="bpa-phone-stat-card">
                      <span>{blueprint.quickStats[1]?.label || 'Admin Sync'}</span>
                      <strong>{blueprint.quickStats[1]?.value || 'Real-Time'}</strong>
                    </div>
                  </div>
                </div>
              )}

              <div className="bpa-phone-actions-row">
                <button
                  type="button"
                  className="bpa-phone-sec-btn"
                  onClick={() =>
                    setActiveMobileRowIdx((prev) =>
                      prev > 0 ? prev - 1 : Math.max(0, arch.mobileScreen.rows.length - 1)
                    )
                  }
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="bpa-phone-pri-btn"
                  onClick={() =>
                    setActiveMobileRowIdx((prev) =>
                      (prev + 1) % Math.max(1, arch.mobileScreen.rows.length)
                    )
                  }
                >
                  Next
                </button>
              </div>
            </div>

            <div className="bpa-phone-footer-sync">
              <CheckCircle2 size={13} strokeWidth={2.5} />
              <span>{arch.mobileScreen.footerStatus}</span>
            </div>
          </div>
        </div>

        {/* DESKTOP CONNECTOR 2 (Screens <-> 3 Connected Backend System Cards) */}
        <div
          className={`bpa-h-connector is-triple ${wireStep >= 5 ? 'is-wired' : ''}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 42 360" fill="none" preserveAspectRatio="none">
            <line
              x1="40"
              y1="58"
              x2="4"
              y2="58"
              stroke={palette.primary}
              strokeWidth="1.8"
              strokeDasharray="4 4"
              className="bpa-wire-path"
            />
            <polygon points="2,58 9,54 9,62" fill={palette.primary} />

            <line
              x1="40"
              y1="180"
              x2="4"
              y2="180"
              stroke={palette.accent}
              strokeWidth="1.8"
              strokeDasharray="4 4"
              className="bpa-wire-path"
            />
            <polygon points="2,180 9,176 9,184" fill={palette.accent} />

            <line
              x1="40"
              y1="302"
              x2="4"
              y2="302"
              stroke={palette.green}
              strokeWidth="1.8"
              strokeDasharray="4 4"
              className="bpa-wire-path"
            />
            <polygon points="2,302 9,298 9,306" fill={palette.green} />
          </svg>
        </div>

        {/* MOBILE VERTICAL CONNECTOR (shown below Key Flows on < 980px) */}
        <div
          className={`bpa-v-connector ${wireStep >= 5 ? 'is-wired' : ''}`}
          aria-hidden="true"
        >
          <div className="bpa-v-connector-line" />
          <span className="bpa-v-connector-node" />
          <div className="bpa-v-connector-line" />
        </div>

        {/* COLUMN C: CLEAN SCANNABLE BACKEND INCLUDED CARD (Beat 6) */}
        <div className="bpa-col-systems">
          <BackendIncludedCard
            cards={arch.systemCards}
            palette={palette}
            visible={wireStep >= 6}
          />
        </div>
      </div>

      {/* Scope Assurance Strip */}
      <div className={`bpa-assurance-strip ${wireStep >= 6 ? 'is-wired' : ''}`}>
        <ShieldCheck size={15} strokeWidth={2.4} style={{ color: palette.green, flexShrink: 0 }} />
        <span>{blueprint.scopeGuarantee}</span>
      </div>
    </div>
  );
}
