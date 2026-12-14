import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, MessageSquare, ShieldCheck } from 'lucide-react';
import type { PublicPlatformConfig } from '../types';
import { fetchStage1Prototype } from '../lib/api';

export function Stage1PrototypePage() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<{
    projectTitle: string;
    ownerName: string;
    referenceCode: string;
    stage1Html: string;
  } | null>(null);
  const [config, setConfig] = useState<PublicPlatformConfig | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!slug) return;
    let active = true;
    fetchStage1Prototype(slug)
      .then((res) => {
        if (!active) return;
        setData({
          projectTitle: res.session.projectTitle,
          ownerName: res.session.ownerName,
          referenceCode: res.session.referenceCode,
          stage1Html: res.session.stage1Html,
        });
        setConfig(res.config);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load Stage-1 build');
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
            <h1 style={{ marginTop: 0 }}>Stage-1 Working Build Pending</h1>
            <p style={{ color: 'var(--text-secondary)' }}>{error}</p>
            <Link to={`/project/${slug || ''}`} className="btn btn-primary">
              Back to Kickoff Room
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!data || !config) {
    return (
      <div className="page-shell">
        <div className="main-container">
          <div className="card" style={{ textAlign: 'center', padding: 36 }}>
            Loading Stage-1 Working Build…
          </div>
        </div>
      </div>
    );
  }

  const waText = `Hello ${config.leadEngineerName.split(' ')[0]}, I tested the Stage-1 working build for ${data.projectTitle} (Ref: #${data.referenceCode}) and I am ready to finalize full development milestones.`;
  const waUrl = `https://wa.me/${config.adminWhatsapp}?text=${encodeURIComponent(waText)}`;

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: '#f3f6fa' }}>
      <div
        style={{
          background: '#0d2142',
          color: '#ffffff',
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color="#34d399" />
          <div>
            <strong style={{ fontSize: 14, display: 'block' }}>
              {data.projectTitle} · Interactive Stage-1 Working Build
            </strong>
            <span style={{ fontSize: 11, color: '#93c5fd' }}>
              Prepared for {data.ownerName || 'Client'} · {config.companyName} ({config.cacNumber})
            </span>
          </div>
        </div>

        <a
          id="stage1-approve-whatsapp-btn"
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-emerald"
          style={{ minHeight: 40, padding: '8px 14px', fontSize: 13 }}
        >
          <MessageSquare size={15} />
          <span>Approve Stage-1 &amp; Discuss Full Build</span>
          <ArrowRight size={15} />
        </a>
      </div>

      <iframe
        id="stage1-working-iframe"
        title={`${data.projectTitle} Stage-1 Working Build`}
        sandbox="allow-scripts"
        srcDoc={data.stage1Html}
        style={{ flex: 1, width: '100%', minHeight: 'calc(100dvh - 64px)', border: 'none' }}
      />
    </div>
  );
}
