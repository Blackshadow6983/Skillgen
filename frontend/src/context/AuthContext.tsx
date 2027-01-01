import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User } from '../types';
import { api } from '../services/api';
import { useToast } from './ToastContext';

export type WorkspaceMode = 'student' | 'content_creator' | 'organization' | 'institute';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  activeWorkspace: WorkspaceMode;
  setActiveWorkspace: (ws: WorkspaceMode) => void;
  pendingEmail: string | null;
  devOtp: string | null;
  authModal: 'signin' | 'signup' | 'otp' | 'forgot' | null;
  setPendingEmail: (email: string | null) => void;
  openAuthModal: (mode: 'signin' | 'signup' | 'otp' | 'forgot') => void;
  closeAuthModal: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (payload: any) => Promise<any>;
  verifyOtp: (email: string, otp: string) => Promise<void>;
  resendOtp: (email: string) => Promise<any>;
  signOut: () => void;
  selectPrimaryPurpose: (purpose: string) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const defaultWorkspaceForUser = (u: User | null): WorkspaceMode => {
  if (!u) return 'student';
  if (u.role === 'content_creator') return 'content_creator';
  if (u.role === 'organization') return 'organization';
  if (u.role === 'institute') return 'institute';
  return 'student';
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceMode>('student');
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [authModal, setAuthModal] = useState<'signin' | 'signup' | 'otp' | 'forgot' | null>(null);

  const { success, error, info } = useToast();

  const refreshProfile = useCallback(async () => {
    const token = api.getToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const userData = await api.getMe();
      setUser(userData);
      setActiveWorkspace(defaultWorkspaceForUser(userData));
    } catch {
      console.warn('Session expired or invalid, logging out.');
      api.setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const openAuthModal = (mode: 'signin' | 'signup' | 'otp' | 'forgot') => {
    setAuthModal(mode);
  };

  const closeAuthModal = () => {
    setAuthModal(null);
  };

  const signIn = async (email: string, password: string) => {
    try {
      const response = await api.signIn(email, password);
      api.setToken(response.access_token);
      setUser(response.user);
      setActiveWorkspace(defaultWorkspaceForUser(response.user));
      closeAuthModal();
      success('Welcome back!', `Signed in as ${response.user.profile?.full_name || response.user.email}`);
    } catch (err: any) {
      if (err.message?.includes('not been verified')) {
        setPendingEmail(email);
        openAuthModal('otp');
        info('Verification Required', 'Please enter your 6-digit verification code.');
      } else {
        error('Sign In Failed', err.message);
      }
      throw err;
    }
  };

  const signUp = async (payload: any) => {
    try {
      const res = await api.signUp(payload);
      setPendingEmail(payload.email);
      if (res.dev_otp) {
        setDevOtp(res.dev_otp);
      }
      openAuthModal('otp');
      success('Verification Code Sent', res.message || 'Please check your email for your 6-digit OTP.');
      return res;
    } catch (err: any) {
      error('Sign Up Failed', err.message);
      throw err;
    }
  };

  const verifyOtp = async (email: string, otp: string) => {
    try {
      const response = await api.verifyOtp(email, otp);
      api.setToken(response.access_token);
      setUser(response.user);
      setActiveWorkspace(defaultWorkspaceForUser(response.user));
      setPendingEmail(null);
      setDevOtp(null);
      closeAuthModal();
      success('Account Verified!', 'Welcome to SkillGen! Let us discover your potential.');
    } catch (err: any) {
      error('Verification Failed', err.message);
      throw err;
    }
  };

  const resendOtp = async (email: string) => {
    try {
      const res = await api.resendOtp(email);
      if (res.dev_otp) {
        setDevOtp(res.dev_otp);
      }
      info('Code Resent', res.message || 'A fresh verification code has been dispatched.');
      return res;
    } catch (err: any) {
      error('Resend Failed', err.message);
      throw err;
    }
  };

  const signOut = () => {
    api.signOut().catch(() => {});
    api.setToken(null);
    setUser(null);
    setActiveWorkspace('student');
    info('Signed Out', 'You have been safely signed out of SkillGen.');
  };

  const selectPrimaryPurpose = async (purpose: string) => {
    try {
      const updatedUser = await api.selectPrimaryPurpose(purpose);
      setUser(updatedUser);
      success('Path Selected!', `Set initial focus to ${purpose}.`);
    } catch (err: any) {
      error('Update Failed', err.message);
    }
  };

  const completeOnboarding = async () => {
    try {
      const updatedUser = await api.completeOnboarding();
      setUser(updatedUser);
    } catch (err: any) {
      error('Failed to complete onboarding', err.message);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        activeWorkspace,
        setActiveWorkspace,
        pendingEmail,
        devOtp,
        authModal,
        setPendingEmail,
        openAuthModal,
        closeAuthModal,
        signIn,
        signUp,
        verifyOtp,
        resendOtp,
        signOut,
        selectPrimaryPurpose,
        completeOnboarding,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
