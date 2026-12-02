import React from 'react';
import {
  LayoutDashboard,
  Compass,
  Layers,
  GraduationCap,
  Users,
  Trophy,
  Rocket,
  Bookmark,
  TrendingUp,
  Settings,
  ShieldAlert,
  PanelLeftClose,
  PanelLeftOpen,
  Building2,
  Briefcase,
  ClipboardCheck,
  Award,
  School,
  QrCode,
  BookOpen,
  Video,
  Upload,
  FileText,
  Star,
  BarChart3,
  UserCircle,
  Bell,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  currentView: string;
  onNavigate: (view: string) => void;
  isOpen: boolean;
  onClose: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onNavigate,
  isOpen,
  onClose,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const { user, activeWorkspace } = useAuth();

  const studentNavItems = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    { id: 'careers', label: 'Career Guidance', icon: <Compass className="w-4 h-4 shrink-0" />, badge: 'AI' },
    { id: 'subjects', label: 'Subject Discovery', icon: <Layers className="w-4 h-4 shrink-0" /> },
    { id: 'learning', label: 'Interactive Learning', icon: <BookOpen className="w-4 h-4 shrink-0" />, badge: 'New' },
    { id: 'project-studio', label: 'Project Studio', icon: <Rocket className="w-4 h-4 shrink-0" />, badge: 'New' },
    { id: 'micro-internships', label: 'Micro-Internships', icon: <Briefcase className="w-4 h-4 shrink-0" />, badge: 'New' },
    { id: 'creators-discover', label: 'Creators', icon: <Video className="w-4 h-4 shrink-0" /> },
    { id: 'courses', label: 'Certified Courses', icon: <GraduationCap className="w-4 h-4 shrink-0" /> },
    { id: 'communities', label: 'Communities & Chat', icon: <Users className="w-4 h-4 shrink-0" /> },
    { id: 'hackathons', label: 'Hackathons', icon: <Trophy className="w-4 h-4 shrink-0" /> },
    { id: 'deployment', label: 'Project Deployment', icon: <Rocket className="w-4 h-4 shrink-0" /> },
    { id: 'saved', label: 'Saved Items', icon: <Bookmark className="w-4 h-4 shrink-0" /> },
    { id: 'progress', label: 'My Progress', icon: <TrendingUp className="w-4 h-4 shrink-0" /> },
    { id: 'skills', label: 'Skill Repository', icon: <Award className="w-4 h-4 shrink-0" />, badge: 'New' },
    { id: 'cv-portfolio', label: 'CV & Portfolio', icon: <ClipboardCheck className="w-4 h-4 shrink-0" />, badge: 'New' },
    { id: 'employment', label: 'Jobs & Readiness', icon: <Compass className="w-4 h-4 shrink-0" />, badge: 'New' },
    { id: 'my-institutes', label: 'My Institutes', icon: <School className="w-4 h-4 shrink-0" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  const organizationNavItems = [
    { id: 'org-dashboard', label: 'Organization Hub', icon: <Building2 className="w-4 h-4 shrink-0" />, badge: 'Org' },
    { id: 'org-assignments', label: 'Micro-Internships', icon: <Briefcase className="w-4 h-4 shrink-0" /> },
    { id: 'org-reviews', label: 'Submissions & Reviews', icon: <ClipboardCheck className="w-4 h-4 shrink-0" /> },
    { id: 'org-certificates', label: 'Certificates', icon: <Award className="w-4 h-4 shrink-0" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  const instituteNavItems = [
    { id: 'inst-dashboard', label: 'Institute Hub', icon: <School className="w-4 h-4 shrink-0" />, badge: 'Inst' },
    { id: 'inst-programmes', label: 'Programmes & Batches', icon: <Layers className="w-4 h-4 shrink-0" /> },
    { id: 'inst-attendance', label: 'QR Attendance', icon: <QrCode className="w-4 h-4 shrink-0" /> },
    { id: 'inst-assessments', label: 'Assessments & Certs', icon: <Award className="w-4 h-4 shrink-0" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  const ccNavItems = [
    { id: 'cc-overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    { id: 'cc-content', label: 'My Content', icon: <Video className="w-4 h-4 shrink-0" /> },
    { id: 'cc-upload-video', label: 'Upload Video', icon: <Upload className="w-4 h-4 shrink-0" /> },
    { id: 'cc-courses', label: 'My Courses', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
    { id: 'cc-chapters', label: 'Course Chapters', icon: <Layers className="w-4 h-4 shrink-0" /> },
    { id: 'cc-materials', label: 'Learning Materials', icon: <FileText className="w-4 h-4 shrink-0" /> },
    { id: 'cc-quizzes', label: 'Quiz Management', icon: <ClipboardCheck className="w-4 h-4 shrink-0" /> },
    { id: 'cc-followers', label: 'Followers', icon: <Users className="w-4 h-4 shrink-0" /> },
    { id: 'cc-reviews', label: 'Ratings & Reviews', icon: <Star className="w-4 h-4 shrink-0" /> },
    { id: 'cc-analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
    { id: 'cc-profile', label: 'Creator Profile', icon: <UserCircle className="w-4 h-4 shrink-0" /> },
    { id: 'cc-notifications', label: 'Notifications', icon: <Bell className="w-4 h-4 shrink-0" /> },
    { id: 'cc-settings', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  const hasCcRole = Boolean(user?.roles?.includes('content_creator') || user?.role === 'content_creator');

  const navItems: Array<{ id: string; label: string; icon: React.ReactNode; badge?: string }> =
    activeWorkspace === 'content_creator' && hasCcRole
      ? [...ccNavItems]
      : user?.role === 'organization'
      ? [...organizationNavItems]
      : user?.role === 'institute'
      ? [...instituteNavItems]
      : [...studentNavItems];

  if (user?.role === 'admin') {
    navItems.push({
      id: 'admin',
      label: 'Admin Panel',
      icon: <ShieldAlert className="w-4 h-4 shrink-0" />,
      badge: 'Admin',
    });
  }

  const handleSelect = (id: string) => {
    onNavigate(id);
    onClose();
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-[#252525]/35 backdrop-blur-sm z-30 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed lg:sticky top-14 left-0 h-[calc(100vh-56px)] bg-[#EEECE6] border-r border-[#E2E0D9] flex flex-col justify-between py-4 z-40 transition-all duration-200 overflow-y-auto shrink-0 ${
          isCollapsed ? 'lg:w-[72px] px-2.5' : 'w-64 px-3'
        } ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col gap-1">
          <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between px-2.5'} mb-3`}>
            {!isCollapsed && (
              <span className="text-[11px] font-semibold text-[#92918A] uppercase tracking-wider">
                Navigation
              </span>
            )}
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="hidden lg:flex p-1.5 rounded-lg text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] transition-colors"
                aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {isCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            )}
          </div>

          {navItems.map((item) => {
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                title={isCollapsed ? item.label : undefined}
                className={`flex items-center ${
                  isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-xl text-xs font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-[#252525] text-[#FFFFFF] font-semibold shadow-subtle'
                    : 'text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={isActive ? 'text-[#FFFFFF]' : 'text-[#686761]'}>
                    {item.icon}
                  </span>
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </div>

                {!isCollapsed && item.badge && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide ${
                      isActive
                        ? 'bg-[#FFFFFF] text-[#252525]'
                        : 'bg-[#FAF9F6] text-[#686761] border border-[#E2E0D9]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {!isCollapsed ? (
          <div className="mt-6 px-3 py-3 rounded-xl bg-[#FFFFFF] border border-[#E2E0D9]">
            <div className="text-[11px] font-semibold text-[#252525]">SkillGen Platform</div>
            <div className="text-[10px] text-[#92918A] mt-0.5 leading-relaxed">
              Discover • Explore • Learn • Build
            </div>
          </div>
        ) : (
          <div className="mt-6 flex justify-center">
            <div className="w-8 h-8 rounded-lg bg-[#FFFFFF] border border-[#E2E0D9] flex items-center justify-center text-[10px] font-bold text-[#252525]">
              SG
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
