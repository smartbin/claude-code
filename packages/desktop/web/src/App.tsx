import { useCallback, useEffect, useState } from 'react';
import { createSession, getLiveSessions, getRecents, getStatus, sendMessage } from './api.ts';
import { HomeView } from './components/HomeView.tsx';
import { SessionView } from './components/SessionView.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import type { LiveSessionSummary, RecentSession, ServerStatus } from './types.ts';

export function App() {
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [recents, setRecents] = useState<RecentSession[]>([]);
  const [live, setLive] = useState<LiveSessionSummary[]>([]);
  const [activeLiveId, setActiveLiveId] = useState<string | null>(null);
  const [planMode, setPlanMode] = useState(false);

  const refresh = useCallback(async () => {
    const [statusRes, recentsRes, liveRes] = await Promise.allSettled([getStatus(), getRecents(), getLiveSessions()]);
    if (statusRes.status === 'fulfilled') setStatus(statusRes.value);
    if (recentsRes.status === 'fulfilled') setRecents(recentsRes.value);
    if (liveRes.status === 'fulfilled') setLive(liveRes.value);
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  const startSession = async (firstMessage: string) => {
    const liveId = await createSession({
      permissionMode: planMode ? 'plan' : 'default',
    });
    setActiveLiveId(liveId);
    await sendMessage(liveId, firstMessage);
    void refresh();
  };

  const resumeRecent = async (recent: RecentSession) => {
    // Reuse an existing live resume of the same CLI session if present.
    const existing = live.find(s => s.sessionId === recent.sessionId);
    if (existing) {
      setActiveLiveId(existing.liveId);
      return;
    }
    const liveId = await createSession({
      resume: recent.sessionId,
      cwd: recent.cwd,
      permissionMode: planMode ? 'plan' : 'default',
    });
    setActiveLiveId(liveId);
    void refresh();
  };

  return (
    <div className="app">
      <Sidebar
        status={status}
        live={live}
        recents={recents}
        activeLiveId={activeLiveId}
        onNewSession={() => setActiveLiveId(null)}
        onSelectLive={setActiveLiveId}
        onSelectRecent={recent => void resumeRecent(recent)}
      />
      <main className="main">
        {activeLiveId ? (
          <SessionView key={activeLiveId} liveId={activeLiveId} />
        ) : (
          <HomeView
            status={status}
            planMode={planMode}
            onTogglePlanMode={() => setPlanMode(v => !v)}
            onSubmit={text => void startSession(text)}
          />
        )}
      </main>
    </div>
  );
}
