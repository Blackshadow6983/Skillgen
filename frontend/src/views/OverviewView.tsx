import React, { useEffect, useState } from 'react';
import {
  Compass,
  Layers,
  GraduationCap,
  Users,
  Trophy,
  Rocket,
  ArrowRight,
  Bookmark,
  Star,
  Shield,
  Calendar,
  MapPin,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { ProgressBar } from '../components/common/ProgressBar';
import { EmptyState } from '../components/common/EmptyState';
import { LoadingState } from '../components/common/LoadingState';
import { CourseCard } from '../components/common/CourseCard';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { DashboardOverview } from '../types';

interface OverviewViewProps {
  onNavigate: (view: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onNavigate }) => {
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [savedCoursesCount, setSavedCoursesCount] = useState<number>(0);
  const [publicCourses, setPublicCourses] = useState<any[]>([]);
  const [publicHackathons, setPublicHackathons] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchOverview = async () => {
      try {
        if (isAuthenticated) {
          const [res, savedRes] = await Promise.all([
            api.getDashboardOverview(),
            api.getSavedCourses().catch(() => []),
          ]);
          if (isMounted) {
            setData(res);
            setSavedCoursesCount(Array.isArray(savedRes) ? savedRes.length : 0);
          }
        } else {
          const [coursesRes, hackathonsRes] = await Promise.all([
            api.listCourses({ limit: 4 }).catch(() => []),
            api.listHackathons().catch(() => []),
          ]);
          if (isMounted) {
            setPublicCourses(Array.isArray(coursesRes) ? coursesRes.slice(0, 4) : []);
            setPublicHackathons(Array.isArray(hackathonsRes) ? hackathonsRes.slice(0, 3) : []);
          }
        }
      } catch (err) {
        console.error('Failed to load dashboard overview', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchOverview();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  if (isLoading) {
    return <LoadingState rows={4} />;
  }

  const studentName = user?.profile?.full_name || 'Student';
  const completion = data?.profile_completion || 0;
  const recommendedCareers = data?.recommended_careers || [];
  const recommendedCourses =
    data?.recommended_courses && data.recommended_courses.length > 0
      ? data.recommended_courses
      : publicCourses;
  const upcomingHackathons =
    data?.upcoming_hackathons && data.upcoming_hackathons.length > 0
      ? data.upcoming_hackathons
      : publicHackathons;

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto p-4 sm:p-8 animate-fade-in">
      {/* 1. Hero Section */}
      <section className="bg-[#FFFFFF] border border-[#E2E0D9] rounded-2xl p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#EEECE6] border border-[#E2E0D9] text-[11px] font-medium text-[#686761]">
              <span>{isAuthenticated ? `Welcome back, ${studentName}` : 'SkillGen Career & Learning Platform'}</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-bold text-[#252525] tracking-tight leading-[1.15]">
              Discover Your Potential. Build Your Future.
            </h1>

            <p className="text-sm sm:text-base text-[#686761] leading-relaxed">
              Explore careers, discover your interests, develop valuable skills and connect with opportunities that shape your future.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {!isAuthenticated ? (
                <>
                  <Button variant="primary" size="md" onClick={() => openAuthModal('signin')}>
                    Sign In
                  </Button>
                  <Button variant="secondary" size="md" onClick={() => openAuthModal('signup')}>
                    Create Free Account
                  </Button>
                  <Button
                    variant="outline"
                    size="md"
                    onClick={() => onNavigate('careers')}
                    icon={<Compass className="w-4 h-4" />}
                  >
                    Explore Careers
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => onNavigate('careers')}
                    icon={<Compass className="w-4 h-4" />}
                  >
                    Explore Careers
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => onNavigate('subjects')}
                    icon={<Layers className="w-4 h-4" />}
                  >
                    Rate Your Subjects
                  </Button>
                  <Button variant="outline" size="md" onClick={() => onNavigate('courses')}>
                    Browse Courses
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Right Summary Panel */}
          <div className="bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-5 w-full lg:w-80 shrink-0 space-y-4">
            {isAuthenticated ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#252525]">Profile Readiness</span>
                  <Badge variant="muted">{user?.profile?.reputation_level || 'Newcomer'}</Badge>
                </div>
                <ProgressBar value={completion} showPercentage size="md" />
                <p className="text-xs text-[#92918A] leading-relaxed">
                  Complete your career assessment and rate your favourite academic subjects to unlock tailored recommendations.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full justify-between"
                  onClick={() => onNavigate('settings')}
                >
                  <span>Manage Profile</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#252525]">
                  <Shield className="w-4 h-4 text-[#686761]" />
                  <span>Implemented Security</span>
                </div>
                <ul className="space-y-2.5 text-xs text-[#686761]">
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-white mt-1.5 shrink-0" />
                    <span>AES-256-GCM encryption for stored profile PII fields</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-white mt-1.5 shrink-0" />
                    <span>JWT-authenticated API routes &amp; owner-scoped data access</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-white mt-1.5 shrink-0" />
                    <span>Explore 60 careers and subject discovery before signing up</span>
                  </li>
                </ul>
              </>
            )}
          </div>
        </div>
      </section>

      {/* 2. Statistics Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Reputation Level',
            value: isAuthenticated ? user?.profile?.reputation_level || 'Newcomer' : 'Guest Mode',
            sub: isAuthenticated ? `${user?.profile?.reputation_points || 10} points earned` : 'Sign in to earn points',
            icon: <Star className="w-4 h-4 text-[#252525]" />,
            view: 'progress',
          },
          {
            label: 'Saved Courses',
            value: isAuthenticated ? String(savedCoursesCount) : '0',
            sub: 'Bookmarked learning tracks',
            icon: <Bookmark className="w-4 h-4 text-[#252525]" />,
            view: 'saved',
          },
          {
            label: 'Communities Joined',
            value: isAuthenticated ? String(data?.joined_communities?.length ?? 0) : '0',
            sub: 'Active peer channels',
            icon: <Users className="w-4 h-4 text-[#252525]" />,
            view: 'communities',
          },
          {
            label: 'Active Deployments',
            value: isAuthenticated ? String(data?.active_deployments?.length ?? 0) : '0',
            sub: 'Live student projects',
            icon: <Rocket className="w-4 h-4 text-[#252525]" />,
            view: 'deployment',
          },
        ].map((stat, idx) => (
          <Card
            key={idx}
            hover
            onClick={() => onNavigate(stat.view)}
            className="cursor-pointer flex flex-col justify-between gap-3 p-5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#686761]">{stat.label}</span>
              <div className="w-8 h-8 rounded-lg bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center">
                {stat.icon}
              </div>
            </div>
            <div>
              <div className="text-xl font-bold text-[#252525] tracking-tight">{stat.value}</div>
              <div className="text-[11px] text-[#92918A] mt-0.5">{stat.sub}</div>
            </div>
          </Card>
        ))}
      </section>

      {/* 3. Recommended Careers & Upcoming Hackathons */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recommended Careers (2 cols) */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#252525] tracking-tight">Recommended Careers</h2>
              <p className="text-xs text-[#92918A]">Personalized matches based on your career assessment</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('careers')}>
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {recommendedCareers.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {recommendedCareers.slice(0, 4).map((rec: any, idx: number) => (
                <Card key={rec.id || idx} hover className="flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="solid" className="tabular-nums">
                        {rec.match_percentage}% Match
                      </Badge>
                      <span className="text-[11px] text-[#92918A]">
                        {rec.career?.category_name || rec.category || 'Career'}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[#252525]">
                      {rec.career?.title || rec.title}
                    </h3>
                    <p className="text-xs text-[#686761] line-clamp-2 leading-relaxed">
                      {rec.why_matched || rec.career?.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[#E2E0D9]">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => onNavigate('careers')}
                    >
                      <span>Explore</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Compass className="w-5 h-5" />}
              title="No Career Assessment Completed Yet"
              description="Complete the 10-question Career Assessment to receive ranked career recommendations with match percentages and personalized explanations."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <Button variant="primary" size="sm" onClick={() => onNavigate('careers')}>
                    Start Assessment
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onNavigate('careers')}>
                    Browse 60 Careers
                  </Button>
                </div>
              }
            />
          )}
        </div>

        {/* Upcoming Hackathons (1 col) */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#252525] tracking-tight">Upcoming Hackathons</h2>
              <p className="text-xs text-[#92918A]">Compete and build real projects</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('hackathons')}>
              All <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          <div className="flex flex-col gap-3">
            {upcomingHackathons.length > 0 ? (
              upcomingHackathons.slice(0, 3).map((hack: any, idx: number) => (
                <Card
                  key={hack.id || idx}
                  hover
                  onClick={() => onNavigate('hackathons')}
                  className="p-4 cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline">{hack.mode || 'Online'}</Badge>
                    <Trophy className="w-3.5 h-3.5 text-[#92918A]" />
                  </div>
                  <h3 className="text-sm font-semibold text-[#252525] line-clamp-1">{hack.title}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#92918A]">
                    {(hack.registration_deadline || hack.deadline) && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {hack.registration_deadline || hack.deadline}
                      </span>
                    )}
                    {hack.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {hack.location}
                      </span>
                    )}
                  </div>
                </Card>
              ))
            ) : (
              <EmptyState
                icon={<Trophy className="w-5 h-5" />}
                title="No Upcoming Hackathons"
                description="Check the Hackathons page for newly announced events."
              />
            )}
          </div>
        </div>
      </section>

      {/* 4. Recommended Courses */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#252525] tracking-tight">Recommended Courses</h2>
            <p className="text-xs text-[#92918A]">Verified certifications and structured skill-building tracks</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('courses')}>
            Explore Courses <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        {recommendedCourses.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recommendedCourses.slice(0, 4).map((course: any, idx: number) => (
              <CourseCard
                key={course.id || idx}
                title={course.title}
                provider={
                  course.provider_name ||
                  (typeof course.provider === 'object' ? course.provider?.name : course.provider) ||
                  'SkillGen'
                }
                difficulty={course.difficulty || 'Beginner'}
                duration={course.duration}
                isFree={course.is_free ?? true}
                certificateAvailable={course.certificate_available ?? true}
                description={course.description}
                onExplore={() => onNavigate('courses')}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<GraduationCap className="w-5 h-5" />}
            title="Explore Certified Courses"
            description="Browse courses from top providers to build job-ready skills."
            action={
              <Button variant="primary" size="sm" onClick={() => onNavigate('courses')}>
                Browse Courses
              </Button>
            }
          />
        )}
      </section>

      {/* 5. Subject Discovery Banner */}
      <section className="bg-[#FFFFFF] border border-[#E2E0D9] rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#686761]">
            <Layers className="w-4 h-4 text-[#252525]" />
            <span>Subject-to-Career Mapping</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#252525] tracking-tight">
            Discover Careers Through Your Favourite Subjects.
          </h2>
          <p className="text-sm text-[#686761] leading-relaxed">
            Explore how your academic interests can connect you with exciting career opportunities.
          </p>
        </div>
        <div className="shrink-0">
          <Button
            variant="primary"
            size="lg"
            onClick={() => onNavigate('subjects')}
            icon={<ArrowRight className="w-4 h-4" />}
          >
            Rate Your Subjects
          </Button>
        </div>
      </section>
    </div>
  );
};
