import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'tertiary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  isLoading = false,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-medium font-body transition-all duration-200 select-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none';

  const sizeStyles = {
    sm: 'h-8 px-3 text-label-sm rounded-lg gap-1.5',
    md: 'h-11 px-4 text-label-md rounded-xl gap-2',
    lg: 'h-[52px] px-6 text-label-lg font-semibold rounded-xl gap-2.5',
  }[size];

  const variantStyles = {
    primary:
      'bg-primary text-on-primary hover:bg-primary-container shadow-md shadow-primary/20 hover:shadow-lg active:scale-[0.98]',
    secondary:
      'bg-surface-container-low hover:bg-surface-container text-primary active:scale-[0.98]',
    tertiary:
      'bg-tertiary text-on-tertiary hover:bg-tertiary-container shadow-sm active:scale-[0.98]',
    outline:
      'border border-surface-variant bg-surface-container-lowest hover:bg-surface-container-low text-on-surface shadow-sm active:scale-[0.98]',
    ghost:
      'bg-transparent hover:bg-surface-container text-on-surface-variant hover:text-on-surface',
    danger:
      'bg-error-container text-on-error-container hover:bg-tertiary hover:text-on-tertiary active:scale-[0.98]',
  }[variant];

  return (
    <button
      className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
      ) : (
        leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!isLoading && rightIcon && (
        <span className="shrink-0 flex items-center">{rightIcon}</span>
      )}
    </button>
  );
};
