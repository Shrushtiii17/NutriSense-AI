import React from 'react';

export interface RiskTagProps {
  label: string;
  level?: 'optimal' | 'caution' | 'warning' | 'critical' | 'neutral';
  variant?: 'pill' | 'solid' | 'subtle';
  icon?: React.ReactNode;
  showDot?: boolean;
  className?: string;
}

export const RiskTag: React.FC<RiskTagProps> = ({
  label,
  level = 'caution',
  variant = 'pill',
  icon,
  showDot = false,
  className = '',
}) => {
  const getStyleClasses = () => {
    if (variant === 'solid') {
      switch (level) {
        case 'optimal':
          return 'bg-primary text-on-primary';
        case 'caution':
        case 'warning':
          return 'bg-secondary text-on-secondary';
        case 'critical':
          return 'bg-tertiary text-on-tertiary font-bold';
        default:
          return 'bg-on-surface-variant text-surface-container-lowest';
      }
    }

    if (variant === 'pill') {
      switch (level) {
        case 'optimal':
          return 'bg-primary-fixed text-on-primary-fixed-variant border border-primary-fixed-dim/40';
        case 'caution':
        case 'warning':
          return 'bg-secondary-fixed text-on-secondary-fixed border border-secondary-fixed-dim/40';
        case 'critical':
          return 'bg-tertiary-fixed text-on-tertiary-fixed border border-tertiary-fixed-dim/40';
        default:
          return 'bg-surface-container text-on-surface-variant border border-surface-variant';
      }
    }

    // subtle
    switch (level) {
      case 'optimal':
        return 'bg-surface-container text-primary font-semibold';
      case 'caution':
      case 'warning':
        return 'bg-secondary-fixed/40 text-secondary font-semibold';
      case 'critical':
        return 'bg-error-container/60 text-error font-semibold';
      default:
        return 'bg-surface-container-low text-on-surface-variant';
    }
  };

  const dotColor = {
    optimal: 'bg-primary',
    caution: 'bg-secondary',
    warning: 'bg-secondary',
    critical: 'bg-tertiary',
    neutral: 'bg-outline',
  }[level];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label-sm text-[11px] leading-[16px] font-semibold select-none transition-all ${getStyleClasses()} ${className}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />}
      {icon && <span className="shrink-0 flex items-center">{icon}</span>}
      <span className="truncate">{label}</span>
    </span>
  );
};
