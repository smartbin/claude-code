import type { LiveSessionSummary, RecentSession, ServerStatus } from '../types.ts';

type SidebarProps = {
  status: ServerStatus | null;
  live: LiveSessionSummary[];
  recents: RecentSession[];
  activeLiveId: string | null;
  onNewSession: () => void;
  onSelectLive: (liveId: string) => void;
  onSelectRecent: (session: RecentSession) => void;
};

function basename(path: string | undefined): string {
  if (!path) return '';
  const parts = path.replace(/\\/g, '/').split('/');
  return parts[parts.length - 1] || path;
}

export function Sidebar(props: SidebarProps) {
  const { status, live, recents, activeLiveId, onNewSession, onSelectLive, onSelectRecent } = props;

  // Hide recents that already have a live resume to avoid double entries.
  const liveSessionIds = new Set(live.map(s => s.sessionId).filter(Boolean));

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <code>&lt;/&gt;</code> Code
      </div>
      <nav className="sidebar-nav">
        <button type="button" className="nav-item" onClick={onNewSession}>
          <span className="nav-icon">+</span> New session
        </button>
        <button type="button" className="nav-item" disabled title="Phase 2">
          <span className="nav-icon">🕓</span> Scheduled
        </button>
        <button type="button" className="nav-item" disabled title="Phase 3">
          <span className="nav-icon">🎛</span> Customize
        </button>
      </nav>

      {live.length > 0 && (
        <>
          <div className="sidebar-section">Active</div>
          <div className="session-list" style={{ flex: 'unset', maxHeight: 180 }}>
            {live.map(s => (
              <button
                type="button"
                key={s.liveId}
                className={`session-item${s.liveId === activeLiveId ? ' selected' : ''}`}
                onClick={() => onSelectLive(s.liveId)}
                title={s.title ?? s.cwd}
              >
                <span className={`dot ${s.status}`} />
                {s.title ?? `New session · ${basename(s.cwd)}`}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="sidebar-section">Pinned</div>
      <div className="sidebar-hint">📌 Drag to pin</div>

      <div className="sidebar-section">Recents</div>
      <div className="session-list">
        {recents
          .filter(r => !liveSessionIds.has(r.sessionId))
          .map(r => (
            <button
              type="button"
              key={r.sessionId}
              className="session-item"
              onClick={() => onSelectRecent(r)}
              title={`${r.summary}\n${r.cwd ?? ''}`}
            >
              {r.summary || 'General coding session'}
            </button>
          ))}
        {recents.length === 0 && <div className="sidebar-hint">No sessions yet.</div>}
      </div>

      <div className="sidebar-footer">
        <span className={`auth-dot${status?.authenticated ? ' ok' : ''}`} />
        {status?.authenticated ? 'Logged in' : 'Not logged in'}
        <span style={{ flex: 1 }} />
        <span title={status?.cwd}>{basename(status?.cwd)}</span>
      </div>
    </aside>
  );
}
