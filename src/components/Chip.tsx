import React from 'react';

export interface ChipProps {
  label: string;
  subLabel?: string;
  variant?: 'optimal' | 'moderate' | 'danger' | 'neutral';
  confidence?: number;
  onRemove?: () => void;
  onClick?: () => void;
  icon?: React.ReactNode;
  active?: boolean;
  className?: string;
}

export const Chip: React.FC<ChipProps> = ({
  label,
  subLabel,
  variant = 'neutral',
  confidence,
  onRemove,
  onClick,
  icon,
  active = false,
  className = '',
}) => {
  const variantStyles = {
    optimal: 'bg-primary-fixed text-on-primary-fixed border border-primary-fixed-dim/30',
    moderate: 'bg-secondary-fixed text-on-secondary-fixed border border-secondary-fixed-dim/40',
    danger: 'bg-tertiary-fixed text-on-tertiary-fixed border border-tertiary-fixed-dim/40',
    neutral: 'bg-surface-container hover:bg-surface-variant text-on-surface',
  }[variant];

  const dotColors = {
    optimal: 'bg-primary',
    moderate: 'bg-secondary',
    danger: 'bg-tertiary',
    neutral: 'bg-outline',
  }[variant];

  return (
    <div
      onClick={onClick}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-label-sm transition-all duration-150 select-none ${
        onClick ? 'cursor-pointer hover:shadow-sm' : ''
      } ${active ? 'ring-2 ring-primary ring-offset-1' : ''} ${variantStyles} ${className}`}
    >
      {icon ? (
        <span className="shrink-0 flex items-center">{icon}</span>
      ) : (
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColors}`} />
      )}

      <div className="flex flex-col text-left">
        <span className="font-semibold leading-tight">{label}</span>
        {subLabel && (
          <span className="text-[11px] opacity-80 leading-none mt-0.5">{subLabel}</span>
        )}
      </div>

      {confidence !== undefined && (
        <span className="text-[11px] font-bold opacity-90 ml-1">
          {confidence}%
        </span>
      )}

      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${label}`}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="ml-1 p-0.5 rounded-md hover:bg-black/10 text-inherit opacity-70 hover:opacity-100 transition-opacity"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
};
