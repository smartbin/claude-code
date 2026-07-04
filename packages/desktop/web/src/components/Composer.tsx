import { useRef, useState } from 'react';

type ComposerProps = {
  placeholder: string;
  disabled?: boolean;
  busy?: boolean;
  model: string | null;
  planMode: boolean;
  planModeLocked?: boolean;
  contextPills?: string[];
  onTogglePlanMode: () => void;
  onSend: (text: string) => void;
  onInterrupt?: () => void;
};

export function Composer(props: ComposerProps) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || props.disabled) return;
    props.onSend(trimmed);
    setText('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  return (
    <div className="composer-wrap">
      <div className="composer">
        <span className="mascot" role="img" aria-label="mascot">
          🦀
        </span>
        {props.contextPills && props.contextPills.length > 0 && (
          <div className="context-pills">
            {props.contextPills.map(pill => (
              <span key={pill} className="pill">
                {pill}
              </span>
            ))}
          </div>
        )}
        <div className="input-box">
          <textarea
            ref={textareaRef}
            value={text}
            placeholder={props.placeholder}
            disabled={props.disabled}
            rows={2}
            onChange={e => {
              setText(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
            }}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <div className="input-toolbar">
            <button
              type="button"
              className="plan-toggle"
              disabled={props.planModeLocked}
              title={
                props.planModeLocked ? 'Plan mode applies to new sessions' : 'Toggle plan mode for the next session'
              }
              onClick={props.onTogglePlanMode}
            >
              Plan mode
              <span className={`toggle-track${props.planMode ? ' on' : ''}`}>
                <span className="toggle-knob" />
              </span>
            </button>
            <span className="toolbar-spacer" />
            {props.busy && props.onInterrupt && (
              <button type="button" className="stop-btn" onClick={props.onInterrupt}>
                ◼ Stop
              </button>
            )}
            <span className="model-chip">{props.model ?? '—'}</span>
            <button
              type="button"
              className="send-btn"
              disabled={props.disabled || !text.trim()}
              onClick={submit}
              title="Send"
            >
              ↵
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
