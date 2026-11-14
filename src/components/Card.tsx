import React from 'react';

export interface CardProps {
  children: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerAction?: React.ReactNode;
  icon?: React.ReactNode;
  variant?: 'surface' | 'flat' | 'elevated' | 'warning' | 'danger';
  className?: string;
  bodyClassName?: string;
  headerClassName?: string;
  onClick?: () => void;
}

export const Card: React.FC<CardProps> = ({
  children,
  title,
  subtitle,
  headerAction,
  icon,
  variant = 'surface',
  className = '',
  bodyClassName = '',
  headerClassName = '',
  onClick,
}) => {
  const variantStyles = {
    surface:
      'bg-surface-container-lowest rounded-2xl border border-surface-container shadow-sm',
    flat:
      'bg-surface-container-low rounded-2xl border border-surface-variant',
    elevated:
      'bg-surface-container-lowest rounded-2xl border border-surface-container shadow-md shadow-surface-tint/5',
    warning:
      'bg-secondary-fixed/30 rounded-2xl border border-secondary-fixed-dim/60 shadow-sm',
    danger:
      'bg-tertiary-fixed/40 rounded-2xl border border-tertiary-fixed-dim/60 shadow-sm',
  }[variant];

  return (
    <div
      onClick={onClick}
      className={`overflow-hidden transition-all duration-200 ${variantStyles} ${
        onClick ? 'cursor-pointer hover:shadow-md' : ''
      } ${className}`}
    >
      {(title || subtitle || icon || headerAction) && (
        <div
          className={`px-5 py-4 flex items-center justify-between gap-3 border-b border-surface-container/60 ${headerClassName}`}
        >
          <div className="flex items-center gap-3">
            {icon && (
              <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-primary shrink-0">
                {icon}
              </div>
            )}
            <div className="flex flex-col">
              {title && (
                <div className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  {title}
                </div>
              )}
              {subtitle && (
                <div className="font-body-sm text-[12px] text-on-surface-variant mt-0.5">
                  {subtitle}
                </div>
              )}
            </div>
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}
      <div className={`p-5 ${bodyClassName}`}>{children}</div>
    </div>
  );
};
