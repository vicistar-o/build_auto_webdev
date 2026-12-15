import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Lock,
  Search,
  ShieldCheck,
  Smartphone,
  Monitor,
  X,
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

function SystemArchitectureCard({
  card,
  palette,
  cardIndex,
  visible,
  onInspectFeature,
}: {
  card: BlueprintSystemCard;
  palette: BlueprintThemeTokens;
  cardIndex: number;
  visible: boolean;
  onInspectFeature: (label: string) => void;
}) {
  const [gateState, setGateState] = useState<'idle' | 'approved' | 'rejected'>('idle');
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

  return (
    <div
      className={`bpa-sys-card ${visible ? 'is-wired' : ''}`}
      style={
        {
          '--card-accent': accentColor,
          '--card-soft': accentSoft,
          transitionDelay: visible ? `${cardIndex * 115}ms` : '0ms',
        } as CSSProperties
      }
    >
      <div className="bpa-sys-card-head">
        <span className="bpa-sys-card-dot" style={{ background: accentColor }} />
        <h4 className="bpa-sys-card-title">{card.title}</h4>
      </div>
      <p className="bpa-sys-card-desc">{card.description}</p>

      {card.kind === 'action_button' && (
        <button
          type="button"
          className="bpa-sys-action-btn"
          onClick={() => onInspectFeature(card.items[0] || card.title)}
        >
          <span>{card.items[0] || '+ Open Module'}</span>
        </button>
      )}

      {card.kind === 'dual_tiles' && (
        <div className="bpa-sys-dual-grid">
          {card.items.slice(0, 2).map((item, idx) => (
            <button
              key={item}
              type="button"
              className="bpa-sys-mini-tile"
              onClick={() => onInspectFeature(item)}
            >
              <span className="bpa-sys-mini-icon">
                <WireframeIcon
                  icon={idx === 0 ? 'wallet' : 'shield'}
                  size={20}
                  stroke={accentColor}
                />
              </span>
              <span>{item}</span>
            </button>
          ))}
        </div>
      )}

      {card.kind === 'approve_reject' && (
        <div className="bpa-sys-gate-wrap">
          {(() => {
            const firstLabel = card.items[0] || 'Approve';
            const secondLabel = card.items[1] || 'Reject';
            const isNegativeSecond = /reject|decline|cancel|hold|deny|reschedule|pause/i.test(
              secondLabel
            );
            return (
              <>
                <div className="bpa-sys-gate-row">
                  <button
                    type="button"
                    className={`bpa-gate-btn is-approve ${
                      gateState === 'approved' ? 'is-active' : ''
                    }`}
                    onClick={() => setGateState('approved')}
                  >
                    <Check size={12} strokeWidth={2.8} />
                    <span>{firstLabel}</span>
                  </button>
                  <button
                    type="button"
                    className={`bpa-gate-btn ${
                      isNegativeSecond ? 'is-reject' : 'is-secondary'
                    } ${gateState === 'rejected' ? 'is-active' : ''}`}
                    onClick={() => setGateState('rejected')}
                  >
                    {isNegativeSecond ? (
                      <X size={12} strokeWidth={2.8} />
                    ) : (
                      <Check size={12} strokeWidth={2.6} />
                    )}
                    <span>{secondLabel}</span>
                  </button>
                </div>
                {gateState !== 'idle' && (
                  <div className="bpa-gate-feedback">
                    {gateState === 'approved'
                      ? `✓ Demo: "${firstLabel}" triggered.`
                      : `• Demo: "${secondLabel}" triggered.`}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}

      {card.kind === 'checklist' && (
        <ul className="bpa-sys-checklist">
          {card.items.slice(0, 4).map((item, idx) => (
            <li key={item}>
              <span
                className="bpa-sys-check-dot"
                style={{
                  background:
                    idx === 0 ? palette.primary : idx === 1 ? palette.accent : palette.green,
                }}
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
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
  const [mobileViewMode, setMobileViewMode] = useState<'primary' | 'secondary'>('primary');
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
      className={`bpa-root archetype-${arch.archetype}`}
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

      {/* Mobile / Portrait-Tablet Crisp Screen Switcher (hidden on wide desktop >= 980px) */}
      <div className={`bpa-mobile-switcher ${wireStep >= 3 ? 'is-wired' : ''}`}>
        <button
          type="button"
          className={`bpa-switch-btn ${mobileViewMode === 'primary' ? 'is-active' : ''}`}
          onClick={() => setMobileViewMode('primary')}
        >
          {isMobileSuite ? <Smartphone size={14} /> : <Monitor size={14} />}
          <span>{isMobileSuite ? 'Main App Screen' : 'Main System View'}</span>
        </button>
        <button
          type="button"
          className={`bpa-switch-btn ${mobileViewMode === 'secondary' ? 'is-active' : ''}`}
          onClick={() => setMobileViewMode('secondary')}
        >
          <Smartphone size={14} />
          <span>{isMobileSuite ? 'Live Action Screen' : 'Mobile Phone View'}</span>
        </button>
      </div>

      {/* 2. MAIN ARCHITECTURAL BENTO WORKSPACE (Desktop 3-col / Mobile Vertical Sheet) */}
      <div className="bpa-workspace-grid">
        {/* COLUMN A: PRIMARY DEVICE FRAME (Beat 3 + Beat 4) */}
        <div
          className={`bpa-col-primary ${
            mobileViewMode === 'secondary' ? 'bpa-mobile-hidden' : ''
          } ${wireStep >= 3 ? 'is-wired' : ''}`}
        >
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

        {/* COLUMN B: LIVE MOBILE ACTION SCREEN (Beat 5) */}
        <div
          className={`bpa-col-mobile ${
            mobileViewMode === 'primary' ? 'bpa-mobile-hidden' : ''
          } ${wireStep >= 5 ? 'is-wired' : ''}`}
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

        {/* MOBILE VERTICAL CONNECTOR (shown below active screen on < 980px) */}
        <div
          className={`bpa-v-connector ${wireStep >= 5 ? 'is-wired' : ''}`}
          aria-hidden="true"
        >
          <div className="bpa-v-connector-line" />
          <span className="bpa-v-connector-pill">CONNECTED BACKEND &amp; ADMIN SYSTEMS</span>
          <div className="bpa-v-connector-line" />
        </div>

        {/* COLUMN C: 3 CONNECTED SYSTEM ARCHITECTURE CARDS (Beat 6) */}
        <div className="bpa-col-systems">
          {arch.systemCards.slice(0, 3).map((card, idx) => (
            <SystemArchitectureCard
              key={`${card.title}-${idx}`}
              card={card}
              palette={palette}
              cardIndex={idx}
              visible={wireStep >= 6}
              onInspectFeature={onInspectFeature}
            />
          ))}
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
