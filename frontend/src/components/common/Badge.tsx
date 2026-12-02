import React from 'react';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'solid' | 'outline' | 'muted' | 'purple' | 'blue' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate';
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'muted',
  size = 'sm',
  className = '',
  ...props
}) => {
  const sizeClasses = {
    sm: 'text-[11px] px-2.5 py-0.5 rounded-lg font-medium tracking-wide',
    md: 'text-xs px-3 py-1 rounded-lg font-medium tracking-wide',
  };

  const variantClasses: Record<string, string> = {
    solid: 'bg-[#252525] text-[#FFFFFF] border border-[#252525]',
    outline: 'bg-transparent text-[#252525] border border-[#D5D2C9]',
    muted: 'bg-[#EEECE6] text-[#686761] border border-[#E2E0D9]',
    purple: 'bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]',
    blue: 'bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]',
    cyan: 'bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]',
    emerald: 'bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]',
    amber: 'bg-[#EEECE6] text-[#686761] border border-[#E2E0D9]',
    rose: 'bg-[#EEECE6] text-[#686761] border border-[#E2E0D9]',
    slate: 'bg-[#FAF9F6] text-[#686761] border border-[#E2E0D9]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 transition-colors ${sizeClasses[size]} ${variantClasses[variant] || variantClasses.muted} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
};
