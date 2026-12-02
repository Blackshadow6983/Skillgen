import React, { forwardRef } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helperText, leftIcon, rightIcon, className = '', id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className="w-full flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-xs font-medium text-[#686761] tracking-wide">
            {label} {props.required && <span className="text-[#252525]">*</span>}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <div className="absolute left-3.5 text-[#92918A] pointer-events-none flex items-center">
              {leftIcon}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            className={`w-full bg-[#FAF9F6] text-[#252525] placeholder:text-[#92918A] border rounded-xl py-2.5 text-sm transition-all duration-150 outline-none
              ${leftIcon ? 'pl-10' : 'pl-3.5'}
              ${rightIcon ? 'pr-10' : 'pr-3.5'}
              ${error ? 'border-[#252525] focus:border-[#252525] focus:ring-1 focus:ring-[#252525]/25' : 'border-[#E2E0D9] focus:border-[#252525]/60 focus:ring-1 focus:ring-[#252525]/15'}
              ${className}`}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3.5 text-[#92918A] flex items-center">
              {rightIcon}
            </div>
          )}
        </div>
        {error && <span className="text-xs text-[#252525] mt-0.5">{error}</span>}
        {helperText && !error && <span className="text-xs text-[#92918A] mt-0.5">{helperText}</span>}
      </div>
    );
  }
);

Input.displayName = 'Input';
