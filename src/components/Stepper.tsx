import React from 'react';
import { useTranslation } from 'react-i18next';

export interface StepItem {
  number: number;
  label: string;
  subLabel?: string;
  description?: string;
  progressPercent?: number;
}

export interface StepperProps {
  steps?: StepItem[];
  currentStep: number;
  variant?: 'breadcrumb' | 'card';
  onStepClick?: (stepNumber: number) => void;
  className?: string;
}

export const Stepper: React.FC<StepperProps> = ({
  steps,
  currentStep,
  variant = 'breadcrumb',
  onStepClick,
  className = '',
}) => {
  const { t } = useTranslation();

  const defaultSteps: StepItem[] = React.useMemo(
    () => [
      { number: 1, label: t('stepper.step1'), description: 'Optical label capture' },
      { number: 2, label: t('stepper.step2'), description: 'Verify detected text' },
      { number: 3, label: t('stepper.step3'), description: 'Biomarker score' },
    ],
    [t]
  );

  const activeSteps = steps || defaultSteps;

  if (variant === 'card') {
    return (
      <div className={`grid grid-cols-1 md:grid-cols-3 gap-space-md ${className}`}>
        {activeSteps.map((step) => {
          const isCurrent = step.number === currentStep;
          const isCompleted = step.number < currentStep;

          return (
            <div
              key={step.number}
              onClick={() => onStepClick?.(step.number)}
              className={`p-space-lg rounded-xl flex flex-col justify-between gap-space-md transition-all ${
                isCurrent
                  ? 'bg-surface-container-high border-2 border-primary/20 shadow-sm'
                  : isCompleted
                  ? 'bg-surface-container-low border border-surface-variant'
                  : 'bg-surface-container-low/70 border border-surface-variant/60 opacity-80'
              } ${onStepClick ? 'cursor-pointer hover:opacity-100' : ''}`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-label-sm text-[11px] uppercase tracking-wider font-bold ${
                    isCurrent
                      ? 'text-primary'
                      : isCompleted
                      ? 'text-primary-container'
                      : 'text-on-surface-variant'
                  }`}
                >
                  Step {step.number} • {isCurrent ? t('stepper.current') : isCompleted ? 'Completed' : 'Up Next'}
                </span>
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-label-md text-label-md ${
                    isCurrent
                      ? 'bg-primary text-on-primary shadow-sm'
                      : isCompleted
                      ? 'bg-primary-fixed text-on-primary-fixed-variant'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {isCompleted ? '✓' : step.number}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5 font-headline-sm text-headline-sm text-on-surface font-semibold">
                  <span>{step.label}</span>
                </div>
                {step.description && (
                  <p className="font-body-sm text-body-sm text-on-surface-variant line-clamp-2">
                    {step.description}
                  </p>
                )}
              </div>

              {/* Progress bar track */}
              <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-primary h-full rounded-full transition-all duration-300"
                  style={{
                    width: isCompleted
                      ? '100%'
                      : isCurrent
                      ? `${step.progressPercent ?? 40}%`
                      : '0%',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Breadcrumb Stepper variant
  return (
    <nav
      aria-label="Processing Stages"
      className={`flex items-center gap-2 sm:gap-space-sm flex-wrap ${className}`}
    >
      {activeSteps.map((step, idx) => {
        const isCurrent = step.number === currentStep;
        const isCompleted = step.number < currentStep;

        return (
          <React.Fragment key={step.number}>
            <div
              onClick={() => onStepClick?.(step.number)}
              className={`flex items-center gap-2 select-none ${
                onStepClick ? 'cursor-pointer' : ''
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center font-label-sm text-[12px] font-bold shrink-0 transition-colors ${
                  isCurrent
                    ? 'bg-primary text-on-primary shadow-sm'
                    : isCompleted
                    ? 'bg-primary-fixed text-on-primary-fixed font-bold'
                    : 'bg-surface-variant text-on-surface-variant'
                }`}
              >
                {isCompleted ? '✓' : step.number}
              </span>

              <span
                className={`font-label-md text-label-md transition-colors ${
                  isCurrent
                    ? 'text-primary font-bold'
                    : isCompleted
                    ? 'text-on-surface-variant line-through decoration-outline opacity-80'
                    : 'text-on-surface-variant opacity-60'
                }`}
              >
                {step.label}
              </span>

              {isCurrent && (
                <span className="hidden sm:inline-block bg-primary-fixed text-on-primary-fixed-variant text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ms-1">
                  {t('stepper.current')}
                </span>
              )}
            </div>

            {idx < activeSteps.length - 1 && (
              <span className="material-symbols-outlined rtl-flip text-outline-variant text-[16px] shrink-0">
                chevron_right
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
