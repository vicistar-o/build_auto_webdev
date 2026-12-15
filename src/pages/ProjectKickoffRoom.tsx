import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import type { ProjectSessionDTO, PublicPlatformConfig } from '../types';
import { fetchSession } from '../lib/api';
import { formatMoney } from '../lib/stage4Pricing';
import { InteractivePreviewCanvas } from '../components/InteractivePreviewCanvas';

export function ProjectKickoffRoom() {
  const { slug } = useParams<{ slug: string }>();
  const [session, setSession] = useState<ProjectSessionDTO | null>(null);
  const [config, setConfig] = useState<PublicPlatformConfig | null>(null);
  const [activeTab, setActiveTab] = useState<'spec' | 'preview'>('spec');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!slug) return;
    let active = true;
    fetchSession(slug)
      .then((res) => {
        if (!active) return;
        setSession(res.session);
        setConfig(res.config);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Project not found');
      });
    return () => {
      active = false;
    };
  }, [slug]);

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
  const waMsg = `Hello ${config.leadEngineerName.split(' ')[0]}, I completed the ${formattedFee} Stage-1 setup for ${projectTitle} (Ref: #${session.referenceCode}). Ready to align on my working Stage-1 build.`;
  const waUrl = `https://wa.me/${config.adminWhatsapp}?text=${encodeURIComponent(waMsg)}`;

  return (
    <div style={lightCanvasStyle}>
      <div className="main-container" style={{ paddingTop: 16 }}>
        {/* Aliax Light Studio Floating Pill Header */}
        <header className="entry-topbar-pill" style={{ marginBottom: 18 }}>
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
                  ? `${formattedFee} Stage-1 Setup Confirmed`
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
              100% of your <strong>{formattedFee}</strong> Stage-1 setup fee is credited toward full project deployment.
            </p>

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
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Assigned Senior Expert</span>
                <strong style={{ color: '#052617' }}>{config.leadEngineerName}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Delivery Line</span>
                <strong className="mono" style={{ color: '#052617' }}>
                  {session.notifDisplay || session.notifContact}
                </strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Paid Setup Credit</span>
                <strong className="mono" style={{ color: '#059669' }}>{formattedFee}</strong>
              </div>
              {session.budgetRange && (
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Target Budget Range</span>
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

            <div style={{ marginTop: 18, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <a
                id="priority-whatsapp-btn"
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                style={{
                  flex: '1 1 250px',
                  background: '#00c46a',
                  color: '#052617',
                  fontWeight: 800,
                  boxShadow: '0 8px 20px rgba(0, 196, 106, 0.22)',
                }}
              >
                <MessageSquare size={18} />
                <span>Open Priority WhatsApp With {config.leadEngineerName.split(' ')[0]}</span>
                <ArrowRight size={17} />
              </a>

              {session.stage1Published && (
                <Link
                  id="open-stage1-prototype-btn"
                  to={`/stage1/${session.slug}`}
                  className="btn"
                  style={{
                    background: '#052617',
                    color: '#ffffff',
                    fontWeight: 700,
                  }}
                >
                  <ExternalLink size={17} />
                  <span>Open Live Stage-1 Working Build</span>
                </Link>
              )}

              <Link
                id="start-new-project-btn"
                to="/?new=1"
                className="btn btn-outline"
                style={{
                  background: '#ffffff',
                  color: '#052617',
                  borderColor: 'rgba(5, 38, 23, 0.2)',
                }}
              >
                <span>Scope Another Project</span>
              </Link>
            </div>
          </div>
        </div>

        <div style={{ ...lightCardStyle, marginBottom: 16, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Clock size={20} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 13, lineHeight: 1.55, color: '#475569' }}>
            <strong style={{ color: '#052617', display: 'block', marginBottom: 2 }}>
              What happens in the next 24 hours:
            </strong>
            Your Senior Expert already has your complete requirements and front preview below, so you do not need to type any specification yourself. Your testable Stage-1 working system link will be sent directly to{' '}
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
            onClick={() => setActiveTab('spec')}
          >
            <FileCheck2 size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Auto-Generated System Scope
          </button>
          <button
            id="kickoff-tab-preview"
            type="button"
            className={`tab-btn ${activeTab === 'preview' ? 'active' : ''}`}
            onClick={() => setActiveTab('preview')}
          >
            Saved Front Preview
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
                title="Saved Front Preview"
                sandbox="allow-scripts"
                srcDoc={session.previewHtml}
                style={{ width: '100%', height: 520, border: 'none', borderRadius: 12 }}
              />
            ) : (
              <p style={{ padding: 20, textAlign: 'center', color: '#475569' }}>
                Front preview snapshot unavailable.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
