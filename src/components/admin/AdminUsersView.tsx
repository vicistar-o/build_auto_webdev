import { MessageSquare, Search, Trash2, Users, X } from 'lucide-react';
import type { ProjectSessionDTO } from '../../types';
import {
  buildWhatsAppHref,
  formatDeviceAndSource,
  formatFlagLabel,
  formatTimeAgo,
  getFlagTone,
  getPersonDisplay,
  getPlainStageBadge,
  getSessionAmountDisplay,
  getTrackLabel,
  isAuditSession,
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
  { key: 'leads', label: 'WhatsApp' },
  { key: 'paid', label: 'Paid' },
  { key: 'reached_pay', label: 'Reached Pay' },
  { key: 'flagged', label: 'Flagged' },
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
    <div className="adm-stack">
      {/* SEARCH + SORT */}
      <div className="adm-toolbar">
        <div className="adm-search-box">
          <Search size={15} className="adm-search-icon" aria-hidden="true" />
          <input
            id="admin-user-search"
            type="text"
            className="adm-search-input"
            placeholder="Search name, project, phone, #ALX..."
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
          aria-label="Sort people"
          value={sortMode}
          onChange={(e) => onSortChange(e.target.value as SortMode)}
        >
          <option value="recent">Newest</option>
          <option value="furthest">Furthest</option>
          <option value="amount">Highest Fee</option>
        </select>
      </div>

      {/* FILTER PILLS */}
      <div className="adm-chip-row" role="tablist" aria-label="Filter people">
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

      {/* LIST */}
      {sessions.length === 0 ? (
        <div className="adm-card">
          <div className="adm-empty">
            <Users size={22} />
            <p>No visitors match this view.</p>
            {(searchQuery || filter !== 'all') && (
              <button
                type="button"
                className="adm-btn adm-btn--outline adm-btn--sm"
                onClick={() => {
                  onSearchChange('');
                  onFilterChange('all');
                }}
              >
                Show everyone
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="adm-list">
          {sessions.map((s) => {
            const person = getPersonDisplay(s);
            const stageBadge = getPlainStageBadge(s);
            const flagLabel = formatFlagLabel(s.adminFlag || '');
            const flagTone = getFlagTone(s.adminFlag || '');
            const waHref = buildWhatsAppHref(
              s.notifContact,
              s.visitorCountry,
              `Hello ${s.ownerName || ''}, this is ${engineerLabel} from Aliax Services following up on ${s.projectTitle || 'your project'} (#${s.referenceCode}).`
            );
            const showAmount =
              (s.paymentStatus === 'paid' || s.paymentStatus === 'proof_uploaded') &&
              Boolean(getSessionAmountDisplay(s));
            const bottomLeft = showAmount
              ? getSessionAmountDisplay(s)
              : s.notifDisplay || s.notifContact || formatDeviceAndSource(s);

            return (
              <div
                key={s.id}
                className={`adm-person-card ${selectedId === s.id ? 'is-selected' : ''}`}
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
                <div className="adm-person-top">
                  <div className={`adm-avatar ${isAuditSession(s) ? 'adm-avatar--navy' : ''}`}>
                    {person.initials}
                  </div>
                  <div className="adm-person-id">
                    <div className="adm-person-name">{person.title}</div>
                    <div className="adm-person-meta">#{s.referenceCode}</div>
                  </div>
                  <span className="adm-person-time">
                    {formatTimeAgo(s.updatedAt || s.createdAt)}
                  </span>
                </div>

                <div className="adm-badge-row">
                  <span className={`adm-badge adm-badge--${isAuditSession(s) ? 'navy' : 'slate'}`}>
                    {getTrackLabel(s)}
                  </span>
                  <span className={`adm-badge adm-badge--${stageBadge.tone}`}>
                    {stageBadge.label}
                  </span>
                  {flagLabel && (
                    <span className={`adm-badge adm-badge--${flagTone}`}>{flagLabel}</span>
                  )}
                </div>

                {person.ideaPreview && (
                  <p className="adm-person-idea">{person.ideaPreview}</p>
                )}

                <div className="adm-person-bottom">
                  <span className={`adm-person-foot ${showAmount ? 'adm-mono adm-amount-tag' : ''}`}>
                    {bottomLeft}
                  </span>
                  <div className="adm-person-actions" onClick={(e) => e.stopPropagation()}>
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="adm-btn adm-btn--emerald adm-btn--sm"
                        aria-label={`Message ${person.title} on WhatsApp`}
                      >
                        <MessageSquare size={13} />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    {onQuickDelete && (
                      <button
                        type="button"
                        className="adm-icon-btn adm-icon-btn--quiet-danger"
                        aria-label={`Delete ${person.title}`}
                        onClick={() => onQuickDelete(s)}
                      >
                        <Trash2 size={14} />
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
