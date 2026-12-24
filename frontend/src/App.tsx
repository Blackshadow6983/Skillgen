import React, { Suspense, lazy, useState, useEffect } from 'react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { LoadingState } from './components/common/LoadingState';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { SignInModal } from './components/auth/SignInModal';
import { SignUpModal } from './components/auth/SignUpModal';
import { OtpVerificationModal } from './components/auth/OtpVerificationModal';
import { ForgotPasswordModal } from './components/auth/ForgotPasswordModal';
import { WelcomeOnboarding } from './components/onboarding/WelcomeOnboarding';

function lazyNamed<T extends Record<string, React.ComponentType<any>>>(
  loader: () => Promise<T>,
  exportName: keyof T
) {
  return lazy(() => loader().then((m) => ({ default: m[exportName] })));
}

// Route-level code splitting for all views
const OverviewView = lazyNamed(() => import('./views/OverviewView'), 'OverviewView');
const CareerGuidanceView = lazyNamed(() => import('./views/CareerGuidanceView'), 'CareerGuidanceView');
const SubjectDiscoveryView = lazyNamed(() => import('./views/SubjectDiscoveryView'), 'SubjectDiscoveryView');
const CertifiedCoursesView = lazyNamed(() => import('./views/CertifiedCoursesView'), 'CertifiedCoursesView');
const CommunitiesView = lazyNamed(() => import('./views/CommunitiesView'), 'CommunitiesView');
const HackathonsView = lazyNamed(() => import('./views/HackathonsView'), 'HackathonsView');
const DeploymentView = lazyNamed(() => import('./views/DeploymentView'), 'DeploymentView');
const SavedItemsView = lazyNamed(() => import('./views/SavedItemsView'), 'SavedItemsView');
const ProgressView = lazyNamed(() => import('./views/ProgressView'), 'ProgressView');
const SettingsView = lazyNamed(() => import('./views/SettingsView'), 'SettingsView');
const AdminView = lazyNamed(() => import('./views/AdminView'), 'AdminView');
const OrganizationDashboardView = lazyNamed(() => import('./views/OrganizationDashboardView'), 'OrganizationDashboardView');
const InstituteDashboardView = lazyNamed(() => import('./views/InstituteDashboardView'), 'InstituteDashboardView');
const InteractiveLearningView = lazyNamed(() => import('./views/InteractiveLearningView'), 'InteractiveLearningView');
const CreatorDiscoveryView = lazyNamed(() => import('./views/CreatorDiscoveryView'), 'CreatorDiscoveryView');
const CreatorDashboardView = lazyNamed(() => import('./views/CreatorDashboardView'), 'CreatorDashboardView');
const SkillRepositoryView = lazyNamed(() => import('./views/SkillRepositoryView'), 'SkillRepositoryView');
const StudentInstitutePortalView = lazyNamed(() => import('./views/StudentInstitutePortalView'), 'StudentInstitutePortalView');
const PublicCertificateVerifyView = lazyNamed(() => import('./views/StudentInstitutePortalView'), 'PublicCertificateVerifyView');
const ProjectStudioView = lazyNamed(() => import('./views/ProjectStudioView'), 'ProjectStudioView');
const MicroInternshipsView = lazyNamed(() => import('./views/MicroInternshipsView'), 'MicroInternshipsView');
const PublicExperienceVerifyView = lazyNamed(() => import('./views/MicroInternshipsView'), 'PublicExperienceVerifyView');
const CvPortfolioView = lazyNamed(() => import('./views/CvPortfolioView'), 'CvPortfolioView');
const PublicPortfolioView = lazyNamed(() => import('./views/CvPortfolioView'), 'PublicPortfolioView');
const EmploymentReadinessView = lazyNamed(() => import('./views/EmploymentReadinessView'), 'EmploymentReadinessView');

