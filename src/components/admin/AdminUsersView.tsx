import { MessageSquare, Search, Trash2, Users, X } from 'lucide-react';
import type { ProjectSessionDTO } from '../../types';
import {
  buildWhatsAppHref,
  formatFlagLabel,
  formatTimeAgo,
  getFlagTone,
  getSessionAmountDisplay,
  getSessionStageBadge,
  getUserIdentity,
  type SortMode,
  type UserFilter,
} from './adminUtils';

export interface AdminUsersViewProps {
  sessions: ProjectSessionDTO[];
  selectedId: string | null;
  filter: UserFilter;
  onFilterChange: (f: UserFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortMode: SortMode;
  onSortChange: (s: SortMode) => void;
  counts: Record<UserFilter, number>;
  leadEngineerName: string;
  onSelectSession: (id: string) => void;
  onQuickDelete?: (session: ProjectSessionDTO) => void;
}

const FILTER_TABS: Array<{ key: UserFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'leads', label: 'Leads' },
  { key: 'paid', label: 'Paid' },
  { key: 'flagged', label: 'Flagged' },
  { key: 'dropped_final', label: 'Dropped' },
];

export function AdminUsersView({
  sessions,
  selectedId,
  filter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  sortMode,
  onSortChange,
  counts,
  leadEngineerName,
  onSelectSession,
  onQuickDelete,
}: AdminUsersViewProps) {
  const engineerLabel = leadEngineerName || 'Victor';

  return (
    <div className="adm-section-stack">
      {/* SEARCH & SORT TOOLBAR */}
      <div className="adm-toolbar">
        <div className="adm-search-box">
          <Search size={15} className="adm-search-icon" aria-hidden="true" />
          <input
            id="admin-user-search"
            type="text"
            className="adm-search-input"
            placeholder="Search name, project, phone, #ALX-code…"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="adm-search-clear"
              aria-label="Clear search"
              onClick={() => onSearchChange('')}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <select
          id="admin-user-sort"
          className="adm-sort-select"
          aria-label="Sort sessions"
          value={sortMode}
          onChange={(e) => onSortChange(e.target.value as SortMode)}
        >
          <option value="recent">Recent</option>
          <option value="furthest">Furthest Step</option>
          <option value="events">Most Events</option>
          <option value="amount">Amount</option>
        </select>
      </div>

      {/* SCROLLABLE FILTER CHIPS */}
      <div className="adm-chip-row" role="tablist" aria-label="Filter sessions">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              id={`admin-filter-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={active}
              className={`adm-chip ${active ? 'is-active' : ''}`}
              onClick={() => onFilterChange(tab.key)}
            >
              <span>{tab.label}</span>
              <span className="adm-chip-count">{counts[tab.key] ?? 0}</span>
            </button>
          );
        })}
      </div>

      {/* CARD LIST */}
      {sessions.length === 0 ? (
        <div className="adm-card">
          <div className="adm-empty">
            <Users size={22} />
            <p>No users match this filter or search query.</p>
            {(searchQuery || filter !== 'all') && (
              <button
                type="button"
                className="adm-btn adm-btn--outline adm-btn--sm"
                onClick={() => {
                  onSearchChange('');
                  onFilterChange('all');
                }}
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="adm-user-list">
          {sessions.map((s) => {
            const identity = getUserIdentity(s);
            const stageBadge = getSessionStageBadge(s);
            const flagLabel = formatFlagLabel(s.adminFlag || '');
            const flagTone = getFlagTone(s.adminFlag || '');
            const progressPct = Math.max(4, Math.min(100, s.readinessPercent || 0));
            const waHref = buildWhatsAppHref(
              s.notifContact,
              s.visitorCountry,
              `Hello ${s.ownerName || ''}, this is ${engineerLabel} from Aliax Services following up on ${s.projectTitle || 'your project'} (#${s.referenceCode}).`
            );
            const paymentTone =
              s.paymentStatus === 'paid'
                ? 'emerald'
                : s.paymentStatus === 'proof_uploaded'
                  ? 'amber'
                  : s.contactCaptured
                    ? 'navy'
                    : 'slate';
            const paymentLabel =
              s.paymentStatus === 'paid'
                ? 'Paid'
                : s.paymentStatus === 'proof_uploaded'
                  ? 'Receipt'
                  : s.contactCaptured
                    ? 'Lead'
                    : 'Unpaid';

            return (
              <div
                key={s.id}
                className={`adm-user-card ${selectedId === s.id ? 'is-selected' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => onSelectSession(s.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSession(s.id);
                  }
                }}
              >
                <div className="adm-user-top">
                  <div className="adm-avatar">{identity.initials}</div>
                  <div className="adm-user-id">
                    <div className="adm-user-name">{identity.primary}</div>
                    <div className="adm-user-meta">
                      {identity.secondary} · #{s.referenceCode}
                    </div>
                  </div>
                  <div className="adm-user-meta" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                    {formatTimeAgo(s.updatedAt || s.createdAt)}
                  </div>
                </div>

                <div className="adm-user-badges">
                  <span className={`adm-badge adm-badge--${paymentTone}`}>{paymentLabel}</span>
                  <span className={`adm-badge adm-badge--${stageBadge.tone}`}>{stageBadge.label}</span>
                  {flagLabel && (
                    <span className={`adm-badge adm-badge--${flagTone}`}>{flagLabel}</span>
                  )}
                </div>

                <div className="adm-user-meta">
                  {[s.deviceSummary || 'Unknown device', s.referrerSource || 'direct', s.visitorCountry || 'NG']
                    .filter(Boolean)
                    .join(' · ')}
                  {typeof s.eventCount === 'number' && s.eventCount > 0
                    ? ` · ${s.eventCount} events`
                    : ''}
                </div>

                <div className="adm-user-progress-track" aria-label={`Readiness ${progressPct}%`}>
                  <div className="adm-user-progress-fill" style={{ width: `${progressPct}%` }} />
                </div>

                <div className="adm-user-bottom">
                  <strong className="adm-mono">{getSessionAmountDisplay(s)}</strong>
                  <div className="adm-user-actions" onClick={(e) => e.stopPropagation()}>
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="adm-btn adm-btn--emerald adm-btn--sm"
                        aria-label={`Message ${identity.primary} on WhatsApp`}
                      >
                        <MessageSquare size={13} />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    {onQuickDelete && (
                      <button
                        type="button"
                        className="adm-btn adm-btn--danger-outline adm-btn--sm"
                        aria-label={`Delete ${identity.primary}`}
                        onClick={() => onQuickDelete(s)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
