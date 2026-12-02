import React, { useState, useEffect } from 'react';
import { Bookmark, Compass, GraduationCap, ExternalLink, Trash2, Lock, ShieldCheck } from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Skeleton } from '../components/common/Skeleton';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { Course, CareerRecommendation } from '../types';

export const SavedItemsView: React.FC = () => {
  const { success, warning } = useToast();
  const { isAuthenticated, openAuthModal } = useAuth();

  const [savedCourses, setSavedCourses] = useState<Course[]>([]);
  const [savedCareers, setSavedCareers] = useState<CareerRecommendation[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadSaved = async () => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [crs, cars] = await Promise.all([
        api.getSavedCourses().catch(() => []),
        api.getMyCareerRecommendations().then((list) => list.filter((r) => r.saved)).catch(() => []),
      ]);
      setSavedCourses(crs);
      setSavedCareers(cars);
    } catch (err) {
      console.error('Failed to load saved items', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSaved();
  }, [isAuthenticated]);

  const handleRemoveCourse = async (courseId: string) => {
    try {
      await api.toggleSaveCourse(courseId);
      setSavedCourses((prev) => prev.filter((c) => c.id !== courseId));
      success('Course Removed', 'Removed from your saved items.');
    } catch (err: any) {
      warning('Remove Failed', err.message);
    }
  };

  const handleRemoveCareer = async (careerId: string) => {
    try {
      await api.toggleSaveCareer(careerId);
      setSavedCareers((prev) => prev.filter((r) => r.career.id !== careerId));
      success('Career Removed', 'Removed from your saved bookmarks.');
    } catch (err: any) {
      warning('Remove Failed', err.message);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-8">
        <Skeleton variant="rectangular" height={120} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Skeleton variant="rectangular" height={250} />
          <Skeleton variant="rectangular" height={250} />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] max-w-lg mx-auto p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#EEECE6] border border-brand-500/20 flex items-center justify-center text-[#252525] mb-5 shadow-lg shadow-brand-500/10">
          <Lock className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Protected Personal Bookmarks</h2>
        <p className="text-sm text-[var(--text-secondary)] mb-6 leading-relaxed">
          Your saved career pathways and courses are end-to-end protected and tied exclusively to your authenticated account. No other user can access your bookmarks.
        </p>
        <div className="flex gap-3">
          <Button variant="primary" size="md" onClick={() => openAuthModal('signin')} icon={<ShieldCheck className="w-4 h-4" />}>
            Sign In to View Saved Items
          </Button>
          <Button variant="outline" size="md" onClick={() => openAuthModal('signup')}>
            Create Account
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto p-4 sm:p-8">
      {/* Header */}
      <div className="border-b border-dark-border pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-cyan/10 border border-brand-cyan/30 text-[#252525] text-xs font-semibold mb-2">
          <Bookmark className="w-3.5 h-3.5 text-[#252525]" />
          <span>Personal Bookmarks</span>
        </div>
        <h1 className="font-serif-editorial text-2xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Saved Careers & Courses
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
          Quickly access your bookmarked career roadmaps and certified external educational programs.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        {/* Saved Careers */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#252525]" />
            <h3 className="text-base font-bold text-[var(--text-primary)]">Saved Careers ({savedCareers.length})</h3>
          </div>

          {savedCareers.length > 0 ? (
            savedCareers.map((rec) => (
              <Card key={rec.id} hover className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-[var(--text-primary)] text-base">{rec.career.title}</span>
                      <Badge variant="cyan">{rec.match_percentage}%</Badge>
                    </div>
                    <span className="text-xs text-[#252525]">{rec.career.category_name}</span>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-1.5">{rec.career.description}</p>
                  </div>
                  <button
                    onClick={() => handleRemoveCareer(rec.career.id)}
                    className="p-2 rounded-xl bg-dark-surface border border-dark-border text-[var(--text-secondary)] hover:text-[#686761] hover:border-rose-500/50 transition-all shrink-0"
                    title="Remove from saved"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-2 border-t border-dark-border">
                  <span>Demand: <strong className="text-[#252525]">{rec.career.demand_level}</strong></span>
                  <span>Avg Salary: <strong className="text-[var(--text-primary)]">{rec.career.average_salary}</strong></span>
                </div>
              </Card>
            ))
          ) : (
            <Card className="text-center py-12">
              <Compass className="w-10 h-10 text-slate-600 mx-auto mb-2" />
              <div className="text-sm font-semibold text-[var(--text-secondary)]">No Careers Saved</div>
              <p className="text-xs text-[var(--text-muted)] mt-1">Explore Career Guidance to bookmark roles.</p>
            </Card>
          )}
        </div>

        {/* Saved Courses */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-[#252525]" />
            <h3 className="text-base font-bold text-[var(--text-primary)]">Saved Courses ({savedCourses.length})</h3>
          </div>

          {savedCourses.length > 0 ? (
            savedCourses.map((crs) => (
              <Card key={crs.id} hover className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-[#252525]">{crs.provider.name}</span>
                    <h4 className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{crs.title}</h4>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-1">{crs.description}</p>
                  </div>
                  <button
                    onClick={() => handleRemoveCourse(crs.id)}
                    className="p-2 rounded-xl bg-dark-surface border border-dark-border text-[var(--text-secondary)] hover:text-[#686761] hover:border-rose-500/50 transition-all shrink-0"
                    title="Remove from saved"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-dark-border text-xs">
                  <span className="text-[#252525] font-semibold">{crs.price_info}</span>
                  <a
                    href={crs.official_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#252525] hover:underline inline-flex items-center gap-1 font-semibold"
                  >
                    Official Course Link <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </Card>
            ))
          ) : (
            <Card className="text-center py-12">
              <GraduationCap className="w-10 h-10 text-slate-600 mx-auto mb-2" />
              <div className="text-sm font-semibold text-[var(--text-secondary)]">No Courses Saved</div>
              <p className="text-xs text-[var(--text-muted)] mt-1">Explore Certified Courses to save educational tracks.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
