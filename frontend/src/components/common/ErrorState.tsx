import React from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Unable to load content',
  message,
  onRetry,
  className = '',
}) => {
  return (
    <div
      className={`bg-[#FFFFFF] border border-[#E2E0D9] rounded-xl p-8 flex flex-col items-center justify-center text-center gap-3 ${className}`}
    >
      <div className="w-11 h-11 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center text-[#252525]">
        <AlertCircle className="w-5 h-5" />
      </div>
      <div className="max-w-md space-y-1">
        <h3 className="text-sm font-semibold text-[#252525]">{title}</h3>
        <p className="text-xs text-[#686761] leading-relaxed">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-1">
          Try Again
        </Button>
      )}
    </div>
  );
};
