import React from 'react';
import { Inbox } from 'lucide-react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`bg-[#FFFFFF] border border-[#E2E0D9] rounded-xl p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-3 ${className}`}
    >
      <div className="w-11 h-11 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center text-[#686761]">
        {icon || <Inbox className="w-5 h-5" />}
      </div>
      <div className="max-w-md space-y-1">
        <h3 className="text-sm font-semibold text-[#252525]">{title}</h3>
        <p className="text-xs text-[#92918A] leading-relaxed">{description}</p>
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
};
