import React from 'react';
import { Icons } from './ui/Icons';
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

const trendArrow = (dir: 'up' | 'down' | 'flat') =>
  dir === 'up' ? '▲' : dir === 'down' ? '▼' : '—';

export const StatCard: React.FC<StatCardProps> = ({
  label,
  title,
  value,
  icon,
  tone = 'primary',
  trend,
  spark,
  foot,
}) => {
  const heading = label ?? title ?? '';
  const sparkColor =
    tone === 'ok' ? '#36D399' : tone === 'warn' ? '#E7A93C' : tone === 'info' ? '#54CBDA' : '#E63E5C';

  return (
    <div className="card stat-tile fade-up">
      <div className="stat-top">
        <span className={`stat-ico ${tone === 'primary' ? '' : tone}`}>
          {icon ?? <Icons.activity size={18} />}
        </span>
        <span className="stat-label">{heading}</span>
      </div>

      <div className="stat-value">{value}</div>

      {spark && spark.length > 1 && (
        <div className="stat-spark">
          <Sparkline data={spark} color={sparkColor} w={220} h={34} />
        </div>
      )}

      {(trend || foot) && (
        <div className="stat-foot">
          {trend && (
            <span className={`stat-trend ${trend.dir}`}>
              <span aria-hidden>{trendArrow(trend.dir)}</span>
              {trend.text}
            </span>
          )}
          {foot && <span>{foot}</span>}
        </div>
      )}
    </div>
  );
};

export default StatCard;
