import React from 'react';

export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showPercentage?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  label,
  showPercentage = false,
  size = 'sm',
  className = '',
}) => {
  const pct = Math.min(100, Math.max(0, (value / Math.max(1, max)) * 100));
  const heightClass = size === 'sm' ? 'h-1.5' : 'h-2.5';

  return (
    <div className={`w-full flex flex-col gap-1.5 ${className}`}>
      {(label || showPercentage) && (
        <div className="flex items-center justify-between text-xs">
          {label && <span className="text-[#686761] font-medium">{label}</span>}
          {showPercentage && <span className="text-[#252525] font-semibold tabular-nums">{Math.round(pct)}%</span>}
        </div>
      )}
      <div className={`w-full bg-[#EEECE6] border border-[#E2E0D9] rounded-full overflow-hidden ${heightClass}`}>
        <div
          className="h-full bg-[#252525] rounded-full transition-all duration-300 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
