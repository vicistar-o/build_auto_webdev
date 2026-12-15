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
import { SiteHeader } from '../components/SiteHeader';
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

  if (error) {
    return (
      <div className="page-shell">
        <div className="main-container">
          <div className="card" style={{ textAlign: 'center', padding: 36 }}>
            <h1 style={{ marginTop: 0 }}>Project Room Not Found</h1>
            <p style={{ color: 'var(--text-secondary)' }}>{error}</p>
            <Link to="/" className="btn btn-primary">
              Return to Engineering Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!session || !config) {
    return (
      <div className="page-shell">
        <div className="main-container">
          <div className="card" style={{ textAlign: 'center', padding: 36 }}>
            Loading your Project Kickoff Room…
          </div>
        </div>
      </div>
    );
  }

  const fee = session.amountNgn || config.commitmentFee;
  const projectTitle = session.projectTitle || session.extractedSpec.businessName || 'Your System';
  const waMsg = `Hello ${config.leadEngineerName.split(' ')[0]}, I completed the ₦${fee.toLocaleString()} Stage-1 setup for ${projectTitle} (Ref: #${session.referenceCode}). Ready to align on my working Stage-1 build.`;
  const waUrl = `https://wa.me/${config.adminWhatsapp}?text=${encodeURIComponent(waMsg)}`;

  return (
    <div className="page-shell">
      <SiteHeader config={config} />

      <div className="main-container">
        <div
          className="card"
          style={{
            background: 'var(--bg-ink-panel)',
            color: '#ffffff',
            borderColor: 'transparent',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <span className="resume-pill">
              <CheckCircle2 size={14} />
              <span>
                {session.paymentStatus === 'paid'
                  ? `₦${fee.toLocaleString()} Stage-1 Setup Confirmed`
                  : `₦${fee.toLocaleString()} Transfer Receipt Received`}
              </span>
            </span>
            <span className="mono" style={{ fontSize: 13, fontWeight: 800, color: '#93c5fd' }}>
              Ref #{session.referenceCode}
            </span>
          </div>

          <h1 style={{ margin: '14px 0 6px', fontSize: 'clamp(1.4rem, 4vw, 1.9rem)', fontWeight: 800 }}>
            {projectTitle} — Engineering Kickoff Room
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: '#cbd5e1', lineHeight: 1.55 }}>
            100% of your <strong>₦{fee.toLocaleString()}</strong> Stage-1 setup fee is credited toward full project deployment.
          </p>

          <div
            style={{
              marginTop: 16,
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(255, 255, 255, 0.08)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 10,
              fontSize: 12,
            }}
          >
            <div>
              <span style={{ color: '#94a3b8', display: 'block' }}>Registered Owner</span>
              <strong>{session.ownerName || 'Confirmed Client'}</strong>
            </div>
            <div>
              <span style={{ color: '#94a3b8', display: 'block' }}>Assigned Lead Engineer</span>
              <strong>{config.leadEngineerName}</strong>
            </div>
            <div>
              <span style={{ color: '#94a3b8', display: 'block' }}>Delivery Line</span>
              <strong className="mono">{session.notifDisplay || session.notifContact}</strong>
            </div>
          </div>

          <div style={{ marginTop: 18, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <a
              id="priority-whatsapp-btn"
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-emerald"
              style={{ flex: '1 1 250px' }}
            >
              <MessageSquare size={18} />
              <span>Open Priority WhatsApp With Lead Engineer ({config.leadEngineerName.split(' ')[0]})</span>
              <ArrowRight size={17} />
            </a>

            {session.stage1Published && (
              <Link
                id="open-stage1-prototype-btn"
                to={`/stage1/${session.slug}`}
                className="btn btn-amber"
              >
                <ExternalLink size={17} />
                <span>Open Live Stage-1 Working Build</span>
              </Link>
            )}

            <Link
              id="start-new-project-btn"
              to="/?new=1"
              className="btn btn-ghost-dark"
            >
              <span>Scope Another Project</span>
            </Link>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 16, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Clock size={20} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: 2 }}>
              What happens in the next 24 hours:
            </strong>
            Your Senior Engineer already has your complete requirements and front preview below—you do not need to type any blueprint or specification yourself. Your testable Stage-1 working system link will be sent directly to{' '}
            <strong className="mono">{session.notifDisplay || session.notifContact}</strong>.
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
          <div className="card">
            <h2 style={{ marginTop: 0, fontSize: 18 }}>{projectTitle} — Structured Scope Summary</h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {session.extractedSpec.coreSummary}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 14 }}>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>TARGET USERS</span>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{session.extractedSpec.targetUsers}</div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>PLATFORMS</span>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{session.extractedSpec.platforms}</div>
              </div>
            </div>

            {session.extractedSpec.keyModules.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <strong style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>Included Core Modules:</strong>
                <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.7 }}>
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
                background: 'var(--emerald-soft)',
                border: '1px solid var(--emerald-border)',
                fontSize: 12,
                fontWeight: 700,
                color: 'hsl(156, 74%, 25%)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <ShieldCheck size={16} />
              <span>{config.companyName} ({config.cacNumber}) · Official ₦{fee.toLocaleString()} Kickoff Credit Applied</span>
            </div>
          </div>
        )}

        {activeTab === 'preview' && (
          <div
            className="card"
            style={{
              padding: session.previewBlueprint ? 0 : 10,
              background: session.previewBlueprint ? 'transparent' : 'var(--bg-surface)',
              border: session.previewBlueprint ? 'none' : undefined,
              boxShadow: session.previewBlueprint ? 'none' : undefined,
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
              <p style={{ padding: 20, textAlign: 'center', color: 'var(--text-secondary)' }}>
                Front preview snapshot unavailable.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
