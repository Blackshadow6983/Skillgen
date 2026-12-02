import React, { useState } from 'react';
import { Mail, Lock, ShieldCheck, ArrowRight, ArrowLeft } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export const ForgotPasswordModal: React.FC = () => {
  const { authModal, closeAuthModal, openAuthModal } = useAuth();
  const { success, error, warning } = useToast();

  const [stage, setStage] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const isOpen = authModal === 'forgot';

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setIsLoading(true);
    try {
      const res = await api.forgotPassword(email.trim().toLowerCase());
      if (res.dev_otp) {
        setDevOtp(res.dev_otp);
      }
      success('Reset Code Sent', res.message || 'Please check your email for the recovery code.');
      setStage('reset');
    } catch (err: any) {
      error('Request Failed', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) {
      warning('Invalid Code', 'Please enter the 6-digit verification code.');
      return;
    }
    if (newPassword.length < 8) {
      warning('Password Too Short', 'New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      warning('Password Mismatch', 'New password and confirm password do not match.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await api.resetPassword(email.trim().toLowerCase(), otp, newPassword);
      success('Password Updated', res.message);
      openAuthModal('signin');
    } catch (err: any) {
      error('Reset Failed', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeAuthModal}
      title={stage === 'request' ? 'Password Recovery' : 'Set New Password'}
      description={
        stage === 'request'
          ? 'Enter your registered email address to receive a secure recovery code.'
          : `Enter the 6-digit code sent to ${email} and create a new password.`
      }
      maxWidth="md"
    >
      {stage === 'request' ? (
        <form onSubmit={handleSendCode} className="flex flex-col gap-4 mt-2">
          <Input
            label="Registered Email"
            type="email"
            placeholder="student@institution.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            leftIcon={<Mail className="w-4 h-4" />}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            className="w-full mt-2"
            icon={<ArrowRight className="w-4 h-4" />}
          >
            Send Verification Code
          </Button>

          <div className="text-center text-xs text-[var(--text-secondary)] mt-2">
            Remember your credentials?{' '}
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="text-[#252525] hover:text-[#252525] font-semibold hover:underline"
            >
              Back to Sign In
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleResetPassword} className="flex flex-col gap-4 mt-2">
          <Input
            label="6-Digit Reset Code"
            type="text"
            placeholder="123456"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            required
            leftIcon={<ShieldCheck className="w-4 h-4" />}
          />

          {devOtp && (
            <div className="bg-brand-950/40 border border-[#E2E0D9] rounded-xl p-3 text-xs text-[#252525] flex items-center justify-between">
              <span>Dev Code: <strong className="font-mono text-[var(--text-primary)]">{devOtp}</strong></span>
              <button
                type="button"
                onClick={() => setOtp(devOtp)}
                className="text-[#252525] hover:underline font-semibold"
              >
                Use Code
              </button>
            </div>
          )}

          <Input
            label="New Password"
            type="password"
            placeholder="Min 8 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            leftIcon={<Lock className="w-4 h-4" />}
          />

          <Input
            label="Confirm New Password"
            type="password"
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            leftIcon={<Lock className="w-4 h-4" />}
          />

          <div className="flex items-center gap-3 mt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setStage('request')}
              icon={<ArrowLeft className="w-4 h-4" />}
            >
              Back
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              className="flex-1"
            >
              Update Password
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
