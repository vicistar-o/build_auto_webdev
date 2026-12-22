import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  Lock,
  MessageSquare,
  Receipt,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { ProjectSessionDTO, PublicPlatformConfig } from '../types';
import { fetchSession, savePaidProject } from '../lib/api';
import { triggerHaptic } from '../lib/haptics';
import { formatMoney } from '../lib/stage4Pricing';
import { trackMetaPurchase } from '../lib/metaPixel';
import {
  buildPaidWhatsAppUrl,
  generateReceiptPng,
  isAuditNdaSession,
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
  const [showReceiptSpotlight, setShowReceiptSpotlight] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState(false);
  const [spotlightSaved, setSpotlightSaved] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState('');
  const celebratedSessionRef = useRef<string | null>(null);
  const downloadFeedbackTimerRef = useRef<number | null>(null);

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
        if (res.session.paymentStatus === 'paid') {
          let alreadyRevealed = false;
          try {
            alreadyRevealed =
              window.localStorage.getItem(`aliax_receipt_revealed_${res.session.id}`) === '1';
          } catch {
            alreadyRevealed = false;
          }
          if (!alreadyRevealed && celebratedSessionRef.current !== res.session.id) {
            celebratedSessionRef.current = res.session.id;
            setShowReceiptSpotlight(true);
            triggerHaptic('celebration');
            recordTelemetryEvent(
              res.session.id,
              'auto_opened_receipt_spotlight',
              'engagement',
              'kickoff_room',
              { slug: res.session.slug }
            );
          }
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
    if (!session || session.paymentStatus !== 'paid') return;
    const amount =
      session.paymentAmount > 0
        ? session.paymentAmount
        : session.amountNgn || config?.commitmentFee || 5000;
    const currency = (session.paymentCurrency || 'NGN').toUpperCase();
    const title = session.projectTitle || session.extractedSpec?.businessName;
    trackMetaPurchase(session.id, session.paymentStatus, amount, currency, title);
  }, [session, config]);

  useEffect(() => {
    if (!session || !config || session.paymentStatus !== 'paid') return;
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

  useEffect(() => {
    return () => {
      if (downloadFeedbackTimerRef.current !== null) {
        window.clearTimeout(downloadFeedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showReceiptSpotlight || !session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        try {
          window.localStorage.setItem(`aliax_receipt_revealed_${session.id}`, '1');
        } catch {
          // Ignore storage restrictions
        }
        recordTelemetryEvent(
          session.id,
          'dismissed_receipt_spotlight',
          'engagement',
          'kickoff_room',
          { slug: session.slug }
        );
        setShowReceiptSpotlight(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showReceiptSpotlight, session]);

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
  const isAuditTrack = isAuditNdaSession(session);
  const channelLabel =
    session.notifMethod === 'email'
      ? 'Email'
      : session.notifMethod === 'sms'
      ? 'SMS'
      : 'WhatsApp';
  const waUrl = buildPaidWhatsAppUrl(session, config);

  function markReceiptRevealed(sessionId: string) {
    try {
      window.localStorage.setItem(`aliax_receipt_revealed_${sessionId}`, '1');
    } catch {
      // Ignore storage restrictions
    }
  }

  function handleDismissSpotlight() {
    if (session) {
      markReceiptRevealed(session.id);
      recordTelemetryEvent(
        session.id,
        'dismissed_receipt_spotlight',
        'engagement',
        'kickoff_room',
        { slug: session.slug }
      );
    }
    setShowReceiptSpotlight(false);
  }

  function handleOpenSpotlight() {
    if (!session) return;
    triggerHaptic('cardReveal');
    setSpotlightSaved(false);
    setShowReceiptSpotlight(true);
    recordTelemetryEvent(
      session.id,
      'opened_receipt_spotlight',
      'engagement',
      'kickoff_room',
      { slug: session.slug }
    );
  }

  async function handleDownloadReceipt(
    source: 'kickoff_card' | 'receipt_spotlight' | 'preview_card' = 'kickoff_card'
  ) {
    if (!session || !config) return;
    recordTelemetryEvent(session.id, 'downloaded_receipt_png', 'engagement', 'kickoff_room', {
      slug: session.slug,
      source,
    });
    triggerHaptic('confirm');
    if (receiptPreview) {
      triggerReceiptDownload(receiptPreview.dataUrl, receiptPreview.filename);
    } else {
      const generated = await generateReceiptPng(session, config);
      setReceiptPreview({ dataUrl: generated.dataUrl, filename: generated.filename });
      triggerReceiptDownload(generated.dataUrl, generated.filename);
    }
    if (source === 'receipt_spotlight') {
      setSpotlightSaved(true);
    }
    setDownloadFeedback(true);
    if (downloadFeedbackTimerRef.current !== null) {
      window.clearTimeout(downloadFeedbackTimerRef.current);
    }
    downloadFeedbackTimerRef.current = window.setTimeout(() => {
      setDownloadFeedback(false);
    }, 3500);
  }

  async function handleCheckVerificationStatus() {
    if (!slug || !session || checkingVerification) return;
    triggerHaptic('medium');
    setCheckingVerification(true);
    setVerificationNotice('');
    recordTelemetryEvent(
      session.id,
      'clicked_check_verification_status',
      'engagement',
      'kickoff_room',
      { slug: session.slug, paymentStatus: session.paymentStatus }
    );
    try {
      const res = await fetchSession(slug);
      setSession(res.session);
      setConfig(res.config);
      if (res.session.paymentStatus === 'paid') {
        savePaidProject(res.session);
        let alreadyRevealed = false;
        try {
          alreadyRevealed =
            window.localStorage.getItem(`aliax_receipt_revealed_${res.session.id}`) === '1';
        } catch {
          alreadyRevealed = false;
        }
        if (!alreadyRevealed && celebratedSessionRef.current !== res.session.id) {
          celebratedSessionRef.current = res.session.id;
          setShowReceiptSpotlight(true);
          triggerHaptic('celebration');
        }
      } else {
        const timeLabel = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        setVerificationNotice(
          `Still verifying against our bank alert — check again shortly. (Checked at ${timeLabel})`
        );
      }
    } catch {
      setVerificationNotice('Unable to reach server right now. Please try again in a moment.');
    } finally {
      setCheckingVerification(false);
    }
  }

  if (session.paymentStatus !== 'paid') {
    const isProofUploaded = session.paymentStatus === 'proof_uploaded';
    return (
      <div style={lightCanvasStyle}>
        <div className="main-container" style={{ paddingTop: 16, paddingBottom: 36 }}>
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

          <div style={{ marginBottom: 12 }}>
            <Link
              id="back-to-home-link"
              to="/"
              onClick={() =>
                recordTelemetryEvent(
                  session.id,
                  'clicked_kickoff_back_home',
                  'navigation',
                  'kickoff_room',
                  { slug: session.slug, paymentStatus: session.paymentStatus }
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
              <span>Back to Home</span>
            </Link>
          </div>

          <div className="kickoff-pending-card">
            <div className="kickoff-pending-header">
              <span className="kickoff-pending-pill">
                <Clock size={14} />
                <span>
                  {isProofUploaded
                    ? 'PENDING VERIFICATION · TRANSFER UNDER REVIEW'
                    : isAuditTrack
                    ? 'PAYMENT PENDING · ROOM LOCKED'
                    : 'PAYMENT PENDING · KICKOFF LOCKED'}
                </span>
              </span>
              <span className="mono" style={{ fontSize: 13, fontWeight: 800, color: '#fde68a' }}>
                Ref #{session.referenceCode}
              </span>
            </div>

            <div style={{ padding: 20 }}>
              <h1
                style={{
                  margin: '0 0 8px',
                  fontSize: 'clamp(1.3rem, 4vw, 1.75rem)',
                  fontWeight: 800,
                  color: '#052617',
                  letterSpacing: '-0.02em',
                  lineHeight: 1.25,
                }}
              >
                {isProofUploaded
                  ? 'Transfer Proof Submitted · Verification in Progress'
                  : `${projectTitle} · Payment Required to Unlock`}
              </h1>
              <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
                {isProofUploaded
                  ? isAuditTrack
                    ? 'Our team is matching your transfer proof against our bank alert. Verification typically takes 30 minutes to 1 hour. Once confirmed, your Official Payment Receipt and Confidential Project Room will unlock here automatically.'
                    : 'Our team is matching your transfer proof against our bank alert. Verification typically takes 30 minutes to 1 hour. Once confirmed, your Official Payment Receipt and Senior Engineer Kickoff Room will unlock here automatically.'
                  : isAuditTrack
                  ? 'Complete your setup deposit to unlock your Official Payment Receipt and Confidential Project Room.'
                  : 'Complete your setup deposit to unlock your Official Payment Receipt and Senior Engineer Kickoff Room.'}
              </p>

              {isProofUploaded && (
                <div className="kickoff-pending-checklist" aria-label="Verification progress">
                  <div className="kickoff-pending-step">
                    <CheckCircle2 size={16} color="#059669" style={{ flexShrink: 0 }} />
                    <span>{isAuditTrack ? 'Confidential project details saved' : 'Project brief & scope saved'}</span>
                  </div>
                  <div className="kickoff-pending-step">
                    <CheckCircle2 size={16} color="#059669" style={{ flexShrink: 0 }} />
                    <span>Transfer proof received ({formattedFee})</span>
                  </div>
                  <div className="kickoff-pending-step kickoff-pending-step--waiting">
                    <Clock size={16} color="#d97706" style={{ flexShrink: 0 }} />
                    <span>Bank alert confirmation in progress (30–60 mins)</span>
                  </div>
                  <div className="kickoff-pending-step kickoff-pending-step--locked">
                    <Lock size={16} color="#64748b" style={{ flexShrink: 0 }} />
                    <span>
                      Official Receipt &amp; Senior Engineer WhatsApp unlock automatically once confirmed
                    </span>
                  </div>
                </div>
              )}

              <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  id="check-verification-status-btn"
                  type="button"
                  onClick={handleCheckVerificationStatus}
                  disabled={checkingVerification}
                  className="btn"
                  style={{
                    width: '100%',
                    background: '#052617',
                    color: '#ffffff',
                    fontWeight: 800,
                    justifyContent: 'center',
                    padding: '12px 16px',
                  }}
                >
                  <RefreshCw
                    size={16}
                    className={checkingVerification ? 'anim-spin' : undefined}
                  />
                  <span>
                    {checkingVerification
                      ? 'Checking Verification Status...'
                      : 'Check Verification Status'}
                  </span>
                </button>

                {verificationNotice && (
                  <p
                    id="verification-status-notice"
                    style={{
                      margin: 0,
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: '#92400e',
                      background: '#fef3c7',
                      border: '1px solid rgba(217, 119, 6, 0.30)',
                      borderRadius: 10,
                      padding: '8px 12px',
                    }}
                  >
                    {verificationNotice}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div style={{ ...lightCardStyle, marginBottom: 16 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 800, color: '#052617' }}>
              Project File Summary
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 12,
                fontSize: 12.5,
              }}
            >
              <div>
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Registered Owner</span>
                <strong style={{ color: '#052617' }}>{session.ownerName || 'Pending Owner'}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Project Name</span>
                <strong style={{ color: '#052617' }}>{projectTitle}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Delivery Line</span>
                <strong className="mono" style={{ color: '#052617' }}>
                  {session.notifDisplay || session.notifContact || 'Saved'}
                </strong>
              </div>
              {session.budgetRange && (
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Project Budget</span>
                  <strong style={{ color: '#052617' }}>{session.budgetRange}</strong>
                </div>
              )}
              {session.launchTimeline && (
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>
                    {isAuditTrack ? 'Start Timeline' : 'Launch Timeline'}
                  </span>
                  <strong style={{ color: '#052617' }}>{session.launchTimeline}</strong>
                </div>
              )}
            </div>

            <div
              style={{
                marginTop: 16,
                paddingTop: 14,
                borderTop: '1px solid rgba(15, 23, 42, 0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <span style={{ fontSize: 12, color: '#64748b' }}>
                You can safely close this page — return anytime from the homepage to check your status.
              </span>
              <Link
                to="/"
                className="btn btn-outline"
                style={{
                  background: '#ffffff',
                  color: '#052617',
                  borderColor: 'rgba(5, 38, 23, 0.18)',
                  fontWeight: 700,
                }}
              >
                <ArrowLeft size={14} />
                <span>Back to Home</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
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

          <button
            id="view-official-receipt-btn"
            type="button"
            onClick={handleOpenSpotlight}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 700,
              color: '#052617',
              padding: '7px 13px',
              borderRadius: 999,
              background: '#ecfdf5',
              border: '1px solid rgba(5, 150, 105, 0.30)',
              cursor: 'pointer',
            }}
          >
            <Receipt size={14} color="#059669" />
            <span>View Official Receipt</span>
          </button>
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
              {isAuditTrack
                ? `${projectTitle} · Confidential Project Room`
                : `${projectTitle} · Engineering Kickoff Room`}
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
                <a
                  id="priority-whatsapp-btn"
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    triggerHaptic('heavy');
                    recordTelemetryEvent(
                      session.id,
                      'clicked_kickoff_direct_whatsapp',
                      'engagement',
                      'kickoff_room',
                      { slug: session.slug, source: 'kickoff_card' }
                    );
                  }}
                  className="btn"
                  style={{
                    width: '100%',
                    background: '#00c46a',
                    color: '#052617',
                    fontWeight: 800,
                    boxShadow: '0 8px 20px rgba(0, 196, 106, 0.24)',
                    justifyContent: 'center',
                    textDecoration: 'none',
                  }}
                >
                  <MessageSquare size={18} />
                  <span>Message Senior Engineer on WhatsApp</span>
                  <ArrowRight size={17} />
                </a>

                <button
                  id="download-receipt-png-btn"
                  type="button"
                  onClick={() => handleDownloadReceipt('kickoff_card')}
                  className="btn btn-outline"
                  style={{
                    width: '100%',
                    background: '#ffffff',
                    color: downloadFeedback ? '#047857' : '#052617',
                    borderColor: downloadFeedback
                      ? 'rgba(5, 150, 105, 0.45)'
                      : 'rgba(5, 38, 23, 0.18)',
                    fontWeight: 700,
                    justifyContent: 'center',
                  }}
                >
                  <Download size={16} />
                  <span>
                    {downloadFeedback
                      ? 'Official Receipt Saved ✓'
                      : 'Download Official Receipt (PNG)'}
                  </span>
                </button>

                <p style={{ margin: 0, fontSize: 12, color: '#475569', lineHeight: 1.45 }}>
                  Your receipt details &amp; reference code are pre-filled in WhatsApp. Save the PNG copy for your records.
                </p>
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
                  <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>
                    {isAuditTrack ? 'Start Timeline' : 'Launch Timeline'}
                  </span>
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
                onClick={() => handleDownloadReceipt('preview_card')}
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
                <span>{downloadFeedback ? 'Saved ✓' : 'Save PNG'}</span>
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
            {isAuditTrack ? (
              <>
                Your Senior Engineer will send your written confidentiality agreement (NDA) and reach out directly via {channelLabel} (
                <strong className="mono" style={{ color: '#052617' }}>
                  {session.notifDisplay || session.notifContact}
                </strong>
                ) to review your project details and prepare your written technical plan &amp; fixed cost.
              </>
            ) : (
              <>
                Your Senior Engineer already has your complete requirements and interactive blueprint below, so you do not need to type any specification yourself. Your clickable sample preview link will be sent directly to{' '}
                <strong className="mono" style={{ color: '#052617' }}>
                  {session.notifDisplay || session.notifContact}
                </strong>
                .
              </>
            )}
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
            {isAuditTrack ? 'Confidential Project Scope' : 'Auto-Generated System Scope'}
          </button>
          {!isAuditTrack && (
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
          )}
        </div>

        {(isAuditTrack || activeTab === 'spec') && (
          <div style={lightCardStyle}>
            <h2 style={{ marginTop: 0, fontSize: 18, color: '#052617' }}>
              {isAuditTrack
                ? `${projectTitle} · Confidential Project Scope`
                : `${projectTitle} · Structured Scope Summary`}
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
                  {isAuditTrack ? 'Technical Review & NDA Focus:' : 'Included Core Modules:'}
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
                {isAuditTrack
                  ? `${config.companyName} (${config.cacNumber}) · Official ${formattedFee} Setup Deposit Credit Applied`
                  : `${config.companyName} (${config.cacNumber}) · Official ${formattedFee} Kickoff Credit Applied`}
              </span>
            </div>
          </div>
        )}

        {!isAuditTrack && activeTab === 'preview' && (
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
            ) : session.previewHtml && !session.previewHtml.includes('ALIAX_AUDIT_BRIEF') ? (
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

      {/* Cinematic Official Receipt Spotlight Overlay */}
      {showReceiptSpotlight && (
        <div
          id="official-receipt-spotlight"
          className="receipt-spotlight-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-spotlight-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleDismissSpotlight();
            }
          }}
        >
          <div className="receipt-spotlight-sheet">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span className="receipt-spotlight-badge">
                <CheckCircle2 size={13} />
                <span>
                  {session.paymentStatus === 'paid'
                    ? 'Payment Confirmed'
                    : 'Receipt Submitted'}
                </span>
              </span>
              <span className="mono" style={{ fontSize: 12, fontWeight: 800, color: '#059669' }}>
                Ref #{session.referenceCode}
              </span>
            </div>

            <div>
              <h2
                id="receipt-spotlight-title"
                style={{
                  margin: 0,
                  fontSize: 17,
                  fontWeight: 800,
                  color: '#052617',
                  letterSpacing: '-0.02em',
                  lineHeight: 1.25,
                }}
              >
                {projectTitle} · {formattedFee} Official Receipt
              </h2>
            </div>

            <div className="receipt-spotlight-frame">
              {receiptPreview ? (
                <img
                  src={receiptPreview.dataUrl}
                  alt={`Official Payment Receipt for ${projectTitle}`}
                  style={{
                    width: '100%',
                    maxHeight: '46dvh',
                    objectFit: 'contain',
                    borderRadius: 10,
                    display: 'block',
                  }}
                />
              ) : (
                <div
                  className="receipt-spotlight-skeleton"
                  aria-label="Preparing your official receipt"
                />
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <a
                id="spotlight-whatsapp-btn"
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  triggerHaptic('heavy');
                  markReceiptRevealed(session.id);
                  recordTelemetryEvent(
                    session.id,
                    'clicked_kickoff_direct_whatsapp',
                    'engagement',
                    'kickoff_room',
                    { slug: session.slug, source: 'receipt_spotlight' }
                  );
                }}
                className="btn"
                style={{
                  width: '100%',
                  background: '#00c46a',
                  color: '#052617',
                  fontWeight: 800,
                  boxShadow: '0 8px 20px rgba(0, 196, 106, 0.24)',
                  justifyContent: 'center',
                  textDecoration: 'none',
                  padding: '11px 16px',
                }}
              >
                <MessageSquare size={17} />
                <span>Message Senior Engineer on WhatsApp</span>
                <ArrowRight size={16} />
              </a>

              <button
                id="spotlight-download-receipt-btn"
                type="button"
                onClick={() => handleDownloadReceipt('receipt_spotlight')}
                className="btn btn-outline"
                style={{
                  width: '100%',
                  background: '#ffffff',
                  color: spotlightSaved ? '#047857' : '#052617',
                  borderColor: spotlightSaved
                    ? 'rgba(5, 150, 105, 0.45)'
                    : 'rgba(5, 38, 23, 0.18)',
                  fontWeight: 700,
                  justifyContent: 'center',
                  padding: '10px 14px',
                }}
              >
                <Download size={16} />
                <span>
                  {spotlightSaved
                    ? 'Receipt Saved to Device ✓'
                    : 'Download Official Receipt (PNG)'}
                </span>
              </button>

              <button
                id="dismiss-receipt-spotlight-btn"
                type="button"
                onClick={handleDismissSpotlight}
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  color: '#052617',
                  fontWeight: 700,
                  fontSize: 13,
                  padding: '8px 12px',
                  borderRadius: 10,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <span>Continue to Project Room</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
