import type { SessionState } from '../types/api';
import { formatBits, formatStatusIcon, formatStatusLabel } from '../utils/format';

export interface StatusHudProps {
  session: SessionState;
}

export function StatusHud({ session }: StatusHudProps) {
  const pips = Array.from({ length: session.budget_initial }, (_, index) => index < session.budget_remaining);

  return (
    <section className="hud-grid" aria-label="Session status summary">
      <div className={`hud-card status-card status-${session.status}`}>
        <span className="hud-label">Server Status</span>
        <div className="hud-status-row" data-testid="session-status">
          <span className="status-icon" aria-hidden="true">
            {formatStatusIcon(session.status)}
          </span>
          <span className="hud-value">{formatStatusLabel(session.status)}</span>
        </div>
        <span className="hud-meta">
          Mode: {session.mode === 'guided' ? 'Guided Challenge' : 'Free Practice'} · rev {session.revision}
        </span>
      </div>

      <div className="hud-card">
        <span className="hud-label">Credit Budget</span>
        <div className="hud-value" data-testid="budget-display">
          {session.budget_remaining} / {session.budget_initial} credits
        </div>
        <div className="credit-pips" aria-hidden="true">
          {pips.map((filled, idx) => (
            <span key={idx} className={`credit-pip ${filled ? 'is-filled' : ''}`} />
          ))}
        </div>
      </div>

      <div className="hud-card">
        <span className="hud-label">Posterior Entropy</span>
        <div className="hud-value mono" data-testid="entropy-display">
          {formatBits(session.entropy_bits)}
        </div>
        <span className="hud-meta">
          {session.history.length} measurement{session.history.length === 1 ? '' : 's'} taken
        </span>
      </div>
    </section>
  );
}