const MainLayout: React.FC = () => {
  const { user, isAuthenticated, openAuthModal, activeWorkspace, setActiveWorkspace } = useAuth();
  const [currentView, setCurrentView] = useState<string>('overview');
  const [certVerifyCode, setCertVerifyCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('cert');
  });
  const [expVerifyCode, setExpVerifyCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('exp');
  });
  const [portfolioUsername, setPortfolioUsername] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('portfolio');
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [globalSearch, setGlobalSearch] = useState<string>('');

  const showWelcome = isAuthenticated && user?.role === 'student' && user?.is_new_user && !user?.is_onboarded;

  const hasCcRole = Boolean(user?.roles?.includes('content_creator') || user?.role === 'content_creator');

  useEffect(() => {
    if (isAuthenticated && activeWorkspace === 'content_creator' && hasCcRole && !currentView.startsWith('cc-') && currentView !== 'settings') {
      setCurrentView('cc-overview');
    } else if ((!isAuthenticated || !hasCcRole || activeWorkspace !== 'content_creator') && currentView.startsWith('cc-')) {
      setCurrentView('overview');
    } else if (isAuthenticated && user?.role === 'organization' && !currentView.startsWith('org-') && currentView !== 'settings') {
      setCurrentView('org-dashboard');
    } else if (isAuthenticated && user?.role === 'institute' && !currentView.startsWith('inst-') && currentView !== 'settings') {
      setCurrentView('inst-dashboard');
    } else if ((!isAuthenticated || user?.role === 'student') && (currentView.startsWith('org-') || currentView.startsWith('inst-'))) {
      setCurrentView('overview');
    }
  }, [isAuthenticated, user?.role, hasCcRole, activeWorkspace, currentView]);

  const handleSelectOnboardingFeature = (viewKey: string) => {
    setCurrentView(viewKey);
  };

  const handleGlobalSearch = (query: string) => {
    setGlobalSearch(query);
    setCurrentView('careers');
  };

  const renderCurrentView = () => {
    if (showWelcome) {
      return <WelcomeOnboarding onSelectFeature={handleSelectOnboardingFeature} />;
    }

    const authRequiredViews = new Set([
      'skills',
      'my-institutes',
      'micro-internships',
      'cv-portfolio',
      'employment',
    ]);
    if (!isAuthenticated && authRequiredViews.has(currentView)) {
      return (
        <div className="max-w-2xl mx-auto my-12 p-8 bg-white border border-[#E2E0D9] rounded-2xl text-center space-y-4">
          <h2 className="text-xl font-bold text-[#252525]">Sign in to access this SkillGen workspace</h2>
          <p className="text-sm text-[#686761]">
            Your skills, micro-internships, CV builder, portfolio, and personalized career intelligence are private to your account.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              onClick={() => openAuthModal('signin')}
              className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium"
            >
              Sign In
            </button>
            <button
              onClick={() => openAuthModal('signup')}
              className="px-4 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-[#252525] text-sm font-medium"
            >
              Create Free Account
            </button>
          </div>
        </div>
      );
    }

    switch (currentView) {
      case 'overview':
        return <OverviewView onNavigate={setCurrentView} />;
      case 'careers':
        return <CareerGuidanceView initialSearch={globalSearch} />;
      case 'subjects':
        return <SubjectDiscoveryView />;
      case 'learning':
        return <InteractiveLearningView />;
      case 'project-studio':
        return <ProjectStudioView />;
      case 'micro-internships':
        return <MicroInternshipsView />;
      case 'creators-discover':
        return <CreatorDiscoveryView />;
      case 'cc-overview':
      case 'cc-content':
      case 'cc-upload-video':
      case 'cc-courses':
      case 'cc-chapters':
      case 'cc-materials':
      case 'cc-quizzes':
      case 'cc-followers':
      case 'cc-reviews':
      case 'cc-analytics':
      case 'cc-profile':
      case 'cc-notifications':
      case 'cc-settings':
        if (!isAuthenticated || !hasCcRole) {
          return (
            <div className="max-w-2xl mx-auto my-12 p-8 bg-white border border-[#E2E0D9] rounded-2xl text-center space-y-4">
              <h2 className="text-xl font-bold text-[#252525]">Content Creator Access Required</h2>
              <p className="text-sm text-[#686761]">
                Only approved Content Creators can access the Content Creator Dashboard.
              </p>
              <button
                onClick={() => {
                  setActiveWorkspace('student');
                  setCurrentView('creators-discover');
                }}
                className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium"
              >
                Explore Creators & Apply
              </button>
            </div>
          );
        }
        return (
          <CreatorDashboardView
            activeSection={currentView}
            onSwitchToStudent={() => {
              setActiveWorkspace('student');
              setCurrentView('overview');
            }}
          />
        );
      case 'courses':
        return <CertifiedCoursesView />;
      case 'communities':
        return <CommunitiesView />;
      case 'hackathons':
        return <HackathonsView />;
      case 'deployment':
        return <DeploymentView />;
      case 'saved':
        return <SavedItemsView />;
      case 'progress':
        return <ProgressView />;
      case 'skills':
        return <SkillRepositoryView />;
      case 'cv-portfolio':
        return <CvPortfolioView />;
      case 'employment':
        return <EmploymentReadinessView />;
      case 'my-institutes':
        return <StudentInstitutePortalView />;
      case 'settings':
        return <SettingsView />;
      case 'org-dashboard':
      case 'org-assignments':
      case 'org-reviews':
      case 'org-certificates':
        return <OrganizationDashboardView activeSection={currentView} />;
      case 'inst-dashboard':
      case 'inst-programmes':
      case 'inst-attendance':
      case 'inst-assessments':
        return <InstituteDashboardView activeSection={currentView} />;
      case 'admin':
        return <AdminView />;
      default:
        return <OverviewView onNavigate={setCurrentView} />;
    }
  };

  if (portfolioUsername) {
    return (
      <Suspense fallback={<LoadingState />}>
        <PublicPortfolioView
          username={portfolioUsername}
          onClose={() => {
            setPortfolioUsername(null);
            window.history.replaceState({}, '', window.location.pathname);
          }}
        />
      </Suspense>
    );
  }

  if (expVerifyCode) {
    return (
      <Suspense fallback={<LoadingState />}>
        <PublicExperienceVerifyView
          certificateCode={expVerifyCode}
          onClose={() => {
            setExpVerifyCode(null);
            window.history.replaceState({}, '', window.location.pathname);
          }}
        />
      </Suspense>
    );
  }

  if (certVerifyCode) {
    return (
      <Suspense fallback={<LoadingState />}>
        <PublicCertificateVerifyView
          verificationCode={certVerifyCode}
          onClose={() => {
            setCertVerifyCode(null);
            window.history.replaceState({}, '', window.location.pathname);
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F3EE] text-[#252525] flex flex-col font-sans">
      <Navbar
        currentView={currentView}
        onNavigate={setCurrentView}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        isSidebarOpen={isSidebarOpen}
        onGlobalSearch={handleGlobalSearch}
      />

      <div className="flex-1 flex">
        {!showWelcome && (
          <Sidebar
            currentView={currentView}
            onNavigate={setCurrentView}
            isOpen={isSidebarOpen}
            onClose={() => setIsSidebarOpen(false)}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          />
        )}

        <main className="flex-1 min-w-0 overflow-x-hidden min-h-[calc(100vh-56px)]">
          <Suspense fallback={<LoadingState />}>
            {renderCurrentView()}
          </Suspense>
        </main>
      </div>

      <SignInModal />
      <SignUpModal />
      <OtpVerificationModal />
      <ForgotPasswordModal />
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <MainLayout />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
