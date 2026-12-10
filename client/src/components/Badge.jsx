import React from 'react';

export function DecisionBadge({ decision }) {
  const map = {
    APPROVE: 'badge-approve',
    HOLD: 'badge-hold',
    DECLINE: 'badge-decline',
    ACK: 'badge-ack'
  };
  return <span className={`badge ${map[decision] || 'badge-muted'}`}>{decision || 'UNKNOWN'}</span>;
}

export function StatusBadge({ ok, trueLabel = 'PASS', falseLabel = 'FAIL' }) {
  return (
    <span className={`badge ${ok ? 'badge-approve' : 'badge-decline'}`}>
      {ok ? trueLabel : falseLabel}
    </span>
  );
}
