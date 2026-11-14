import React from 'react';

export interface ScoreGaugeProps {
  score: number; // 0 - 100
  size?: number; // width/height in px
  strokeWidth?: number;
  label?: string;
  showPercent?: boolean;
  className?: string;
}

export const ScoreGauge: React.FC<ScoreGaugeProps> = ({
  score,
  size = 130,
  strokeWidth = 10,
  label = 'Match Score',
  showPercent = true,
  className = '',
}) => {
  // Clamp score between 0 and 100
  const clampedScore = Math.max(0, Math.min(100, score));
  
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clampedScore / 100) * circumference;

  // Determine color based on clinical suitability score
  const getColorClasses = (val: number) => {
    if (val >= 75) {
      return {
        stroke: 'text-primary',
        text: 'text-primary',
      };
    }
    if (val >= 50) {
      return {
        stroke: 'text-secondary',
        text: 'text-secondary',
      };
    }
    return {
      stroke: 'text-tertiary',
      text: 'text-tertiary',
    };
  };

  const colors = getColorClasses(clampedScore);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        className="w-full h-full -rotate-90"
        viewBox={`0 0 ${size} ${size}`}
      >
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          strokeWidth={strokeWidth}
          className="text-surface-container stroke-current"
        />
        {/* Animated value stroke */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className={`${colors.stroke} stroke-current transition-all duration-1000 ease-out`}
        />
      </svg>

      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none">
        <span className={`font-display-hero text-[32px] sm:text-[36px] leading-none font-bold tracking-tight ${colors.text}`}>
          {clampedScore}
          {showPercent && '%'}
        </span>
        {label && (
          <span className="font-label-sm text-[10px] uppercase font-semibold text-on-surface-variant mt-1 tracking-wider">
            {label}
          </span>
        )}
      </div>
    </div>
  );
};
