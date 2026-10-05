import React from 'react';
import { Sparkline } from './ui/primitives';
import './styles/roles.css';

type Tone = 'primary' | 'ok' | 'warn' | 'info';

interface StatCardProps {
  // New "Command Deck" API
  label?: string;
  value?: string | number;
  icon?: React.ReactNode;
  tone?: Tone;
  trend?: { dir: 'up' | 'down' | 'flat'; text: string };
  spark?: number[];
  foot?: string;

  // Back-compat with previous callers (title/color)
  title?: string;
  color?: string;
}

// Frosted Care demotes the old big-number tile to a single hairline *fact*
// (design.md §6 "Metric block"): 12px muted label over a 16px/500 ink value,
// no card, no icon tile, no oversized numeral. Only one figure per screen is
// allowed to be big, and it is never one of these. Drop a row of these into a
// `.fr-facts` (display:flex; gap:28px) container closed by a hairline.
export const StatCard: React.FC<StatCardProps> = ({ label, title, value, trend, spark, foot }) => {
  const heading = label ?? title ?? '';

  return (
    <div style={{ minWidth: 0 }}>
      <p style={{ margin: 0, fontSize: 12, color: '#8E8AA0' }}>{heading}</p>
      <p style={{ margin: '6px 0 0', fontSize: 16, fontWeight: 500, color: '#1D1A28' }}>{value}</p>

      {spark && spark.length > 1 && (
        // One accent stroke on a hairline track — never a gradient, never a
        // second saturated element.
        <div style={{ width: 84, marginTop: 10 }}>
          <Sparkline data={spark} color="#8F7BD8" w={84} h={20} />
        </div>
      )}

      {(trend || foot) && (
        <p
          style={{
            margin: '8px 0 0',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '2px 10px',
            fontSize: 12,
            color: '#7C7890',
          }}
        >
          {trend && <span style={{ color: trend.dir === 'up' ? '#4E9C7F' : '#7C7890' }}>{trend.text}</span>}
          {foot && <span>{foot}</span>}
        </p>
      )}
    </div>
  );
};

export default StatCard;
