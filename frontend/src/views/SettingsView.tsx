import React, { useEffect, useState } from 'react';
import {
  User as UserIcon,
  Bell,
  CheckCircle2,
  Mail,
  Award,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { EmptyState } from '../components/common/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

export const SettingsView: React.FC = () => {
  const { user, isAuthenticated, openAuthModal, signOut } = useAuth();
  const { success } = useToast();

  const [emailNotifications, setEmailNotifications] = useState(true);
  const [hackathonAlerts, setHackathonAlerts] = useState(true);
  const [courseUpdates, setCourseUpdates] = useState(true);
  const [fullName, setFullName] = useState(user?.profile?.full_name || '');

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .getNotificationPreferences()
      .then((pref) => {
        if (pref) {
          setEmailNotifications(Boolean(pref.email_enabled));
          const muted: string[] = pref.categories_muted || [];
          setHackathonAlerts(!muted.includes('hackathons'));
          setCourseUpdates(!muted.includes('courses'));
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  if (!isAuthenticated || !user) {
    return (
      <div className="max-w-4xl mx-auto p-4 sm:p-8">
        <div className="border-b border-[#E2E0D9] pb-5 mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#252525] tracking-tight">
            Profile & Settings
          </h1>
          <p className="text-xs sm:text-sm text-[#686761] mt-1">
            Manage your account details, notification preferences, and security settings.
          </p>
        </div>

        <EmptyState
          icon={<UserIcon className="w-5 h-5" />}
          title="Sign in to access your profile & settings"
          description="Create an account or sign in to view your profile, reputation level, saved preferences, and security details."
          action={
            <div className="flex items-center gap-2.5">
              <Button variant="primary" size="sm" onClick={() => openAuthModal('signin')}>
                Sign In
              </Button>
              <Button variant="secondary" size="sm" onClick={() => openAuthModal('signup')}>
                Create Free Account
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    const muted: string[] = [];
    if (!hackathonAlerts) muted.push('hackathons');
    if (!courseUpdates) muted.push('courses');
    try {
      await api.updateNotificationPreferences({
        email_enabled: emailNotifications,
        in_app_enabled: true,
        categories_muted: muted,
      });
      success('Settings Saved', 'Your notification preferences have been persisted.');
    } catch {
      success('Settings Updated', 'Preferences updated for this session.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-8 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="border-b border-[#E2E0D9] pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#252525] tracking-tight">
            Profile & Settings
          </h1>
          <p className="text-xs sm:text-sm text-[#686761] mt-1">
            Manage your SkillGen identity, notification preferences, and account security.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={signOut}>
          Sign Out
        </Button>
      </div>

      {/* User Profile Card */}
      <Card>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-[#E2E0D9]">
          <img
            src={user.profile?.avatar_url || 'https://api.dicebear.com/7.x/bottts/svg?seed=student'}
            alt={user.profile?.full_name || 'User'}
            className="w-16 h-16 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] object-cover grayscale"
          />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-[#252525] truncate">
                {user.profile?.full_name || 'Student'}
              </h2>
              <Badge variant="solid">{user.role.toUpperCase()}</Badge>
              {user.is_verified && (
                <Badge variant="outline">
                  <CheckCircle2 className="w-3 h-3" /> Verified
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-[#686761] mt-1">
              <Mail className="w-3.5 h-3.5 text-[#92918A]" />
              <span className="truncate">{user.email}</span>
            </div>
            <div className="flex items-center gap-3 mt-2.5 text-xs text-[#92918A]">
              <span className="inline-flex items-center gap-1 text-[#252525] font-medium">
                <Award className="w-3.5 h-3.5" />
                {user.profile?.reputation_points || 10} pts
              </span>
              <span>•</span>
              <span>Level: {user.profile?.reputation_level || 'Newcomer'}</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSavePreferences} className="pt-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
            />
            <Input
              label="Email Address"
              value={user.email}
              disabled
              helperText="Verified account email"
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm">
              Save Changes
            </Button>
          </div>
        </form>
      </Card>

      {/* Notification Preferences */}
      <Card>
        <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-[#E2E0D9]">
          <Bell className="w-4 h-4 text-[#252525]" />
          <h3 className="text-sm font-semibold text-[#252525]">Notification Preferences</h3>
        </div>
        <div className="space-y-3">
          {[
            {
              label: 'Email Notifications',
              desc: 'Receive summaries of your career recommendations and saved items.',
              checked: emailNotifications,
              onChange: () => setEmailNotifications(!emailNotifications),
            },
            {
              label: 'Hackathon Deadlines',
              desc: 'Get notified about upcoming registration deadlines.',
              checked: hackathonAlerts,
              onChange: () => setHackathonAlerts(!hackathonAlerts),
            },
            {
              label: 'New Certified Courses',
              desc: 'Updates when new free or certified courses match your profile.',
              checked: courseUpdates,
              onChange: () => setCourseUpdates(!courseUpdates),
            },
          ].map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9]"
            >
              <div>
                <div className="text-xs font-medium text-[#252525]">{item.label}</div>
                <div className="text-[11px] text-[#92918A] mt-0.5">{item.desc}</div>
              </div>
              <button
                type="button"
                onClick={item.onChange}
                className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center ${
                  item.checked ? 'bg-[#252525] justify-end' : 'bg-[#E2E0D9] justify-start'
                }`}
                aria-label={item.label}
              >
                <span
                  className={`w-4 h-4 rounded-full transition-transform ${
                    item.checked ? 'bg-[#FFFFFF]' : 'bg-[#92918A]'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
