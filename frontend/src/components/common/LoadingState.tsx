import React from 'react';
import { Skeleton } from './Skeleton';

export interface LoadingStateProps {
  rows?: number;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({ rows = 3, className = '' }) => {
  return (
    <div className={`flex flex-col gap-4 max-w-7xl mx-auto p-4 sm:p-8 ${className}`}>
      <Skeleton variant="rectangular" height={110} className="rounded-xl bg-[#EEECE6]" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} variant="rectangular" height={180} className="rounded-xl bg-[#EEECE6]" />
        ))}
      </div>
    </div>
  );
};
