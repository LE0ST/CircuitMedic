import type { SessionState } from '../types/api';

export interface TutorPanelProps {
  session: SessionState;
}

export function TutorPanel({ session }: TutorPanelProps) {
  const hasAmbiguity = session.ambiguity_groups.length > 0;
  const isInsufficient = session.status === 'insufficient_evidence';

  return (
    <section className="card tutor-card" aria-labelledby="tutor-heading">
      <div className="card-header">
        <div>
          <h2 id="tutor-heading" className="card-title">
            Contextual Tutor
          </h2>
          <span className="tutor-code mono">{session.tutor.reason_code}</span>
        </div>
      </div>

      <div className="tutor-body" role="status" aria-live="polite">
        <h3 className="tutor-title">{session.tutor.title}</h3>
        <p className="tutor-message">{session.tutor.message}</p>
      </div>

      {hasAmbiguity && (
        <div className="callout callout-ambiguous" data-testid="ambiguity-callout">
          <strong>⇄ Active Nominal Equivalence Group{session.ambiguity_groups.length > 1 ? 's' : ''}:</strong>{' '}
          {session.ambiguity_groups.map((group) => group.join(' / ')).join('; ')}.{' '}
          <span>
            {isInsufficient
              ? 'Note: This nominal ambiguity remains unresolved even though the session status is insufficient_evidence.'
              : 'Nominal equivalence reflects the idealized model at identical nominal parameters—distinct from statistical insufficiency under noise.'}
          </span>
        </div>
      )}
    </section>
  );
}
