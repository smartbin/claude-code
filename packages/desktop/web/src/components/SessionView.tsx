import { useEffect, useRef } from 'react';
import { interruptSession, respondPermission, sendMessage } from '../api.ts';
import type { ChatItem } from '../types.ts';
import { useSession } from '../useSession.ts';
import { Composer } from './Composer.tsx';

type SessionViewProps = {
  liveId: string;
};

function basename(path: string | null): string {
  if (!path) return '';
  const parts = path.replace(/\\/g, '/').split('/');
  return parts[parts.length - 1] || path;
}

function ChatItemView(props: {
  item: ChatItem;
  onPermission: (requestId: string, behavior: 'allow' | 'deny') => void;
}) {
  const { item } = props;
  switch (item.kind) {
    case 'user':
      return <div className="msg-user">{item.text}</div>;
    case 'assistant':
      return (
        <div className={`msg-assistant${item.error ? ' error-text' : ''}`}>
          {item.text}
          {item.tools.map(tool => (
            <details key={tool.toolUseId} className="tool-card">
              <summary>
                <span className="tool-name">🔧 {tool.name}</span>
                <span className="tool-target">
                  {String(
                    tool.input.file_path ??
                      tool.input.pattern ??
                      tool.input.command ??
                      tool.input.url ??
                      tool.input.query ??
                      '',
                  )}
                </span>
                <span className={`tool-status${tool.isError ? ' error' : ''}`}>
                  {tool.result === null ? 'running…' : tool.isError ? 'error' : 'done'}
                </span>
              </summary>
              {tool.result !== null && <pre className="tool-output">{tool.result}</pre>}
            </details>
          ))}
        </div>
      );
    case 'permission':
      return (
        <div className="permission-card">
          <div className="perm-title">Permission required · {item.toolName}</div>
          <div className="perm-input">{item.inputPreview}</div>
          {item.resolved === null ? (
            <div className="perm-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => props.onPermission(item.requestId, 'allow')}
              >
                Allow
              </button>
              <button type="button" className="btn" onClick={() => props.onPermission(item.requestId, 'deny')}>
                Deny
              </button>
            </div>
          ) : (
            <div className="perm-resolved">{item.resolved === 'allow' ? '✓ Allowed' : '✗ Denied'}</div>
          )}
        </div>
      );
    case 'result':
      return (
        <div className={`result-line${item.isError ? ' error' : ''}`}>
          {item.isError ? '✗' : '✓'} Turn finished in {(item.durationMs / 1000).toFixed(1)}s
          {item.isError && item.text ? ` — ${item.text}` : ''}
        </div>
      );
    case 'exited':
      return (
        <div className="exited-card">
          Session process exited
          {item.exitCode !== null ? ` (code ${item.exitCode})` : ''}.
          {item.stderr.length > 0 && <pre>{item.stderr.join('\n')}</pre>}
        </div>
      );
    default:
      return null;
  }
}

export function SessionView(props: SessionViewProps) {
  const { state, markPermissionResolved } = useSession(props.liveId);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.items.length, state.streamingText]);

  const firstUser = state.items.find(item => item.kind === 'user');
  const title = (firstUser && firstUser.kind === 'user' ? firstUser.text.slice(0, 60) : null) ?? 'New session';

  const handlePermission = async (requestId: string, behavior: 'allow' | 'deny') => {
    try {
      await respondPermission(props.liveId, requestId, behavior);
      markPermissionResolved(requestId, behavior);
    } catch {
      // Server rejected (already resolved / session gone) — leave card as is.
    }
  };

  return (
    <>
      <header className="session-header">
        <span>📁</span>
        <span className="title">
          {basename(state.cwd)} / {title}
        </span>
        <span className={`status-pill ${state.status}`}>{state.status}</span>
        <span className="toolbar-spacer" style={{ flex: 1 }} />
        <span className="meta">{state.sessionId ? `session ${state.sessionId.slice(0, 8)}` : ''}</span>
      </header>

      <div className="messages">
        <div className="messages-inner">
          {state.items.map(item => (
            <ChatItemView key={item.key} item={item} onPermission={handlePermission} />
          ))}
          {state.streamingText && (
            <div className="msg-assistant msg-streaming">
              {state.streamingText}
              <span className="cursor-blink" />
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <Composer
        placeholder="Reply to Claude…"
        disabled={state.status === 'exited'}
        busy={state.status === 'running'}
        model={state.model}
        planMode={state.permissionMode === 'plan'}
        planModeLocked
        onTogglePlanMode={() => {}}
        onSend={text => void sendMessage(props.liveId, text)}
        onInterrupt={() => void interruptSession(props.liveId)}
      />
    </>
  );
}
