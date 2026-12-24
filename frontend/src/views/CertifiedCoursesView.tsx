import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  Search,
  ExternalLink,
  Bookmark,
  CheckCircle2,
  Filter,
  DollarSign,
  Award,
  Clock,
  Sparkles
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Skeleton } from '../components/common/Skeleton';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { Course, CourseProvider } from '../types';

export const CertifiedCoursesView: React.FC = () => {
  const { success, warning } = useToast();

  const [courses, setCourses] = useState<Course[]>([]);
  const [providers, setProviders] = useState<CourseProvider[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [freeOnly, setFreeOnly] = useState<boolean>(false);
  const [certOnly, setCertOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchCourses = async () => {
    setIsLoading(true);
    try {
      const params: Record<string, any> = {};
      if (selectedProviderId) params.provider_id = selectedProviderId;
      if (difficultyFilter) params.difficulty = difficultyFilter;
      if (typeFilter) params.course_type = typeFilter;
      if (freeOnly) params.is_free = true;
      if (certOnly) params.certificate_available = true;
      if (searchQuery) params.search = searchQuery;

      const data = await api.listCourses(params);
      setCourses(data);
    } catch (err) {
      console.error('Failed to list courses', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const loadProviders = async () => {
      try {
        const provs = await api.getCourseProviders();
        setProviders(provs);
      } catch (err) {
        console.error('Failed to load course providers', err);
      }
    };
    loadProviders();
  }, []);

  useEffect(() => {
    fetchCourses();
  }, [selectedProviderId, difficultyFilter, typeFilter, freeOnly, certOnly]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCourses();
  };

  const handleToggleSave = async (courseId: string) => {
    try {
      const res = await api.toggleSaveCourse(courseId);
      setCourses((prev) =>
        prev.map((c) =>
          c.id === courseId
            ? { ...c, is_saved: res.saved, user_status: res.saved ? c.user_status || 'saved' : null }
            : c
        )
      );
      success(res.saved ? 'Course Saved' : 'Removed from Saved', res.message);
    } catch (err: any) {
      warning('Save Error', err.message);
    }
  };

  const handleSetCourseStatus = async (courseId: string, status: 'started' | 'completed') => {
    try {
      const res = await api.updateCourseStatus(courseId, status);
      setCourses((prev) =>
        prev.map((c) =>
          c.id === courseId
            ? { ...c, is_saved: true, user_status: res.status, started_at: res.started_at, completed_at: res.completed_at }
            : c
        )
      );
      success(
        status === 'completed' ? 'Course Marked Completed' : 'Course Marked Started',
        'Your curated course progress has been updated.'
      );
    } catch (err: any) {
      warning('Progress Update Failed', err.message);
    }
  };

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto p-4 sm:p-8">
      {/* Header */}
      <div className="border-b border-dark-border pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEECE6] border border-[#E2E0D9] text-[#252525] text-xs font-semibold mb-2">
          <GraduationCap className="w-3.5 h-3.5 text-[#252525]" />
          <span>External Certified Education</span>
        </div>
        <h1 className="font-serif-editorial text-2xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Certified Course Discovery
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
          Explore legitimate certified programs from Coursera, edX, NPTEL, Cisco, AWS Skill Builder, Microsoft Learn, and Google Cloud Skills Boost.
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-4 bg-dark-card border border-dark-border rounded-2xl p-5 shadow-xl">
        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="flex gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-3.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by skill, technology, career, or subject (e.g. AWS, Python, Networking, Cloud)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-dark-surface border border-dark-border rounded-xl pl-10 pr-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500/30"
            />
          </div>
          <Button type="submit" variant="primary" size="md">
            Search
          </Button>
        </form>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-dark-border text-xs">
          {/* Provider Select */}
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-secondary)] font-semibold">Provider:</span>
            <select
              value={selectedProviderId}
              onChange={(e) => setSelectedProviderId(e.target.value)}
              className="bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-[var(--text-primary)] outline-none focus:border-brand-500"
            >
              <option value="">All Providers</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Difficulty */}
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-secondary)] font-semibold">Difficulty:</span>
            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-[var(--text-primary)] outline-none focus:border-brand-500"
            >
              <option value="">All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>

          {/* Course Type */}
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-secondary)] font-semibold">Type:</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-[var(--text-primary)] outline-none focus:border-brand-500"
            >
              <option value="">All Types</option>
              <option value="Self-Paced">Self-Paced</option>
              <option value="University">University Program</option>
              <option value="Industry Certification">Industry Certification</option>
            </select>
          </div>

          {/* Checkboxes */}
          <button
            type="button"
            onClick={() => setFreeOnly(!freeOnly)}
            className={`px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 font-medium ${
              freeOnly
                ? 'bg-[#EEECE6] border-emerald-500 text-[#252525]'
                : 'bg-dark-surface border-dark-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {freeOnly && <CheckCircle2 className="w-3.5 h-3.5" />}
            Free Only
          </button>

          <button
            type="button"
            onClick={() => setCertOnly(!certOnly)}
            className={`px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 font-medium ${
              certOnly
                ? 'bg-[#252525] border-[#252525] text-[#FFFFFF]'
                : 'bg-dark-surface border-dark-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {certOnly && <CheckCircle2 className="w-3.5 h-3.5" />}
            Certificate Available
          </button>
        </div>
      </div>

      {/* Courses Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Skeleton variant="rectangular" height={280} />
          <Skeleton variant="rectangular" height={280} />
          <Skeleton variant="rectangular" height={280} />
        </div>
      ) : courses.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map((course) => (
            <Card key={course.id} hover className="flex flex-col justify-between">
              <div>
                {/* Provider and Save Icon */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#252525] px-2.5 py-1 rounded-md bg-dark-surface border border-dark-border">
                      {course.provider.name}
                    </span>
                    <Badge
                      variant={
                        course.difficulty === 'Beginner'
                          ? 'emerald'
                          : course.difficulty === 'Intermediate'
                          ? 'amber'
                          : 'rose'
                      }
                    >
                      {course.difficulty}
                    </Badge>
                  </div>
                  <button
                    onClick={() => handleToggleSave(course.id)}
                    className={`p-1.5 rounded-lg border transition-all ${
                      course.is_saved
                        ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]'
                        : 'bg-dark-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-dark-border'
                    }`}
                    aria-label="Save Course"
                  >
                    <Bookmark className={`w-4 h-4 ${course.is_saved ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <h3 className="text-base font-bold text-[var(--text-primary)] mb-2 line-clamp-2 leading-snug">
                  {course.title}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] line-clamp-3 leading-relaxed mb-4">
                  {course.description}
                </p>

                {/* Skills Covered */}
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {course.skills.slice(0, 3).map((sk, i) => (
                    <span
                      key={i}
                      className="text-[10px] px-2 py-0.5 rounded bg-dark-surface border border-dark-border text-[var(--text-secondary)] font-medium"
                    >
                      {sk}
                    </span>
                  ))}
                </div>

                {/* Duration, Pricing & Last Verified Date */}
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-3 border-t border-dark-border mb-2">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    {course.duration}
                  </span>
                  <span className={course.is_free ? 'text-[#252525] font-semibold' : 'text-[var(--text-secondary)]'}>
                    {course.price_info}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#686761] mb-3">
                  <span>
                    Verified:{' '}
                    {course.last_verified_at
                      ? new Date(course.last_verified_at).toLocaleDateString()
                      : 'Verified'}
                  </span>
                  {course.user_status && (
                    <Badge variant={course.user_status === 'completed' ? 'solid' : 'outline'}>
                      {course.user_status === 'completed'
                        ? 'Completed'
                        : course.user_status === 'started'
                        ? 'Started'
                        : 'Saved'}
                    </Badge>
                  )}
                </div>

                {/* Progress Status Controls */}
                <div className="flex items-center gap-1.5 mb-3">
                  <button
                    type="button"
                    onClick={() => handleSetCourseStatus(course.id, 'started')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-all ${
                      course.user_status === 'started'
                        ? 'bg-[#252525] text-white border-[#252525]'
                        : 'bg-[#FAF9F6] text-[#686761] border-[#E2E0D9] hover:text-[#252525]'
                    }`}
                  >
                    Mark Started
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetCourseStatus(course.id, 'completed')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-all ${
                      course.user_status === 'completed'
                        ? 'bg-[#252525] text-white border-[#252525]'
                        : 'bg-[#FAF9F6] text-[#686761] border-[#E2E0D9] hover:text-[#252525]'
                    }`}
                  >
                    Mark Completed
                  </button>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-3 border-t border-dark-border">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedCourse(course)}
                  className="flex-1 text-xs"
                >
                  View Details
                </Button>
                <a
                  href={course.official_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#252525] hover:bg-[#3A3936] text-[#FFFFFF] transition-all"
                >
                  Visit Official Website <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="text-center py-16 flex flex-col items-center">
          <GraduationCap className="w-12 h-12 text-slate-600 mb-3" />
          <h3 className="text-base font-bold text-[var(--text-primary)]">No Courses Match Filters</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm">
            Try resetting your search query or adjusting your provider and difficulty filters.
          </p>
        </Card>
      )}

      {/* Course Detail Modal */}
      {selectedCourse && (
        <Modal
          isOpen={!!selectedCourse}
          onClose={() => setSelectedCourse(null)}
          title={selectedCourse.title}
          description={`Verified program offered by ${selectedCourse.provider.name}.`}
          maxWidth="lg"
        >
          <div className="flex flex-col gap-4 text-xs">
            <p className="text-[var(--text-secondary)] leading-relaxed">{selectedCourse.description}</p>

            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-dark-surface border border-dark-border">
              <div>
                <span className="text-[var(--text-muted)] block text-[10px] uppercase font-semibold">Duration</span>
                <span className="font-bold text-[var(--text-primary)]">{selectedCourse.duration}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block text-[10px] uppercase font-semibold">Level</span>
                <span className="font-bold text-[var(--text-primary)]">{selectedCourse.difficulty}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block text-[10px] uppercase font-semibold">Pricing</span>
                <span className="font-bold text-[#252525]">{selectedCourse.price_info}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block text-[10px] uppercase font-semibold">Certificate</span>
                <span className="font-bold text-[#252525]">
                  {selectedCourse.certificate_available ? 'Verified Certificate' : 'Audit Only'}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block text-[10px] uppercase font-semibold">Last Verified</span>
                <span className="font-bold text-[#252525]">
                  {selectedCourse.last_verified_at
                    ? new Date(selectedCourse.last_verified_at).toLocaleDateString()
                    : 'Verified'}
                </span>
              </div>
            </div>

            <div>
              <span className="text-[var(--text-secondary)] font-semibold block mb-1.5 uppercase text-[10px]">
                Skills & Technologies Taught
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedCourse.skills.map((s, i) => (
                  <span key={i} className="px-2 py-0.5 rounded bg-dark-surface border border-dark-border text-[var(--text-primary)]">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-dark-border flex items-center justify-end gap-3 mt-2">
              <Button variant="secondary" size="md" onClick={() => setSelectedCourse(null)}>
                Close
              </Button>
              <a
                href={selectedCourse.official_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#252525] hover:bg-[#3A3936] text-[#FFFFFF] transition-all"
              >
                Enroll on Official Platform <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
