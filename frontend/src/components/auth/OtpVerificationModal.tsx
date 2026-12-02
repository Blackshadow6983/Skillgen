import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, RefreshCw, AlertCircle, Copy, Check } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export const OtpVerificationModal: React.FC = () => {
  const { authModal, closeAuthModal, pendingEmail, devOtp, verifyOtp, resendOtp } = useAuth();
  const { success, warning } = useToast();

  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [cooldown, setCooldown] = useState<number>(45);
  const [expiryTimer, setExpiryTimer] = useState<number>(300); // 5 minutes (300 seconds)
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isResending, setIsResending] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const isOpen = authModal === 'otp';

  // Cooldown & Expiry countdown timers
  useEffect(() => {
    let interval: any = null;
    if (isOpen) {
      interval = setInterval(() => {
        setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
        setExpiryTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isOpen]);

  // Reset digits and focus first box on open
  useEffect(() => {
    if (isOpen) {
      setOtpDigits(['', '', '', '', '', '']);
      setCooldown(45);
      setExpiryTimer(300);
      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 100);
    }
  }, [isOpen]);

  const handleDigitChange = (index: number, value: string) => {
    if (value.length > 1) {
      // Handle paste of whole 6-digit code
      const cleaned = value.replace(/\D/g, '').slice(0, 6);
      if (cleaned.length > 0) {
        const newDigits = [...otpDigits];
        cleaned.split('').forEach((char, i) => {
          if (index + i < 6) newDigits[index + i] = char;
        });
        setOtpDigits(newDigits);
        const nextIndex = Math.min(5, index + cleaned.length);
        inputRefs.current[nextIndex]?.focus();
      }
      return;
    }

    const digit = value.replace(/\D/g, '');
    const newDigits = [...otpDigits];
    newDigits[index] = digit;
    setOtpDigits(newDigits);

    // Auto advance
    if (digit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const fullOtp = otpDigits.join('');
    if (fullOtp.length !== 6) {
      warning('Incomplete Code', 'Please enter all 6 digits of your verification code.');
      return;
    }
    if (!pendingEmail) {
      warning('Missing Email', 'No pending registration email found. Please register again.');
      return;
    }

    setIsVerifying(true);
    try {
      await verifyOtp(pendingEmail, fullOtp);
    } catch {
      // Error handled by AuthContext Toast
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!pendingEmail || cooldown > 0) return;
    setIsResending(true);
    try {
      await resendOtp(pendingEmail);
      setCooldown(45);
      setExpiryTimer(300);
      setOtpDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } catch {
      // Handled
    } finally {
      setIsResending(false);
    }
  };

  const fillDevOtp = () => {
    if (!devOtp || devOtp.length !== 6) return;
    setOtpDigits(devOtp.split(''));
    success('Code Applied', 'Developer OTP filled into boxes.');
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeAuthModal}
      title="Verify Your Email Address"
      description={`We sent a single-use 6-digit verification code to ${pendingEmail || 'your email'}.`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="flex flex-col items-center mt-3 gap-5">
        <div className="w-14 h-14 rounded-2xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center text-[#252525]">
          <ShieldCheck className="w-7 h-7" />
        </div>

        {/* 6 Digit Inputs */}
        <div className="flex gap-2 sm:gap-3 justify-center">
          {otpDigits.map((digit, i) => (
            <input
              key={i}
              ref={(el) => { inputRefs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={digit}
              onChange={(e) => handleDigitChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              className="w-11 h-13 sm:w-12 sm:h-14 text-center text-xl sm:text-2xl font-bold bg-dark-surface border border-dark-border focus:border-brand-500 rounded-xl text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-brand-500/40 transition-all font-mono"
            />
          ))}
        </div>

        {/* Expiration and Cooldown Status */}
        <div className="flex items-center justify-between w-full text-xs text-[var(--text-secondary)] px-2">
          <span>
            Expires in:{' '}
            <strong className={expiryTimer < 60 ? 'text-[#686761]' : 'text-[var(--text-primary)]'}>
              {formatTimer(expiryTimer)}
            </strong>
          </span>
          <button
            type="button"
            onClick={handleResend}
            disabled={cooldown > 0 || isResending}
            className="text-[#252525] hover:text-[#252525] font-semibold disabled:text-[var(--text-muted)] disabled:cursor-not-allowed flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
            {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
          </button>
        </div>

        {/* Developer Mode Helper Box */}
        {devOtp && (
          <div className="w-full bg-brand-950/40 border border-[#E2E0D9] rounded-xl p-3 text-xs text-[#252525] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#252525]">Dev OTP:</span>
              <span className="font-mono text-sm tracking-wider font-bold bg-dark-surface px-2 py-0.5 rounded border border-dark-border text-[var(--text-primary)]">
                {devOtp}
              </span>
            </div>
            <button
              type="button"
              onClick={fillDevOtp}
              className="px-2.5 py-1 bg-[#252525] hover:bg-[#3A3936] text-[#FFFFFF] rounded-lg text-xs font-medium transition-all"
            >
              Auto-Fill
            </button>
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={isVerifying}
          className="w-full mt-1"
          disabled={otpDigits.join('').length !== 6 || expiryTimer === 0}
        >
          Verify & Continue
        </Button>

        <div className="text-center text-xs text-[var(--text-secondary)]">
          Entered the wrong email?{' '}
          <button
            type="button"
            onClick={() => closeAuthModal()}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline ml-1"
          >
            Cancel and edit
          </button>
        </div>
      </form>
    </Modal>
  );
};
