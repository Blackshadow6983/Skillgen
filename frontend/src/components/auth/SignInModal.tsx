import React, { useState } from 'react';
import { Mail, Lock, ArrowRight } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { useAuth } from '../../context/AuthContext';

export const SignInModal: React.FC = () => {
  const { authModal, closeAuthModal, openAuthModal, signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const isOpen = authModal === 'signin';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setIsLoading(true);
    try {
      await signIn(email, password);
    } catch {
      // Error is caught & alerted by AuthContext Toast
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeAuthModal}
      title="Welcome to SkillGen"
      description="Sign in to access your personalized career roadmaps and student dashboard."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-2">
        <Input
          label="Email Address"
          type="email"
          placeholder="name@institution.edu or personal"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          leftIcon={<Mail className="w-4 h-4" />}
        />

        <div className="flex flex-col gap-1">
          <Input
            label="Password"
            type="password"
            placeholder="••••••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            leftIcon={<Lock className="w-4 h-4" />}
          />
          <div className="flex justify-end mt-1">
            <button
              type="button"
              onClick={() => openAuthModal('forgot')}
              className="text-xs text-[#252525] hover:text-[#252525] font-medium"
            >
              Forgot password?
            </button>
          </div>
        </div>

        {/* Demo Credentials Quick-Fill helper */}
        <div className="bg-dark-surface p-3 rounded-xl border border-dark-border text-xs text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--text-secondary)]">Demo Administrator:</span>{' '}
          <button
            type="button"
            onClick={() => {
              setEmail('admin@skillgen.io');
              setPassword('AdminPass123!');
            }}
            className="text-[#252525] hover:underline ml-1"
          >
            admin@skillgen.io (AdminPass123!)
          </button>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={isLoading}
          className="mt-2 w-full"
          icon={<ArrowRight className="w-4 h-4" />}
        >
          Sign In
        </Button>

        <div className="text-center text-xs text-[var(--text-secondary)] mt-2">
          New to SkillGen?{' '}
          <button
            type="button"
            onClick={() => openAuthModal('signup')}
            className="text-[#252525] hover:text-[#252525] font-semibold hover:underline"
          >
            Create an Account
          </button>
        </div>
      </form>
    </Modal>
  );
};
