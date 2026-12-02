import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Bell,
  LogOut,
  User as UserIcon,
  Settings,
  Shield,
  Menu,
  X,
  Bookmark,
  Command,
  Video,
  GraduationCap,
  Building2,
  School,
  ArrowLeftRight,
} from 'lucide-react';
import { useAuth, WorkspaceMode } from '../../context/AuthContext';
import { Button } from '../common/Button';
import { api } from '../../services/api';

interface NavbarProps {
  currentView: string;
  onNavigate: (view: string) => void;
  onToggleSidebar: () => void;
  isSidebarOpen: boolean;
  onGlobalSearch?: (query: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onNavigate,
  onToggleSidebar,
  isSidebarOpen,
  onGlobalSearch,
}) => {
  const { user, isAuthenticated, signOut, openAuthModal, activeWorkspace, setActiveWorkspace } = useAuth();

  const effectiveRoles = user?.roles?.length ? user.roles : user?.role ? [user.role] : [];
  const availableWorkspaces: Array<{
    mode: WorkspaceMode;
    label: string;
    shortLabel: string;
    targetView: string;
    icon: React.ReactNode;
  }> = [
    ...(effectiveRoles.includes('student')
      ? [{
          mode: 'student' as WorkspaceMode,
          label: 'Student Dashboard',
          shortLabel: 'Student',
          targetView: 'overview',
          icon: <GraduationCap className="w-3.5 h-3.5" />,
        }]
      : []),
    ...(effectiveRoles.includes('content_creator')
      ? [{
          mode: 'content_creator' as WorkspaceMode,
          label: 'Content Creator Dashboard',
          shortLabel: 'Creator Studio',
          targetView: 'cc-overview',
          icon: <Video className="w-3.5 h-3.5" />,
        }]
      : []),
    ...(effectiveRoles.includes('organization')
      ? [{
          mode: 'organization' as WorkspaceMode,
          label: 'Organization Dashboard',
          shortLabel: 'Organization',
          targetView: 'org-dashboard',
          icon: <Building2 className="w-3.5 h-3.5" />,
        }]
      : []),
    ...(effectiveRoles.includes('institute')
      ? [{
          mode: 'institute' as WorkspaceMode,
          label: 'Institute Dashboard',
          shortLabel: 'Institute',
          targetView: 'inst-dashboard',
          icon: <School className="w-3.5 h-3.5" />,
        }]
      : []),
  ];

  const handleSwitchWorkspace = (ws: { mode: WorkspaceMode; targetView: string }) => {
    setActiveWorkspace(ws.mode);
    setShowProfileMenu(false);
    onNavigate(ws.targetView);
  };
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const loadNotifications = async () => {
    if (!isAuthenticated) return;
    try {
      const res = await api.listNotifications(false);
      setNotifications(res.items || []);
      setUnreadCount(res.unread_count || 0);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [isAuthenticated]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchResults(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    if (isAuthenticated) {
      try {
        const res = await api.globalSearch(q);
        setSearchResults(res);
        return;
      } catch {
        // fallback below
      }
    }
    if (onGlobalSearch) {
      onGlobalSearch(q);
    } else {
      onNavigate('careers');
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full h-14 bg-[#F5F3EE]/90 backdrop-blur-md border-b border-[#E2E0D9] px-4 sm:px-6 flex items-center">
      <div className="flex items-center justify-between gap-4 w-full max-w-[1600px] mx-auto">
        {/* Left: Mobile Toggle & Brand Logo */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={onToggleSidebar}
            className="lg:hidden p-2 rounded-xl bg-[#FFFFFF] border border-[#E2E0D9] text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] transition-colors"
            aria-label="Toggle navigation menu"
          >
            {isSidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <button
            onClick={() => onNavigate('overview')}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="w-8 h-8 rounded-lg bg-[#252525] text-[#FFFFFF] flex items-center justify-center font-heading font-extrabold text-sm tracking-tighter group-hover:bg-[#3A3936] transition-colors">
              SG
            </div>
            <div className="flex flex-col">
              <span className="font-heading font-bold text-base text-[#252525] tracking-tight leading-none">
                SkillGen
              </span>
              <span className="text-[10px] font-medium text-[#92918A] tracking-wide mt-0.5 hidden sm:block">
                Discover • Build • Grow
              </span>
            </div>
          </button>
        </div>

        {/* Center: Global Search Bar */}
        <div ref={searchRef} className="hidden md:flex items-center flex-1 max-w-md mx-4 relative">
          <form onSubmit={handleSearchSubmit} className="w-full">
            <div className="relative w-full flex items-center">
              <Search className="w-3.5 h-3.5 text-[#92918A] absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search courses, skills, projects, internships, jobs..."
                className="w-full bg-[#FFFFFF] border border-[#E2E0D9] focus:border-[#252525]/50 rounded-xl pl-9 pr-10 py-1.5 text-xs text-[#252525] placeholder:text-[#92918A] outline-none transition-colors h-9"
              />
              <span className="absolute right-2.5 hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#EEECE6] border border-[#E2E0D9] text-[10px] text-[#92918A]">
                <Command className="w-2.5 h-2.5" />K
              </span>
            </div>
          </form>

          {searchResults && (
            <div className="absolute top-11 left-0 right-0 bg-[#FFFFFF] border border-[#E2E0D9] rounded-xl shadow-elevated p-3 z-50 max-h-80 overflow-y-auto space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#686761] border-b border-[#E2E0D9] pb-1.5">
                <span>{searchResults.total_hits} results for "{searchResults.query}"</span>
                <button onClick={() => setSearchResults(null)} className="text-[#252525]">Close</button>
              </div>
              {searchResults.total_hits === 0 ? (
                <p className="text-xs text-[#92918A] py-2">No matching items found.</p>
              ) : (
                Object.entries(searchResults.results || {}).map(([cat, items]: [string, any]) =>
                  (items || []).length > 0 ? (
                    <div key={cat} className="space-y-1">
                      <div className="text-[10px] font-semibold uppercase text-[#92918A]">{cat.replace('_', ' ')}</div>
                      {items.map((item: any) => (
                        <button
                          key={item.id}
                          onClick={() => {
                            onNavigate(item.view);
                            setSearchResults(null);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EAE8E1] text-xs flex items-center justify-between"
                        >
                          <span className="font-medium text-[#252525] truncate">{item.title}</span>
                          <span className="text-[10px] text-[#686761] shrink-0 ml-2">{item.category}</span>
                        </button>
                      ))}
                    </div>
                  ) : null
                )
              )}
            </div>
          )}
        </div>

        {/* Right: Actions & User Menu */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isAuthenticated && user ? (
            <>
              {availableWorkspaces.length > 1 && (
                <div className="hidden md:flex items-center gap-1 p-0.5 rounded-xl bg-[#FFFFFF] border border-[#E2E0D9]">
                  {availableWorkspaces.map((ws) => {
                    const isActive = activeWorkspace === ws.mode;
                    return (
                      <button
                        key={ws.mode}
                        onClick={() => handleSwitchWorkspace(ws)}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                          isActive
                            ? 'bg-[#252525] text-[#FFFFFF]'
                            : 'text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1]'
                        }`}
                        title={`Switch to ${ws.label}`}
                      >
                        {ws.icon}
                        <span>{ws.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FFFFFF] border border-[#E2E0D9] text-xs text-[#686761]">
                <span className="text-[#252525] font-semibold tabular-nums">
                  {user.profile?.reputation_points || 10} pts
                </span>
                <span className="text-[#92918A]">•</span>
                <span className="text-[#686761]">{user.profile?.reputation_level || 'Newcomer'}</span>
              </div>

              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => {
                    setShowNotifications(!showNotifications);
                    setShowProfileMenu(false);
                  }}
                  className="p-2 rounded-xl bg-[#FFFFFF] border border-[#E2E0D9] text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] transition-colors relative"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#252525]" />
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 mt-2 w-80 bg-[#FFFFFF] border border-[#E2E0D9] rounded-xl shadow-elevated p-4 z-50 animate-fade-in">
                    <div className="flex items-center justify-between pb-3 border-b border-[#E2E0D9] mb-3">
                      <span className="text-xs font-semibold text-[#252525] uppercase tracking-wider">
                        Notifications ({unreadCount} unread)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          onClick={() => api.markAllNotificationsRead().then(loadNotifications)}
                          className="text-[11px] px-2 py-0.5 rounded bg-[#EEECE6] border border-[#E2E0D9] text-[#252525]"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-[#92918A] py-2">You're all caught up.</p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-2.5 rounded-lg border transition-colors text-xs ${
                              n.is_read ? 'bg-[#FAF9F6] border-[#E2E0D9]' : 'bg-[#EEECE6] border-[#252525]/30'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                onClick={() => {
                                  if (!n.is_read) api.markNotificationRead(n.id).then(loadNotifications);
                                  if (n.link_view) onNavigate(n.link_view);
                                  setShowNotifications(false);
                                }}
                                className="text-left flex-1"
                              >
                                <div className="font-medium text-[#252525]">{n.title}</div>
                                <div className="text-[#686761] text-[11px] mt-0.5">{n.message}</div>
                              </button>
                              <button
                                onClick={() => api.deleteNotification(n.id).then(loadNotifications)}
                                className="text-[10px] text-[#92918A] hover:text-[#252525]"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => {
                    setShowProfileMenu(!showProfileMenu);
                    setShowNotifications(false);
                  }}
                  className="flex items-center gap-2 p-1 pr-2.5 rounded-xl bg-[#FFFFFF] border border-[#E2E0D9] hover:bg-[#EAE8E1] transition-colors"
                >
                  <img
                    src={user.profile?.avatar_url || 'https://api.dicebear.com/7.x/bottts/svg?seed=student'}
                    alt={user.profile?.full_name || 'User'}
                    className="w-7 h-7 rounded-lg object-cover bg-[#EEECE6] border border-[#E2E0D9]"
                  />
                  <span className="hidden sm:inline text-xs font-medium text-[#252525] max-w-[100px] truncate">
                    {user.profile?.full_name?.split(' ')[0] || 'Student'}
                  </span>
                </button>

                {showProfileMenu && (
                  <div className="absolute right-0 mt-2 w-56 bg-[#FFFFFF] border border-[#E2E0D9] rounded-xl shadow-elevated p-1.5 z-50 animate-fade-in">
                    <div className="px-3 py-2.5 border-b border-[#E2E0D9] mb-1">
                      <div className="text-xs font-semibold text-[#252525] truncate">
                        {user.profile?.full_name || 'Student'}
                      </div>
                      <div className="text-[11px] text-[#92918A] truncate">{user.email}</div>
                    </div>

                    {availableWorkspaces.length > 1 && (
                      <div className="px-1.5 py-1.5 mb-1 border-b border-[#E2E0D9]">
                        <div className="px-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#92918A] flex items-center gap-1">
                          <ArrowLeftRight className="w-3 h-3" />
                          Switch Workspace
                        </div>
                        {availableWorkspaces.map((ws) => {
                          const isActive = activeWorkspace === ws.mode;
                          return (
                            <button
                              key={ws.mode}
                              onClick={() => handleSwitchWorkspace(ws)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                                isActive
                                  ? 'bg-[#252525] text-[#FFFFFF] font-medium'
                                  : 'text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1]'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                {ws.icon}
                                {ws.label}
                              </span>
                              {isActive && <span className="text-[10px] opacity-80">Active</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        onNavigate('settings');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] flex items-center gap-2.5 transition-colors"
                    >
                      <UserIcon className="w-3.5 h-3.5" />
                      User Profile
                    </button>
                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        onNavigate('settings');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] flex items-center gap-2.5 transition-colors"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Settings
                    </button>
                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        onNavigate('saved');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] flex items-center gap-2.5 transition-colors"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      Saved Items
                    </button>

                    {user.role === 'admin' && (
                      <button
                        onClick={() => {
                          setShowProfileMenu(false);
                          onNavigate('admin');
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs text-[#252525] hover:bg-[#EAE8E1] flex items-center gap-2.5 transition-colors"
                      >
                        <Shield className="w-3.5 h-3.5" />
                        Admin Panel
                      </button>
                    )}

                    <div className="border-t border-[#E2E0D9] my-1" />
                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        signOut();
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-[#686761] hover:text-[#252525] hover:bg-[#EAE8E1] flex items-center gap-2.5 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => openAuthModal('signin')}>
                Sign In
              </Button>
              <Button variant="primary" size="sm" onClick={() => openAuthModal('signup')}>
                Sign Up
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
