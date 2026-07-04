import type { ServerStatus } from '../types.ts';
import { Composer } from './Composer.tsx';

type HomeViewProps = {
  status: ServerStatus | null;
  planMode: boolean;
  onTogglePlanMode: () => void;
  onSubmit: (text: string) => void;
};

function basename(path: string | undefined): string {
  if (!path) return '';
  const parts = path.replace(/\\/g, '/').split('/');
  return parts[parts.length - 1] || path;
}

export function HomeView(props: HomeViewProps) {
  const pills = ['🖥 Local'];
  if (props.status?.cwd) pills.push(`📁 ${basename(props.status.cwd)}`);

  return (
    <>
      <div className="home">
        <div className="home-hero">
          <span className="spark">✳</span> What's up next?
        </div>
        <div className="home-card">
          Describe a task below to start a session. Usage statistics (sessions, tokens, activity heatmap) land here in
          Phase 2 — see <code>docs/desktop/desktop plan.md</code>.
        </div>
      </div>
      <Composer
        placeholder="Describe a task or ask a question"
        model="auto"
        planMode={props.planMode}
        contextPills={pills}
        onTogglePlanMode={props.onTogglePlanMode}
        onSend={props.onSubmit}
      />
    </>
  );
}
