import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
  glow?: boolean;
  gradientBorder?: boolean;
  elevated?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  hover = false,
  glow = false,
  gradientBorder = false,
  elevated = false,
  className = '',
  ...props
}) => {
  const baseBg = elevated ? 'bg-[#FAF9F6]' : 'bg-[#FFFFFF]';
  const base = `${baseBg} border border-[#E2E0D9] rounded-xl p-5 sm:p-6 transition-all duration-200`;
  const hoverStyle = hover ? 'hover:border-[#D5D2C9] hover:bg-[#FAF9F6] hover:shadow-card' : '';
  const glowStyle = glow ? 'border-[#252525]/30 shadow-subtle' : '';
  const grad = gradientBorder ? 'gradient-border' : '';

  return (
    <div className={`${base} ${hoverStyle} ${glowStyle} ${grad} ${className}`} {...props}>
      {children}
    </div>
  );
};
