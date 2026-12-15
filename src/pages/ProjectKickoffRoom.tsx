import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  MessageSquare,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import type { ProjectSessionDTO, PublicPlatformConfig } from '../types';
import { fetchSession, savePaidProject } from '../lib/api';
import { formatMoney } from '../lib/stage4Pricing';
import {
  buildPaidWhatsAppUrl,
  generateReceiptPng,
  shareOrDownloadReceiptToWhatsApp,
  triggerReceiptDownload,
} from '../lib/receiptCard';
import { InteractivePreviewCanvas } from '../components/InteractivePreviewCanvas';
import {
  initGlobalTelemetryLifecycle,
  recordTelemetryEvent,
  setTelemetrySessionId,
  useScrollDepthTracker,
} from '../lib/telemetry';

export function ProjectKickoffRoom() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [session, setSession] = useState<ProjectSessionDTO | null>(null);
  const [config, setConfig] = useState<PublicPlatformConfig | null>(null);
  const [activeTab, setActiveTab] = useState<'spec' | 'preview'>('spec');
  const [error, setError] = useState('');
  const [receiptPreview, setReceiptPreview] = useState<{
    dataUrl: string;
    filename: string;
  } | null>(null);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');

  useScrollDepthTracker(session?.id ?? null, 'kickoff_room');

  useEffect(() => {
    initGlobalTelemetryLifecycle();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let needsGestureRearm = true;
    const armGuard = (force = false) => {
      const cur = (window.history.state as { aliaxKickoffGuard?: string } | null)?.aliaxKickoffGuard;
      if (force || cur !== 'active') {
        if (cur !== 'guard') {
          window.history.replaceState({ aliaxKickoffGuard: 'guard' }, '');
        }
        window.history.pushState({ aliaxKickoffGuard: 'active', ts: Date.now() }, '');
      }
    };
    armGuard(false);

    const onFirstGesture = () => {
      if (!needsGestureRearm) return;
      needsGestureRearm = false;
      armGuard(true);
    };

    const onPopState = () => {
      navigate('/', { replace: true });
    };

    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture, { capture: true });
      window.removeEventListener('touchstart', onFirstGesture, { capture: true });
      window.removeEventListener('keydown', onFirstGesture, { capture: true });
      window.removeEventListener('popstate', onPopState);
    };
  }, [navigate]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    fetchSession(slug)
      .then((res) => {
        if (!active) return;
        setSession(res.session);
        setConfig(res.config);
        setTelemetrySessionId(res.session.id);
        recordTelemetryEvent(res.session.id, 'viewed_kickoff_room', 'navigation', 'kickoff_room', {
          slug: res.session.slug,
          paymentStatus: res.session.paymentStatus,
        });
        if (
          res.session.paymentStatus === 'paid' ||
          res.session.paymentStatus === 'proof_uploaded'
        ) {
          savePaidProject(res.session);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Project not found');
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!session || !config) return;
    let active = true;
    generateReceiptPng(session, config)
      .then((res) => {
        if (!active) return;
        setReceiptPreview({ dataUrl: res.dataUrl, filename: res.filename });
      })
      .catch(() => {
        // Non-fatal: buttons still generate/open WhatsApp cleanly
      });
    return () => {
      active = false;
    };
  }, [session, config]);

  const lightCanvasStyle: React.CSSProperties = {
    minHeight: '100dvh',
    display: 'flex',
    flexDirection: 'column',
    background: 'linear-gradient(180deg, #f5faf7 0%, #f8fafb 48%, #ffffff 100%)',
    color: '#0f172a',
  };

  const lightCardStyle: React.CSSProperties = {
    background: '#ffffff',
    borderRadius: 18,
    border: '1px solid rgba(15, 23, 42, 0.08)',
    boxShadow: '0 8px 26px rgba(15, 23, 42, 0.05)',
    padding: 20,
  };

  if (error) {
    return (
      <div style={lightCanvasStyle}>
        <div className="main-container">
          <div style={{ ...lightCardStyle, textAlign: 'center', padding: 36 }}>
            <h1 style={{ marginTop: 0, color: '#052617' }}>Project Room Not Found</h1>
            <p style={{ color: '#475569' }}>{error}</p>
            <Link
              to="/"
              className="btn"
              style={{ background: '#00c46a', color: '#052617', fontWeight: 800 }}
            >
              Return to Engineering Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!session || !config) {
    return (
      <div style={lightCanvasStyle}>
        <div className="main-container">
          <div style={{ ...lightCardStyle, textAlign: 'center', padding: 36, color: '#475569' }}>
            Loading your Project Kickoff Room...
          </div>
        </div>
      </div>
    );
  }

  const displayCurrency = (session.paymentCurrency || 'NGN').toUpperCase();
  const displayAmount =
    session.paymentAmount > 0 ? session.paymentAmount : session.amountNgn || config.commitmentFee;
  const formattedFee = formatMoney(displayAmount, displayCurrency);
  const projectTitle = session.projectTitle || session.extractedSpec.businessName || 'Your System';
  const waUrl = buildPaidWhatsAppUrl(session, config);

  async function handleShareReceiptToWhatsApp() {
    if (!session || !config || sharingBusy) return;
    recordTelemetryEvent(
      session.id,
      'clicked_kickoff_share_receipt_whatsapp',
      'engagement',
      'kickoff_room',
      { slug: session.slug }
    );
    setSharingBusy(true);
    setShareFeedback('');
    try {
      const outcome = await shareOrDownloadReceiptToWhatsApp(session, config);
      if (outcome === 'downloaded_and_opened') {
        setShareFeedback('Official Receipt PNG downloaded and WhatsApp opened.');
      } else {
        setShareFeedback('Receipt ready to send.');
      }
    } catch {
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setSharingBusy(false);
    }
  }

  async function handleDownloadReceipt() {
    if (!session || !config) return;
    recordTelemetryEvent(session.id, 'downloaded_receipt_png', 'engagement', 'kickoff_room', {
      slug: session.slug,
    });
    if (receiptPreview) {
      triggerReceiptDownload(receiptPreview.dataUrl, receiptPreview.filename);
      return;
    }
    const generated = await generateReceiptPng(session, config);
    setReceiptPreview({ dataUrl: generated.dataUrl, filename: generated.filename });
    triggerReceiptDownload(generated.dataUrl, generated.filename);
  }

  return (
    <div style={lightCanvasStyle}>
      <div className="main-container" style={{ paddingTop: 16, paddingBottom: 36 }}>
        {/* Aliax Light Studio Floating Pill Header */}
        <header className="entry-topbar-pill" style={{ marginBottom: 14 }}>
          <Link to="/" className="entry-brand-lockup" style={{ textDecoration: 'none', color: 'inherit' }}>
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
          </Link>

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 11px',
              borderRadius: 999,
              background: '#ecfdf5',
              border: '1px solid rgba(5, 150, 105, 0.25)',
              color: '#052617',
              fontSize: 11,
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            <ShieldCheck size={13} color="#059669" />
            <span>CAC {config.cacNumber}</span>
          </span>
        </header>

        {/* Top Navigation Back to Home / New Project */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <Link
            id="back-to-home-link"
            to="/"
            onClick={() =>
              recordTelemetryEvent(
                session.id,
                'clicked_kickoff_back_home',
                'navigation',
                'kickoff_room',
                { slug: session.slug }
              )
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 700,
              color: '#052617',
              textDecoration: 'none',
              padding: '7px 12px',
              borderRadius: 999,
              background: '#ffffff',
              border: '1px solid rgba(5, 38, 23, 0.14)',
            }}
          >
            <ArrowLeft size={14} />
            <span>Back to Home / New Project</span>
          </Link>
        </div>

        {/* Primary Light Studio Kickoff Card with #052617 Forest Header Accent */}
        <div
          style={{
            ...lightCardStyle,
            padding: 0,
            overflow: 'hidden',
            marginBottom: 16,
            border: '1px solid rgba(5, 38, 23, 0.12)',
          }}
        >
          <div
            style={{
              background: '#052617',
              color: '#ffffff',
              padding: '14px 20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11,
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(0, 196, 106, 0.18)',
                color: '#6ee7b7',
              }}
            >
              <CheckCircle2 size={14} />
              <span>
                {session.paymentStatus === 'paid'
                  ? `${formattedFee} Setup Deposit Confirmed`
                  : `${formattedFee} Transfer Receipt Received`}
              </span>
            </span>
            <span className="mono" style={{ fontSize: 13, fontWeight: 800, color: '#a7f3d0' }}>
              Ref #{session.referenceCode}
            </span>
          </div>

          <div style={{ padding: 20 }}>
            <h1
              style={{
                margin: '0 0 6px',
                fontSize: 'clamp(1.35rem, 4vw, 1.85rem)',
                fontWeight: 800,
                color: '#052617',
                letterSpacing: '-0.02em',
              }}
            >
              {projectTitle} · Engineering Kickoff Room
            </h1>
            <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.55 }}>
              100% of your <strong>{formattedFee}</strong> setup deposit is credited toward your main project fee.
            </p>

            {/* Immediate Direct WhatsApp Action Block */}
            <div
              style={{
                marginTop: 16,
                padding: 14,
                borderRadius: 14,
                background: '#ecfdf5',
                border: '1px solid rgba(5, 150, 105, 0.26)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  id="share-receipt-whatsapp-btn"
                  type="button"
                  onClick={handleShareReceiptToWhatsApp}
                  disabled={sharingBusy}
                  className="btn"
                  style={{
                    width: '100%',
                    background: '#00c46a',
                    color: '#052617',
                    fontWeight: 800,
                    boxShadow: '0 8px 20px rgba(0, 196, 106, 0.24)',
                    justifyContent: 'center',
                  }}
                >
                  <MessageSquare size={18} />
                  <span>
                    {sharingBusy
                      ? 'Preparing Official Receipt...'
                      : 'Send Receipt & Message Engineer on WhatsApp'}
                  </span>
                  <ArrowRight size={17} />
                </button>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <a
                    id="priority-whatsapp-btn"
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      recordTelemetryEvent(
                        session.id,
                        'clicked_kickoff_direct_whatsapp',
                        'engagement',
                        'kickoff_room',
                        { slug: session.slug }
                      )
                    }
                    className="btn btn-outline"
                    style={{
                      flex: '1 1 200px',
                      background: '#ffffff',
                      color: '#052617',
                      borderColor: 'rgba(5, 38, 23, 0.18)',
                      fontWeight: 700,
                      justifyContent: 'center',
                    }}
                  >
                    <MessageSquare size={16} />
                    <span>Open WhatsApp Chat Directly</span>
                  </a>

                  <button
                    id="download-receipt-png-btn"
                    type="button"
                    onClick={handleDownloadReceipt}
                    className="btn btn-outline"
                    style={{
                      flex: '1 1 200px',
                      background: '#ffffff',
                      color: '#052617',
                      borderColor: 'rgba(5, 38, 23, 0.18)',
                      fontWeight: 700,
                      justifyContent: 'center',
                    }}
                  >
                    <Download size={16} />
                    <span>Download Official Receipt (PNG)</span>
                  </button>
                </div>

                {shareFeedback && (
                  <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: '#047857' }}>
                    {shareFeedback}
                  </p>
                )}
              </div>
            </div>

            {/* Live Clickable Sample Preview Block */}
            {session.stage1Published && (
              <div
                style={{
                  marginTop: 14,
                  padding: 14,
                  borderRadius: 14,
                  background: '#f5faf7',
                  border: '1px solid rgba(5, 38, 23, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ fontSize: 13, color: '#052617' }}>
                  <strong style={{ display: 'block' }}>Your Clickable Sample Preview Is Ready</strong>
                  <span style={{ color: '#475569', fontSize: 12 }}>
                    Test the live interactive build prepared by your Senior Engineer.
                  </span>
                </div>
                <Link
                  id="open-sample-preview-btn"
                  to={`/stage1/${session.slug}`}
                  onClick={() =>
                    recordTelemetryEvent(
                      session.id,
                      'clicked_open_sample_preview',
                      'engagement',
                      'kickoff_room',
                      { slug: session.slug }
                    )
                  }
                  className="btn"
                  style={{
                    background: '#00c46a',
                    color: '#052617',
                    fontWeight: 800,
                  }}
                >
                  <ExternalLink size={16} />
                  <span>Open Your Sample Preview</span>
                </Link>
              </div>
            )}

            {/* Client Project Dossier Grid */}
            <div
              style={{
                marginTop: 16,
                padding: '14px 16px',
                borderRadius: 14,
                background: '#f5faf7',
                border: '1px solid rgba(5, 38, 23, 0.08)',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 12,
                fontSize: 12,
              }}
            >
              <div>
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Registered Owner</span>
                <strong style={{ color: '#052617' }}>{session.ownerName || 'Confirmed Client'}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Assigned Senior Engineer</span>
                <strong style={{ color: '#052617' }}>{config.leadEngineerName}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Delivery Line</span>
                <strong className="mono" style={{ color: '#052617' }}>
                  {session.notifDisplay || session.notifContact}
                </strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Paid Setup Deposit</span>
                <strong className="mono" style={{ color: '#059669' }}>{formattedFee}</strong>
              </div>
              {session.budgetRange && (
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Project Budget</span>
                  <strong style={{ color: '#052617' }}>{session.budgetRange}</strong>
                </div>
              )}
              {session.launchTimeline && (
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Launch Timeline</span>
                  <strong style={{ color: '#052617' }}>{session.launchTimeline}</strong>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Official Receipt Preview Card */}
        {receiptPreview && (
          <div style={{ ...lightCardStyle, marginBottom: 16 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Receipt size={18} color="#059669" />
                <strong style={{ fontSize: 15, color: '#052617' }}>
                  Official Payment Receipt Preview
                </strong>
              </div>
              <button
                type="button"
                onClick={handleDownloadReceipt}
                className="btn btn-outline"
                style={{
                  padding: '6px 12px',
                  fontSize: 12,
                  background: '#ffffff',
                  color: '#052617',
                  borderColor: 'rgba(5, 38, 23, 0.18)',
                }}
              >
                <Download size={14} />
                <span>Save PNG</span>
              </button>
            </div>
            <div
              style={{
                borderRadius: 14,
                overflow: 'hidden',
                border: '1px solid rgba(5, 38, 23, 0.10)',
                background: '#f5faf7',
                display: 'flex',
                justifyContent: 'center',
                padding: 10,
              }}
            >
              <img
                src={receiptPreview.dataUrl}
                alt={`Official Payment Receipt for ${projectTitle}`}
                style={{
                  width: '100%',
                  maxWidth: 420,
                  height: 'auto',
                  borderRadius: 10,
                  display: 'block',
                }}
              />
            </div>
          </div>
        )}

        <div style={{ ...lightCardStyle, marginBottom: 16, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Clock size={20} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 13, lineHeight: 1.55, color: '#475569' }}>
            <strong style={{ color: '#052617', display: 'block', marginBottom: 2 }}>
              What happens in the next 24 hours:
            </strong>
            Your Senior Engineer already has your complete requirements and interactive blueprint below, so you do not need to type any specification yourself. Your clickable sample preview link will be sent directly to{' '}
            <strong className="mono" style={{ color: '#052617' }}>
              {session.notifDisplay || session.notifContact}
            </strong>
            .
          </div>
        </div>

        <div className="tabs-row">
          <button
            id="kickoff-tab-spec"
            type="button"
            className={`tab-btn ${activeTab === 'spec' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('spec');
              recordTelemetryEvent(session.id, 'switched_kickoff_tab', 'engagement', 'kickoff_room', {
                tab: 'spec',
              });
            }}
          >
            <FileCheck2 size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Auto-Generated System Scope
          </button>
          <button
            id="kickoff-tab-preview"
            type="button"
            className={`tab-btn ${activeTab === 'preview' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('preview');
              recordTelemetryEvent(session.id, 'switched_kickoff_tab', 'engagement', 'kickoff_room', {
                tab: 'preview',
              });
            }}
          >
            Interactive Blueprint
          </button>
        </div>

        {activeTab === 'spec' && (
          <div style={lightCardStyle}>
            <h2 style={{ marginTop: 0, fontSize: 18, color: '#052617' }}>
              {projectTitle} · Structured Scope Summary
            </h2>
            <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
              {session.extractedSpec.coreSummary}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 14 }}>
              <div style={{ padding: 12, borderRadius: 12, background: '#f5faf7', border: '1px solid rgba(5, 38, 23, 0.08)' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>TARGET USERS</span>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4, color: '#052617' }}>
                  {session.extractedSpec.targetUsers}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: '#f5faf7', border: '1px solid rgba(5, 38, 23, 0.08)' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>PLATFORMS</span>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4, color: '#052617' }}>
                  {session.extractedSpec.platforms}
                </div>
              </div>
            </div>

            {session.extractedSpec.keyModules.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <strong style={{ fontSize: 13, display: 'block', marginBottom: 8, color: '#052617' }}>
                  Included Core Modules:
                </strong>
                <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.7, color: '#334155' }}>
                  {session.extractedSpec.keyModules.map((mod) => (
                    <li key={mod}>{mod}</li>
                  ))}
                </ul>
              </div>
            )}

            <div
              style={{
                marginTop: 16,
                padding: 12,
                borderRadius: 12,
                background: '#ecfdf5',
                border: '1px solid rgba(5, 150, 105, 0.25)',
                fontSize: 12,
                fontWeight: 700,
                color: '#052617',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <ShieldCheck size={16} color="#059669" />
              <span>
                {config.companyName} ({config.cacNumber}) · Official {formattedFee} Kickoff Credit Applied
              </span>
            </div>
          </div>
        )}

        {activeTab === 'preview' && (
          <div
            style={{
              ...lightCardStyle,
              padding: session.previewBlueprint ? 0 : 10,
              background: session.previewBlueprint ? 'transparent' : '#ffffff',
              border: session.previewBlueprint ? 'none' : lightCardStyle.border,
              boxShadow: session.previewBlueprint ? 'none' : lightCardStyle.boxShadow,
            }}
          >
            {session.previewBlueprint ? (
              <InteractivePreviewCanvas
                blueprint={session.previewBlueprint}
                animateWiring={false}
                onInspectFeature={() => setActiveTab('spec')}
              />
            ) : session.previewHtml ? (
              <iframe
                id="kickoff-saved-preview-iframe"
                title="Saved Interactive Blueprint"
                sandbox="allow-scripts"
                srcDoc={session.previewHtml}
                style={{ width: '100%', height: 520, border: 'none', borderRadius: 12 }}
              />
            ) : (
              <p style={{ padding: 20, textAlign: 'center', color: '#475569' }}>
                Interactive blueprint snapshot unavailable.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
