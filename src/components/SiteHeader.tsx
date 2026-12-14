import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import type { PublicPlatformConfig } from '../types';

interface SiteHeaderProps {
  config: PublicPlatformConfig;
  rightSlot?: React.ReactNode;
}

export function SiteHeader({ config, rightSlot }: SiteHeaderProps) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="brand-lockup">
          <div className="brand-mark">AX</div>
          <div>
            <div className="brand-name">{config.companyName}</div>
            <div className="brand-sub">Software &amp; App Engineering Desk</div>
          </div>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {rightSlot}
          <span className="cac-badge">
            <ShieldCheck size={14} />
            <span>CAC Reg: {config.cacNumber}</span>
          </span>
        </div>
      </div>
    </header>
  );
}
