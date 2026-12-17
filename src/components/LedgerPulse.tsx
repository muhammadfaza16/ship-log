import { useState } from 'react';
import type { CadencePoint, LedgerStats } from '../types';

interface LedgerPulseProps {
  stats: LedgerStats;
  cadence: CadencePoint[];
}

export function LedgerPulse({ stats, cadence }: LedgerPulseProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxCount = Math.max(1, ...cadence.map((c) => c.count));

  let latestActiveIdx = -1;
  for (let i = cadence.length - 1; i >= 0; i--) {
    if (cadence[i].count > 0) {
      latestActiveIdx = i;
      break;
    }
  }

  const hovered = hoveredIdx !== null ? cadence[hoveredIdx] : null;
  const latest = latestActiveIdx >= 0 ? cadence[latestActiveIdx] : null;

  const width = 224;
  const height = 24;
  const step = width / Math.max(1, cadence.length);
  const barWidth = 4;

  const readoutText = hovered
    ? hovered.count > 0
      ? `${hovered.label} · ${hovered.count} updated${
          hovered.projects.length > 0
            ? ` (${hovered.projects.slice(0, 2).join(', ')}${hovered.projects.length > 2 ? ` +${hovered.projects.length - 2}` : ''})`
            : ''
        }`
      : `${hovered.label} · none`
    : latest
    ? `${latest.count} updated ${latest.label} · 28d`
    : 'No updates in 28d';

  return (
    <section className="ledger-pulse" aria-label="Project counts and 28-day activity">
      <div className="pulse-metrics">
        <div className="pulse-stat">
          <span className="pulse-value">{stats.total}</span>
          <span className="pulse-label">Total</span>
        </div>

        <span className="pulse-divider" aria-hidden="true" />

        <div className="pulse-stat">
          <span className="pulse-value accent">{stats.active}</span>
          <span className="pulse-label">Active</span>
        </div>

        <span className="pulse-divider" aria-hidden="true" />

        <div className="pulse-stat">
          <span className="pulse-value">{stats.shipped}</span>
          <span className="pulse-label">Shipped</span>
        </div>

        <span className="pulse-divider" aria-hidden="true" />

        <div className="pulse-stat">
          <span className="pulse-value">{stats.updatedLast7d}</span>
          <span className="pulse-label">Last 7d</span>
        </div>
      </div>

      <div className="pulse-cadence">
        <span className="pulse-cadence-readout" title={readoutText}>
          {readoutText}
        </span>

        <svg
          className="pulse-svg"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          aria-label="28-day build activity"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <line x1={0} y1={height - 1} x2={width} y2={height - 1} stroke="var(--hairline)" strokeWidth={1} />

          {cadence.map((point, idx) => {
            const x = idx * step + (step - barWidth) / 2;
            const barH = point.count > 0 ? Math.max(6, Math.round((point.count / maxCount) * (height - 4))) : 2;
            const y = height - 1 - barH;
            const isHot = hoveredIdx === idx || (hoveredIdx === null && idx === latestActiveIdx);

            let fill = 'var(--hairline-strong)';
            if (point.count > 0) {
              fill = isHot ? 'var(--accent)' : 'var(--text-secondary)';
            } else if (hoveredIdx === idx) {
              fill = 'var(--text-primary)';
            }

            return (
              <g key={point.date} style={{ cursor: 'pointer' }} onMouseEnter={() => setHoveredIdx(idx)}>
                <rect x={idx * step} y={0} width={step} height={height} fill="transparent" />
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx={1.5}
                  fill={fill}
                  opacity={point.count === 0 ? 0.78 : isHot ? 1 : 0.85}
                  style={{ transition: 'fill 140ms var(--ease), opacity 140ms var(--ease)' }}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
