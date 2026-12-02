import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  glow?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  glow = false,
  icon,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-xl transition-all duration-150 select-none disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#252525]/25';

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 gap-1.5 h-8',
    md: 'text-sm px-4 py-2 gap-2 h-10',
    lg: 'text-sm px-5 py-2.5 gap-2.5 h-11',
  };

  const variantStyles = {
    primary: 'bg-[#252525] hover:bg-[#3A3936] text-[#FFFFFF] font-semibold shadow-subtle active:scale-[0.99]',
    secondary: 'bg-[#FAF9F6] hover:bg-[#EAE8E1] text-[#252525] border border-[#E2E0D9] hover:border-[#D5D2C9] active:scale-[0.99]',
    outline: 'bg-transparent hover:bg-[#EAE8E1] text-[#252525] border border-[#E2E0D9] hover:border-[#252525]/40 active:scale-[0.99]',
    ghost: 'bg-transparent hover:bg-[#EAE8E1] text-[#686761] hover:text-[#252525]',
    danger: 'bg-[#FAF9F6] hover:bg-[#EAE8E1] text-[#252525] border border-[#D5D2C9] hover:border-[#252525] active:scale-[0.99]',
  };

  const glowStyles = glow ? 'shadow-glow-purple' : '';

  return (
    <button
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${glowStyles} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : icon ? (
        <span className="shrink-0 flex items-center">{icon}</span>
      ) : null}
      {children}
    </button>
  );
};
