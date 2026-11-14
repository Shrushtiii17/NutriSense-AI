import React from 'react';

export interface ToastProps {
  id?: string;
  message: string;
  type?: 'success' | 'warning' | 'error' | 'info';
  onClose?: () => void;
  actionText?: string;
  onAction?: () => void;
  className?: string;
}

export const Toast: React.FC<ToastProps> = ({
  message,
  type = 'success',
  onClose,
  actionText,
  onAction,
  className = '',
}) => {
  const typeStyles = {
    success: 'bg-surface-container text-primary border-primary-fixed-dim/40',
    warning: 'bg-secondary-fixed text-on-secondary-fixed border-secondary-fixed-dim/40',
    error: 'bg-error-container text-on-error-container border-tertiary-fixed-dim/40',
    info: 'bg-surface-container-low text-on-surface border-surface-variant',
  }[type];

  const iconName = {
    success: 'verified',
    warning: 'warning',
    error: 'error',
    info: 'info',
  }[type];

  return (
    <div
      role="status"
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-full shadow-md border text-label-sm font-medium transition-all duration-300 animate-in fade-in slide-in-from-top-2 ${typeStyles} ${className}`}
    >
      <span className="material-symbols-outlined text-[18px] shrink-0">
        {iconName}
      </span>
      <span className="text-[13px] font-semibold">{message}</span>

      {actionText && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="ml-2 underline font-bold hover:opacity-80 transition-opacity"
        >
          {actionText}
        </button>
      )}

      {onClose && (
        <button
          type="button"
          aria-label="Close notification"
          onClick={onClose}
          className="ml-1 p-0.5 rounded-full hover:bg-black/10 transition-colors"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
};
