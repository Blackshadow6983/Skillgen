import React, { useState, useEffect, useCallback } from 'react';
import {
  Compass,
  CheckCircle2,
  Bookmark,
  ArrowRight,
  ArrowLeft,
  DollarSign,
  TrendingUp,
  GitBranch,
  ShieldAlert,
  Info,
  Scale,
  Search,
  ExternalLink,
  Briefcase,
  Award,
  GraduationCap,
  Check,
  Sparkles,
  RotateCcw,
  AlertTriangle,
  FileText,
  Clock,
  Layers,
  Cpu,
  Stethoscope,
  Building,
  ShieldCheck,
  Landmark,
  Palette,
  School
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Skeleton } from '../components/common/Skeleton';
import { ProgressBar } from '../components/common/ProgressBar';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { Career, AssessmentQuestion, CareerRecommendation, CareerCategory } from '../types';

// Category icon helper (strictly monochrome)
const getCategoryIcon = (categoryName: string) => {
  const lower = categoryName.toLowerCase();
  if (lower.includes('engineering') || lower.includes('technology')) return <Cpu className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('medical') || lower.includes('healthcare')) return <Stethoscope className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('law') && !lower.includes('police')) return <Scale className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('management') || lower.includes('business')) return <TrendingUp className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('administrative') || lower.includes('government admin')) return <Landmark className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('police') || lower.includes('enforcement')) return <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('defence')) return <Award className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('banking') || lower.includes('finance')) return <DollarSign className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('public sector') || lower.includes('psu')) return <Building className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('education') || lower.includes('research')) return <School className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  if (lower.includes('creative') || lower.includes('media')) return <Palette className="w-3.5 h-3.5 text-[var(--text-primary)]" />;
  return <Briefcase className="w-3.5 h-3.5 text-[var(--text-secondary)]" />;
};

interface CareerGuidanceViewProps {
  initialSearch?: string;
}

export const CareerGuidanceView: React.FC<CareerGuidanceViewProps> = ({ initialSearch = '' }) => {
  const { success, warning } = useToast();

  const [mode, setMode] = useState<'recommendations' | 'quiz' | 'explore'>('explore');
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [currentQIndex, setCurrentQIndex] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('skillgen_assessment_draft');
      if (saved) return JSON.parse(saved).currentQIndex || 0;
    } catch {}
    return 0;
  });
  const [answers, setAnswers] = useState<Record<string, any>>(() => {
    try {
      const saved = localStorage.getItem('skillgen_assessment_draft');
      if (saved) return JSON.parse(saved).answers || {};
    } catch {}
    return {};
  });
  const [recommendations, setRecommendations] = useState<CareerRecommendation[]>([]);
  const [allCareers, setAllCareers] = useState<Career[]>([]);
  const [allCourses, setAllCourses] = useState<any[]>([]);
  const [categories, setCategories] = useState<CareerCategory[]>([]);
  const [savedCareerIds, setSavedCareerIds] = useState<Set<string>>(new Set());
  const [exploreGroupFilter, setExploreGroupFilter] = useState<'all' | 'after_10th' | 'after_12th' | 'engineering'>('all');

  // Filter States
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedSector, setSelectedSector] = useState<string>('all');
  const [selectedWorkType, setSelectedWorkType] = useState<string>('all');
  const [selectedEducation, setSelectedEducation] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('relevance');
  const [onlySaved, setOnlySaved] = useState(false);

  // Modals & Tabs
  const [selectedCareer, setSelectedCareer] = useState<Career | null>(null);
  const [profileTab, setProfileTab] = useState<'overview' | 'eligibility' | 'roadmap' | 'advantages'>('overview');
  const [_isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [compareList, setCompareList] = useState<Career[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Synopsis P1: 3-Group Flow, RIASEC Breakdown & Timed Aptitude / Skill Quizzes
  const [quizPhase, setQuizPhase] = useState<'group' | 'riasec' | 'skill_quiz'>('group');
  const [studentGroup, setStudentGroup] = useState<'after_10th' | 'after_12th' | 'engineering'>('after_12th');
  const [streamOrBranch, setStreamOrBranch] = useState<string>('Science (PCM)');
  const [yearOfStudy, setYearOfStudy] = useState<string>('2nd Year');
  const [selectedSkillTrack, setSelectedSkillTrack] = useState<string>('web_fullstack');
  const [guidanceTracks, setGuidanceTracks] = useState<any[]>([]);
  const [guidanceQuestions, setGuidanceQuestions] = useState<any[]>([]);
  const [skillAnswers, setSkillAnswers] = useState<Record<string, number>>({});
  const [quizTimeLeft, setQuizTimeLeft] = useState<number>(360);
  const [quizResult, setQuizResult] = useState<any | null>(null);
  const [riasecScores, setRiasecScores] = useState<Record<string, number> | null>(null);
  const [weightsUsed, setWeightsUsed] = useState<any | null>(null);

  // Load initial data
  useEffect(() => {
    let isMounted = true;
    const loadInitialData = async () => {
      try {
        const [qRes, recRes, catRes, savedRes, careersRes, coursesRes, quizRes] = await Promise.all([
          api.getAssessmentQuestions().catch(() => []),
          api.getMyCareerRecommendations().catch(() => []),
          api.getCategories().catch(() => []),
          api.getMySavedCareers().catch(() => []),
          api.listCareers().catch(() => []),
          api.listCourses().catch(() => []),
          api.getGuidanceQuizzes().catch(() => ({ tracks: [], questions: [] })),
        ]);

        if (!isMounted) return;

        setQuestions(qRes);
        setRecommendations(recRes);
        setCategories(catRes);
        setAllCareers(careersRes);
        setAllCourses(coursesRes);
        setGuidanceTracks(quizRes?.tracks || []);
        setGuidanceQuestions(quizRes?.questions || []);

        const savedSet = new Set<string>(savedRes.map((c: any) => c.id));
        setSavedCareerIds(savedSet);

        if (recRes.length > 0) {
          setMode('recommendations');
        } else {
          setMode('explore');
        }
      } catch (err) {
        console.error('Failed to load career guidance data', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadInitialData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Filter fetcher
  const fetchFilteredCareers = useCallback(async () => {
    try {
      const params: any = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (selectedCategoryId !== 'all') params.category_id = selectedCategoryId;
      if (selectedSector !== 'all') params.sector = selectedSector;
      if (selectedWorkType !== 'all') params.work_type = selectedWorkType;
      if (selectedEducation !== 'all') params.education_level = selectedEducation;
      if (sortBy !== 'relevance') params.sort_by = sortBy;

      const res = await api.listCareers(params);
      setAllCareers(res);
    } catch (err) {
      console.error('Failed to filter careers', err);
    }
  }, [searchQuery, selectedCategoryId, selectedSector, selectedWorkType, selectedEducation, sortBy]);

  useEffect(() => {
    if (!isLoading) {
      const timer = setTimeout(() => {
        fetchFilteredCareers();
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [searchQuery, selectedCategoryId, selectedSector, selectedWorkType, selectedEducation, sortBy, fetchFilteredCareers, isLoading]);

  useEffect(() => {
    if (initialSearch) {
      setSearchQuery(initialSearch);
      setMode('explore');
    }
  }, [initialSearch]);

  const handleOptionSelect = (qId: string, optionIndex: number) => {
    setAnswers((prev) => ({ ...prev, [qId]: optionIndex }));
  };

  const handleNextQuestion = () => {
    if (currentQIndex < questions.length - 1) {
      setCurrentQIndex((prev) => prev + 1);
    }
  };

  const handlePrevQuestion = () => {
    if (currentQIndex > 0) {
      setCurrentQIndex((prev) => prev - 1);
    }
  };

  useEffect(() => {
    if (mode !== 'quiz' || quizPhase !== 'skill_quiz' || quizResult || quizTimeLeft <= 0) return;
    const t = setInterval(() => {
      setQuizTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [mode, quizPhase, quizResult, quizTimeLeft]);

  const activeTrackKey = studentGroup === 'engineering' ? selectedSkillTrack : 'school_aptitude';
  const activeQuizQuestions = guidanceQuestions.filter((q) => q.track === activeTrackKey);

  const handleSubmitSkillQuizOnly = async () => {
    setIsSubmitting(true);
    try {
      const timeTaken = Math.max(0, 360 - quizTimeLeft);
      const res = await api.submitGuidanceQuiz({
        student_group: studentGroup,
        track: activeTrackKey,
        answers: skillAnswers,
        time_taken_seconds: timeTaken,
      });
      setQuizResult(res);
      if (res.placed_level) {
        try {
          localStorage.setItem('skillgen_last_skill_level', res.placed_level);
        } catch {}
      }
      success(
        'Skill & Aptitude Check Scored',
        `Score: ${res.score_percentage}%${res.placed_level ? ` • Placed Level: ${res.placed_level}` : ''}`
      );
    } catch (err: any) {
      warning('Quiz Submission Error', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitQuiz = async (overrideSkillRes?: any) => {
    if (Object.keys(answers).length < questions.length) {
      warning('Questions Remaining', 'Please answer all RIASEC interest questions before submitting.');
      return;
    }
    const finalQuizRes = overrideSkillRes ?? quizResult;
    setIsSubmitting(true);
    try {
      const res = await api.submitAssessment({
        responses: answers,
        student_group: studentGroup,
        stream_or_branch: streamOrBranch,
        year_of_study: studentGroup === 'engineering' ? yearOfStudy : null,
        aptitude_score:
          studentGroup !== 'engineering' && finalQuizRes ? finalQuizRes.score_percentage : null,
        skill_track:
          studentGroup === 'engineering' && finalQuizRes ? finalQuizRes.track : null,
        skill_quiz_score:
          studentGroup === 'engineering' && finalQuizRes ? finalQuizRes.score_percentage : null,
        skill_level:
          studentGroup === 'engineering' && finalQuizRes?.placed_level
            ? finalQuizRes.placed_level
            : null,
      });
      localStorage.removeItem('skillgen_assessment_draft');
      const recs = Array.isArray(res) ? res : res?.recommendations || [];
      setRecommendations(recs);
      setRiasecScores(res?.riasec_scores || null);
      setWeightsUsed(res?.weights_used || null);
      setExploreGroupFilter(studentGroup);
      setMode('recommendations');
      success('Assessment Completed!', 'RIASEC profile & weighted career recommendations generated.');
    } catch (err: any) {
      warning('Assessment Error', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveQuizProgress = () => {
    try {
      localStorage.setItem(
        'skillgen_assessment_draft',
        JSON.stringify({ answers, currentQIndex })
      );
      success('Progress Saved', 'Your assessment answers have been saved. You can resume anytime.');
    } catch {
      warning('Save Failed', 'Could not save assessment draft.');
    }
  };

  const handleToggleSave = async (careerId: string) => {
    try {
      const res = await api.toggleSaveCareer(careerId);
      setSavedCareerIds((prev) => {
        const next = new Set(prev);
        if (res.saved) {
          next.add(careerId);
        } else {
          next.delete(careerId);
        }
        return next;
      });

      setRecommendations((prev) =>
        prev.map((r) => (r.career.id === careerId ? { ...r, saved: res.saved } : r))
      );
      success(res.saved ? 'Career Saved' : 'Removed from Saved', res.message);
    } catch (err: any) {
      warning('Save Failed', err.message);
    }
  };

  const toggleCompare = (career: Career) => {
    if (compareList.find((c) => c.id === career.id)) {
      setCompareList(compareList.filter((c) => c.id !== career.id));
    } else {
      if (compareList.length >= 3) {
        warning('Compare Limit', 'You can compare at most 3 careers simultaneously.');
        return;
      }
      setCompareList([...compareList, career]);
    }
  };

  const openCareerDetails = async (career: Career) => {
    setIsLoadingDetails(true);
    setSelectedCareer(career);
    setProfileTab('overview');
    try {
      const full = await api.getCareer(career.id);
      setSelectedCareer(full);
    } catch (err) {
      console.error('Failed to load career full profile', err);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategoryId('all');
    setSelectedSector('all');
    setSelectedWorkType('all');
    setSelectedEducation('all');
    setSortBy('relevance');
    setOnlySaved(false);
    setExploreGroupFilter('all');
  };

  const filteredExploreCareers = allCareers.filter((c) => {
    if (onlySaved && !savedCareerIds.has(c.id)) return false;
    if (exploreGroupFilter === 'engineering') {
      return (
        (c.category_name || '').toLowerCase().includes('engineering') ||
        (c.work_type || '').toLowerCase() === 'technical' ||
        Boolean(c.has_skill_quiz)
      );
    }
    if (exploreGroupFilter === 'after_10th') {
      const edu = (c.minimum_education || '').toLowerCase();
      return (
        edu.includes('10th') ||
        edu.includes('12th') ||
        edu.includes('diploma') ||
        edu.includes('b.tech') ||
        edu.includes('bachelor')
      );
    }
    if (exploreGroupFilter === 'after_12th') {
      const edu = (c.minimum_education || '').toLowerCase();
      return !edu.includes('master') && !edu.includes('ph.d') && !edu.includes('doctorate');
    }
    return true;
  });

  const getMatchedCoursesForCareer = (career: Career, preferredLevel?: string | null) => {
    const titleLow = career.title.toLowerCase();
    const skillSet = new Set((career.required_skills || []).map((s) => s.toLowerCase()));
    const candidates = allCourses.filter((crs) => {
      const rel = Array.isArray(crs.related_careers) ? crs.related_careers : [];
      if (rel.some((rc: string) => rc.toLowerCase().includes(titleLow) || titleLow.includes(rc.toLowerCase()))) {
        return true;
      }
      const crsSkills = Array.isArray(crs.skills) ? crs.skills : [];
      return crsSkills.some((sk: string) => skillSet.has(sk.toLowerCase()));
    });
    if (preferredLevel) {
      const lvlLow = preferredLevel.toLowerCase();
      candidates.sort((a, b) => {
        const aMatch = (a.difficulty || '').toLowerCase() === lvlLow ? 0 : 1;
        const bMatch = (b.difficulty || '').toLowerCase() === lvlLow ? 0 : 1;
        return aMatch - bMatch;
      });
    }
    return candidates.slice(0, 2);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-8">
        <Skeleton variant="rectangular" height={160} />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Skeleton variant="rectangular" height={260} />
          <Skeleton variant="rectangular" height={260} />
          <Skeleton variant="rectangular" height={260} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto p-4 sm:p-8">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-dark-border pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEECE6] border border-[#E2E0D9] text-[#252525] text-xs font-semibold mb-2 shadow-sm">
            <Compass className="w-3.5 h-3.5 text-[#252525]" />
            <span>Intelligent Career Discovery &amp; Guidance Engine</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse ml-1" />
          </div>
          <h1 className="font-serif-editorial text-2xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Explore {allCareers.length} Verified Career Pathways
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5 max-w-2xl leading-relaxed">
            Discover verified profiles across Engineering, Agriculture, Healthcare, Law, Civil Services, Defence, Banking, Creative Arts and Academia with Indian salary standards, eligibility criteria, and learning roadmaps.
          </p>
        </div>

        {/* View Switcher Controls */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
          <Button
            variant={mode === 'explore' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setMode('explore')}
            icon={<Compass className="w-4 h-4" />}
          >
            Explore Careers ({allCareers.length})
          </Button>
          <Button
            variant={mode === 'recommendations' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setMode('recommendations')}
            icon={<Sparkles className="w-4 h-4" />}
          >
            My Matches ({recommendations.length})
          </Button>
          <Button
            variant={mode === 'quiz' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              setCurrentQIndex(0);
              setQuizPhase('group');
              setQuizResult(null);
              setSkillAnswers({});
              setQuizTimeLeft(360);
              setMode('quiz');
            }}
          >
            {recommendations.length > 0 ? 'Retake Assessment' : 'Take Assessment'}
          </Button>
        </div>
      </div>

      {/* Hero Quick Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-dark-card to-dark-surface border border-dark-border/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center text-[#252525] shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-bold text-[var(--text-primary)]">{allCareers.length} Profiles</div>
            <div className="text-[11px] text-[var(--text-secondary)]">{categories.length} Career Disciplines</div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-dark-card to-dark-surface border border-dark-border/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center text-[#686761] shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-bold text-[var(--text-primary)]">Govt &amp; Defence</div>
            <div className="text-[11px] text-[var(--text-secondary)]">UPSC, MPSC, Armed Forces</div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-dark-card to-dark-surface border border-dark-border/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center text-[#252525] shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-bold text-[var(--text-primary)]">₹ Standards</div>
            <div className="text-[11px] text-[var(--text-secondary)]">Entry &amp; Experienced LPA</div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-dark-card to-dark-surface border border-dark-border/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center text-[#252525] shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-bold text-[var(--text-primary)]">High Scale</div>
            <div className="text-[11px] text-[var(--text-secondary)]">5,000+ Concurrency Ready</div>
          </div>
        </div>
      </div>

      {/* Floating Compare Pill */}
      {compareList.length > 0 && (
        <div className="sticky top-20 z-30 p-3.5 sm:p-4 rounded-2xl bg-dark-card/95 backdrop-blur-md border border-brand-500/60 shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#EEECE6] text-[#252525]">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-[var(--text-primary)] block">
                Comparing {compareList.length} of 3 Careers
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {compareList.map((c) => c.title).join(' • ')}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            <Button variant="ghost" size="sm" onClick={() => setCompareList([])}>
              Clear
            </Button>
            <Button variant="primary" size="sm" onClick={() => setShowCompareModal(true)}>
              Compare Side-by-Side
            </Button>
          </div>
        </div>
      )}

      {/* MODE 1: 3-STAGE SYNOPSIS ASSESSMENT (GROUP -> RIASEC -> APTITUDE / TIMED SKILL QUIZ) */}
      {mode === 'quiz' && (
        <div className="max-w-3xl mx-auto w-full space-y-4">
          {/* Stage Stepper */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            {[
              { id: 'group', label: '1. Select Group' },
              { id: 'riasec', label: '2. RIASEC Interest Test' },
              {
                id: 'skill_quiz',
                label:
                  studentGroup === 'engineering'
                    ? '3. Timed Skill Quiz'
                    : '3. Aptitude Check',
              },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setQuizPhase(st.id as any)}
                className={`p-2.5 rounded-xl border font-semibold transition-all ${
                  quizPhase === st.id
                    ? 'bg-[#252525] text-white border-[#252525]'
                    : 'bg-white text-[#686761] border-[#E2E0D9]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {quizPhase === 'group' && (
            <Card className="p-6 sm:p-8 space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[var(--text-primary)]">
                  Step 1: Choose Your Academic Stage
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Works for both Guest &amp; Registered students. Your group selects the right aptitude or engineering skill quiz and pathway guidance.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: 'after_10th',
                    title: 'After 10th',
                    desc: 'Stream selection (Science, Commerce, Arts) & Polytechnic Diplomas',
                  },
                  {
                    id: 'after_12th',
                    title: 'After 12th',
                    desc: 'Degrees, entrance exams & multi-disciplinary pathways',
                  },
                  {
                    id: 'engineering',
                    title: 'Engineering',
                    desc: 'Specializations + timed tech skill quizzes & level placement',
                  },
                ].map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setStudentGroup(grp.id as any)}
                    className={`text-left p-4 rounded-xl border transition-all ${
                      studentGroup === grp.id
                        ? 'bg-[#EEECE6] border-[#252525] text-[#252525]'
                        : 'bg-[#FAF9F6] border-[#E2E0D9] text-[#686761] hover:border-[#252525]/50'
                    }`}
                  >
                    <div className="font-bold text-sm text-[#252525]">{grp.title}</div>
                    <div className="text-[11px] mt-1 leading-relaxed">{grp.desc}</div>
                  </button>
                ))}
              </div>

              {studentGroup === 'after_12th' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#252525]">12th Stream</label>
                  <select
                    value={streamOrBranch}
                    onChange={(e) => setStreamOrBranch(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                  >
                    <option value="Science (PCM)">Science (PCM)</option>
                    <option value="Science (PCB)">Science (PCB)</option>
                    <option value="Commerce">Commerce</option>
                    <option value="Arts / Humanities">Arts / Humanities</option>
                  </select>
                </div>
              )}

              {studentGroup === 'engineering' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[#252525] block mb-1">Engineering Branch</label>
                    <input
                      value={streamOrBranch}
                      onChange={(e) => setStreamOrBranch(e.target.value)}
                      placeholder="Computer / IT / ENTC / Mechanical"
                      className="w-full p-2.5 rounded-xl border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#252525] block mb-1">Year</label>
                    <select
                      value={yearOfStudy}
                      onChange={(e) => setYearOfStudy(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                    >
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="Final Year">Final Year</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#252525] block mb-1">Skill Quiz Track</label>
                    <select
                      value={selectedSkillTrack}
                      onChange={(e) => setSelectedSkillTrack(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                    >
                      <option value="web_fullstack">Web &amp; Full-Stack Dev</option>
                      <option value="data_ai_ml">Data Science &amp; AI/ML</option>
                      <option value="cybersecurity">Cybersecurity</option>
                      <option value="cloud_devops">Cloud &amp; DevOps</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2 border-t border-[#E2E0D9]">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setQuizPhase('riasec')}
                  icon={<ArrowRight className="w-4 h-4" />}
                >
                  Continue to Holland RIASEC Test
                </Button>
              </div>
            </Card>
          )}

          {quizPhase === 'riasec' && (
            questions.length > 0 ? (
              <Card className="p-6 sm:p-8">
                {/* Progress Tracker */}
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-3">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Question {currentQIndex + 1} of {questions.length}
                  </span>
                  <div className="flex items-center gap-2">
                    {questions[currentQIndex].riasec_dimension && (
                      <Badge variant="outline">
                        RIASEC: {questions[currentQIndex].riasec_dimension}
                      </Badge>
                    )}
                    <span className="capitalize px-2.5 py-0.5 rounded-lg bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] text-[11px]">
                      {questions[currentQIndex].category.replace('_', ' ')}
                    </span>
                  </div>
                </div>

                <ProgressBar
                  value={currentQIndex + 1}
                  max={questions.length}
                  showPercentage
                  size="md"
                  className="mb-8"
                />

                {/* Question Text */}
                <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] mb-6 leading-snug">
                  {questions[currentQIndex].question_text}
                </h2>

                {/* Options */}
                <div className="flex flex-col gap-3 mb-8">
                  {questions[currentQIndex].options.map((option, idx) => {
                    const isSelected = answers[questions[currentQIndex].id] === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleOptionSelect(questions[currentQIndex].id, idx)}
                        className={`text-left p-4 rounded-xl border text-sm font-medium transition-all flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-[var(--bg-secondary)] border-[#252525] text-[var(--text-primary)] shadow-subtle'
                            : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span>{option.text}</span>
                        {isSelected ? (
                          <CheckCircle2 className="w-5 h-5 text-[var(--text-primary)] shrink-0" />
                        ) : (
                          <div className="w-5 h-5 rounded-full border border-[var(--border-strong)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Navigation Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={currentQIndex === 0}
                      onClick={handlePrevQuestion}
                      icon={<ArrowLeft className="w-4 h-4" />}
                    >
                      Back
                    </Button>
                    <Button variant="ghost" size="md" onClick={handleSaveQuizProgress}>
                      Save Progress
                    </Button>
                  </div>

                  {currentQIndex < questions.length - 1 ? (
                    <Button
                      variant="primary"
                      size="md"
                      disabled={answers[questions[currentQIndex].id] === undefined}
                      onClick={handleNextQuestion}
                      icon={<ArrowRight className="w-4 h-4" />}
                    >
                      Next
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="md"
                        isLoading={isSubmitting}
                        disabled={answers[questions[currentQIndex].id] === undefined}
                        onClick={() => handleSubmitQuiz()}
                      >
                        Finish (Interest-Only)
                      </Button>
                      <Button
                        variant="primary"
                        size="md"
                        disabled={answers[questions[currentQIndex].id] === undefined}
                        onClick={() => {
                          setQuizTimeLeft(360);
                          setQuizPhase('skill_quiz');
                        }}
                        icon={<ArrowRight className="w-4 h-4" />}
                      >
                        {studentGroup === 'engineering'
                          ? 'Next: Timed Skill Quiz'
                          : 'Next: Aptitude Check'}
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            ) : (
              <Card className="text-center py-10">No assessment questions found.</Card>
            )
          )}

          {quizPhase === 'skill_quiz' && (
            <Card className="p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E0D9] pb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#252525]">
                    {guidanceTracks.find((t) => t.track === activeTrackKey)?.title ||
                      (studentGroup === 'engineering'
                        ? 'Timed Engineering Skill Quiz'
                        : 'School Aptitude & Reasoning Check')}
                  </h2>
                  <p className="text-xs text-[#686761]">
                    {studentGroup === 'engineering'
                      ? 'Automatically places you at Beginner (<70%) or Intermediate (>=70%) level and calibrates tech rankings.'
                      : 'Measures quantitative and logical aptitude to combine with your RIASEC interest scores.'}
                  </p>
                </div>
                <Badge variant={quizTimeLeft < 60 ? 'rose' : 'outline'}>
                  <Clock className="w-3.5 h-3.5 inline mr-1" />
                  {Math.floor(quizTimeLeft / 60)}:{String(quizTimeLeft % 60).padStart(2, '0')}
                </Badge>
              </div>

              {activeQuizQuestions.map((gq, qIdx) => (
                <div key={gq.id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#252525]">
                      Q{qIdx + 1}. {gq.question_text}
                    </span>
                    <Badge variant="muted">{gq.difficulty}</Badge>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(gq.options || []).map((opt: string, oIdx: number) => {
                      const picked = skillAnswers[gq.id] === oIdx;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          disabled={!!quizResult}
                          onClick={() => setSkillAnswers((prev) => ({ ...prev, [gq.id]: oIdx }))}
                          className={`text-left p-2.5 rounded-lg border text-xs transition-all ${
                            picked
                              ? 'bg-[#252525] text-white border-[#252525]'
                              : 'bg-white text-[#252525] border-[#E2E0D9] hover:border-[#252525]/50'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {quizResult && (
                <div className="p-4 rounded-xl bg-[#EEECE6] border border-[#252525]/30 text-xs space-y-1">
                  <div className="font-bold text-[#252525]">
                    Result: {quizResult.correct_count}/{quizResult.total_questions} ({quizResult.score_percentage}%)
                    {quizResult.placed_level ? ` • Placed Level: ${quizResult.placed_level}` : ''}
                  </div>
                  <p className="text-[#686761]">
                    Click &quot;Generate Combined Recommendations&quot; below to combine your RIASEC interest + {studentGroup === 'engineering' ? 'Skill Quiz' : 'Aptitude'} scores using documented weights.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E0D9]">
                <Button variant="secondary" size="md" onClick={() => setQuizPhase('riasec')}>
                  Back to RIASEC
                </Button>
                <div className="flex items-center gap-2">
                  {!quizResult ? (
                    <Button
                      variant="primary"
                      size="md"
                      isLoading={isSubmitting}
                      disabled={activeQuizQuestions.length === 0}
                      onClick={handleSubmitSkillQuizOnly}
                    >
                      Score {studentGroup === 'engineering' ? 'Skill Quiz' : 'Aptitude Check'}
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="md"
                      isLoading={isSubmitting}
                      onClick={() => handleSubmitQuiz(quizResult)}
                      icon={<CheckCircle2 className="w-4 h-4" />}
                    >
                      Generate Combined Recommendations
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* MODE 2: RECOMMENDATIONS */}
      {mode === 'recommendations' && (
        <div className="flex flex-col gap-6">
          {/* Recommendation Philosophy Banner */}
          <div className="bg-gradient-to-r from-dark-surface to-dark-card border-l-4 border-brand-accent p-4 rounded-xl text-xs text-[var(--text-secondary)] flex items-start gap-3 shadow-md">
            <Info className="w-4 h-4 text-[#252525] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[var(--text-primary)]">Recommendation Algorithm Notice:</strong> Match percentages are recommendation scores generated from your interests, favourite subjects, and aptitudes. They represent suitability benchmarks, not statutory guarantees of recruitment or admission.
            </div>
          </div>

          {/* RIASEC Breakdown & Transparent Scoring Weights */}
          {riasecScores && (
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#252525]">
                    Your Holland RIASEC Interest Profile
                  </h3>
                  <p className="text-xs text-[#686761]">
                    {weightsUsed
                      ? `Weights applied (${weightsUsed.group_key}): ${Math.round(weightsUsed.riasec_weight * 100)}% RIASEC + ${Math.round(weightsUsed.aptitude_weight * 100)}% Aptitude + ${Math.round(weightsUsed.skill_weight * 100)}% Skill Quiz`
                      : 'Results are guidance benchmarks, not a final career decision.'}
                  </p>
                </div>
                <Badge variant="outline">Guidance Benchmark</Badge>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={Object.entries(riasecScores).map(([dimension, score]) => ({
                      dimension,
                      score,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E0D9" />
                    <XAxis dataKey="dimension" tick={{ fontSize: 11, fill: '#686761' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#686761' }} />
                    <Tooltip />
                    <Bar dataKey="score" name="Interest Score %" fill="#252525" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {recommendations.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {recommendations.map((rec) => {
                const c = rec.career;
                const isCompared = !!compareList.find((item) => item.id === c.id);
                const isSaved = savedCareerIds.has(c.id);

                return (
                  <Card key={rec.id} hover className="flex flex-col justify-between group transition-all duration-300 hover:border-[#D5D2C9]">
                    <div>
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                            <Badge variant="cyan" className="font-bold">
                              {rec.match_percentage}% Match
                            </Badge>
                            {rec.is_interest_based !== false && rec.scoring_basis !== 'interest+skill' ? (
                              <Badge variant="outline">Interest-Based</Badge>
                            ) : (
                              <Badge variant="solid">
                                Skill Calibrated{rec.recommended_course_level ? ` (${rec.recommended_course_level})` : ''}
                              </Badge>
                            )}
                            <Badge variant={c.sector === 'Government' ? 'amber' : c.sector === 'Both' ? 'purple' : 'slate'}>
                              {c.sector === 'Government' ? '🏛️ Govt' : c.sector === 'Both' ? '🌐 Govt & Pvt' : '🏢 Private'}
                            </Badge>
                            {c.work_type && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#EEECE6] text-[var(--text-secondary)] border border-[#E2E0D9]">
                                {c.work_type}
                              </span>
                            )}
                          </div>
                          <h3 className="text-xl font-bold text-[var(--text-primary)] tracking-tight group-hover:text-[#252525] transition-colors">
                            {c.title}
                          </h3>
                          <span className="text-xs text-[#252525] font-semibold">{c.category_name}</span>
                        </div>
                        <button
                          onClick={() => handleToggleSave(c.id)}
                          className={`p-2 rounded-xl border transition-all ${
                            isSaved
                              ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]'
                              : 'bg-dark-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-dark-border'
                          }`}
                          title={isSaved ? 'Saved to Favourites' : 'Save Career'}
                        >
                          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current text-[#252525]' : ''}`} />
                        </button>
                      </div>

                      {/* Why Matched explanation */}
                      <div className="p-3 rounded-xl bg-dark-surface/90 border border-dark-border text-xs text-[var(--text-secondary)] leading-relaxed mb-3">
                        <strong className="text-[var(--text-primary)]">Why this matches you:</strong> {rec.why_matched}
                      </div>

                      {/* Skills Acquired vs To Develop */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4 text-xs">
                        {rec.skills_acquired && rec.skills_acquired.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-[#EEECE6] border border-[#E2E0D9]">
                            <span className="text-[10px] font-bold text-[#252525] uppercase tracking-wider block mb-1">
                              ✓ Skills You Have
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {rec.skills_acquired.map((s, idx) => (
                                <span key={idx} className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-900/40 text-emerald-200">
                                  {s}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {rec.skills_to_develop && rec.skills_to_develop.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9]">
                            <span className="text-[10px] font-bold text-[#252525] uppercase tracking-wider block mb-1">
                              🎯 Skills to Develop
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {rec.skills_to_develop.map((s, idx) => (
                                <span key={idx} className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-900/40 text-cyan-200">
                                  {s}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Salary & Demand in India */}
                      <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[#FAF9F6] border border-dark-border text-xs mb-4">
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase font-semibold">Starting (India)</span>
                          <span className="font-bold text-[var(--text-primary)]">{c.starting_salary || '₹5-8 LPA'}</span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase font-semibold">Experienced</span>
                          <span className="font-bold text-[var(--text-primary)]">{c.experienced_salary || '₹18-35 LPA'}</span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase font-semibold">Demand Level</span>
                          <span className="font-bold text-[#252525]">{c.demand_level}</span>
                        </div>
                      </div>

                      {/* Required Education & Verification Date */}
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] mb-3">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GraduationCap className="w-4 h-4 text-[#252525] shrink-0" />
                          <span className="text-[var(--text-secondary)] font-medium truncate">
                            {c.minimum_education || c.educational_qualifications[0]}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#686761] shrink-0">
                          Verified {c.last_verified_at ? new Date(c.last_verified_at).toLocaleDateString() : 'Verified'}
                        </span>
                      </div>

                      {/* Inline Level-Matched Curated Courses */}
                      {(() => {
                        const matchedCourses = getMatchedCoursesForCareer(c, rec.recommended_course_level);
                        if (matchedCourses.length === 0) return null;
                        return (
                          <div className="p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] mb-4 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#252525]">
                              <span>Recommended Courses</span>
                              {rec.recommended_course_level && (
                                <span className="text-[#686761]">Matched: {rec.recommended_course_level}</span>
                              )}
                            </div>
                            {matchedCourses.map((mc) => (
                              <a
                                key={mc.id}
                                href={mc.official_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-white border border-[#E2E0D9] hover:border-[#252525]/50 text-[11px]"
                              >
                                <span className="font-medium text-[#252525] truncate">{mc.title}</span>
                                <span className="text-[10px] text-[#686761] shrink-0">
                                  {mc.difficulty} • {mc.provider?.name}
                                </span>
                              </a>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 pt-3 border-t border-dark-border">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => toggleCompare(c)}
                        className={`text-xs ${isCompared ? 'border-brand-500 text-[#252525]' : ''}`}
                      >
                        {isCompared ? 'Comparing' : 'Compare'}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1"
                        onClick={() => openCareerDetails(c)}
                        icon={<ArrowRight className="w-3.5 h-3.5" />}
                      >
                        Explore Profile
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="text-center py-12">
              <Compass className="w-12 h-12 text-[#252525]/50 mx-auto mb-3" />
              <h3 className="text-base font-bold text-[var(--text-primary)]">No Career Recommendations Generated Yet</h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm mx-auto mb-4">
                Complete the 10-question assessment to generate multi-dimensional career matches tailored to your strengths and interests.
              </p>
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  setCurrentQIndex(0);
                  setMode('quiz');
                }}
              >
                Start Career Assessment
              </Button>
            </Card>
          )}
        </div>
      )}

      {/* MODE 3: EXPLORE ALL 60 CAREERS WITH ADVANCED FILTERS */}
      {mode === 'explore' && (
        <div className="flex flex-col gap-6">
          {/* Filter Bar */}
          <Card className="p-4 sm:p-5 flex flex-col gap-4">
            {/* Search and Reset */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 60 careers by name, skills, entrance exams..."
                  className="w-full bg-dark-surface border border-dark-border rounded-xl pl-9 pr-4 py-2.5 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:outline-none focus:border-brand-500 transition-all"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'after_10th', 'after_12th', 'engineering'] as const).map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => setExploreGroupFilter(grp)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                      exploreGroupFilter === grp
                        ? 'bg-[#252525] text-white border-[#252525]'
                        : 'bg-[#FAF9F6] text-[#686761] border-[#E2E0D9] hover:text-[#252525]'
                    }`}
                  >
                    {grp === 'all'
                      ? 'All Groups'
                      : grp === 'after_10th'
                      ? 'After 10th'
                      : grp === 'after_12th'
                      ? 'After 12th'
                      : 'Engineering'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setOnlySaved(!onlySaved)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all ${
                    onlySaved
                      ? 'bg-[#252525] border-[#252525] text-[#FFFFFF]'
                      : 'bg-dark-surface border-dark-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${onlySaved ? 'fill-current' : ''}`} />
                  <span>Saved ({savedCareerIds.size})</span>
                </button>

                <Button variant="ghost" size="sm" onClick={resetFilters} icon={<RotateCcw className="w-3.5 h-3.5" />}>
                  Reset
                </Button>
              </div>
            </div>

            {/* Filter Dropdowns Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {/* Sector */}
              <div>
                <label className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-wider block mb-1">
                  Sector
                </label>
                <select
                  value={selectedSector}
                  onChange={(e) => setSelectedSector(e.target.value)}
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-brand-500"
                >
                  <option value="all">All Sectors</option>
                  <option value="Government">Government / PSU</option>
                  <option value="Private">Private Industry</option>
                  <option value="Both">Government &amp; Private</option>
                </select>
              </div>

              {/* Work Type */}
              <div>
                <label className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-wider block mb-1">
                  Work Type
                </label>
                <select
                  value={selectedWorkType}
                  onChange={(e) => setSelectedWorkType(e.target.value)}
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-brand-500"
                >
                  <option value="all">All Work Types</option>
                  <option value="Technical">Technical</option>
                  <option value="Non-Technical">Non-Technical</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </div>

              {/* Education Level */}
              <div>
                <label className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-wider block mb-1">
                  Min. Education
                </label>
                <select
                  value={selectedEducation}
                  onChange={(e) => setSelectedEducation(e.target.value)}
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-brand-500"
                >
                  <option value="all">All Education Levels</option>
                  <option value="12th">12th Pass / Intermediate</option>
                  <option value="Bachelor">Bachelor&apos;s Degree</option>
                  <option value="Master">Master&apos;s Degree</option>
                  <option value="Doctorate">Doctorate (Ph.D.)</option>
                </select>
              </div>

              {/* Sort By */}
              <div>
                <label className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-wider block mb-1">
                  Sort By
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-brand-500"
                >
                  <option value="relevance">Default Order</option>
                  <option value="demand">Highest Demand</option>
                  <option value="title">Career Title (A-Z)</option>
                  <option value="salary">Salary Level</option>
                </select>
              </div>
            </div>

            {/* Category Filter Pills (11 Categories with Icons) */}
            <div className="pt-2 border-t border-dark-border">
              <label className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-wider block mb-2">
                Browse by Career Category
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('all')}
                  className={`text-[11px] px-3 py-1.5 rounded-full border transition-all font-semibold flex items-center gap-1.5 ${
                    selectedCategoryId === 'all'
                      ? 'bg-[#252525] border-[#252525] text-[#FFFFFF] shadow-md'
                      : 'bg-dark-surface border-dark-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>All Categories ({allCareers.length})</span>
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`text-[11px] px-3 py-1.5 rounded-full border transition-all font-semibold flex items-center gap-1.5 ${
                      selectedCategoryId === cat.id
                        ? 'bg-[#252525] border-[#252525] text-[#FFFFFF] shadow-md'
                        : 'bg-dark-surface border-dark-border text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {getCategoryIcon(cat.name)}
                    <span>{cat.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {/* Results Summary */}
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] px-1">
            <span>
              Showing <strong className="text-[var(--text-primary)]">{filteredExploreCareers.length}</strong> verified careers
              {selectedCategoryId !== 'all' && ` in selected category`}
            </span>
          </div>

          {/* Careers Grid */}
          {filteredExploreCareers.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredExploreCareers.map((c) => {
                const isCompared = !!compareList.find((item) => item.id === c.id);
                const isSaved = savedCareerIds.has(c.id);

                return (
                  <Card
                    key={c.id}
                    hover
                    className="flex flex-col justify-between group transition-all duration-300 hover:border-[#D5D2C9] hover:shadow-xl hover:shadow-brand-500/5"
                  >
                    <div>
                      {/* Top Badges */}
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEECE6] border border-[#E2E0D9] text-[#252525] text-[10px] font-semibold">
                            {getCategoryIcon(c.category_name || '')}
                            <span>{c.category_name || 'Category'}</span>
                          </span>
                          <Badge
                            variant={c.sector === 'Government' ? 'amber' : c.sector === 'Both' ? 'cyan' : 'slate'}
                            className="text-[10px]"
                          >
                            {c.sector === 'Government' ? '🏛️ Govt' : c.sector === 'Both' ? '🌐 Both' : '🏢 Private'}
                          </Badge>
                        </div>
                        <button
                          onClick={() => handleToggleSave(c.id)}
                          className={`p-1.5 rounded-lg border transition-all ${
                            isSaved
                              ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]'
                              : 'bg-dark-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-dark-border'
                          }`}
                          title={isSaved ? 'Saved to Favourites' : 'Save Career'}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current text-[#252525]' : ''}`} />
                        </button>
                      </div>

                      <h3 className="text-lg font-bold text-[var(--text-primary)] mb-1.5 tracking-tight group-hover:text-[#252525] transition-colors">
                        {c.title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-3 leading-relaxed mb-4">{c.description}</p>

                      {/* Required Education & Salary */}
                      <div className="p-3 rounded-xl bg-[#FAF9F6] border border-dark-border text-xs mb-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px]">
                          <span>Starting Salary (India):</span>
                          <strong className="text-[#252525] font-semibold">{c.starting_salary || '₹5-8 LPA'}</strong>
                        </div>
                        <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px]">
                          <span>Experienced Range:</span>
                          <strong className="text-[#252525] font-semibold">{c.experienced_salary || '₹20-35 LPA'}</strong>
                        </div>
                        <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px]">
                          <span>Demand Status:</span>
                          <strong className="text-[#252525] font-semibold">{c.demand_level}</strong>
                        </div>
                        <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px]">
                          <span>Last Verified:</span>
                          <span className="text-[#686761]">
                            {c.last_verified_at ? new Date(c.last_verified_at).toLocaleDateString() : 'Verified'}
                          </span>
                        </div>
                      </div>

                      {/* Skills Preview */}
                      <div className="text-xs text-[var(--text-secondary)] mb-4">
                        <span className="block text-[10px] uppercase font-semibold text-[var(--text-muted)] mb-1.5">
                          Important Skills
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {c.required_skills.slice(0, 3).map((s, i) => (
                            <span
                              key={i}
                              className="text-[10px] px-2 py-0.5 rounded-md bg-dark-surface border border-dark-border text-[var(--text-secondary)]"
                            >
                              {s}
                            </span>
                          ))}
                          {c.required_skills.length > 3 && (
                            <span className="text-[10px] px-1.5 py-0.5 text-[var(--text-muted)] font-semibold">
                              +{c.required_skills.length - 3} more
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 pt-3 border-t border-dark-border">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => toggleCompare(c)}
                        className={`text-xs ${isCompared ? 'border-brand-500 text-[#252525]' : ''}`}
                      >
                        {isCompared ? 'Comparing' : 'Compare'}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1 text-xs"
                        onClick={() => openCareerDetails(c)}
                        icon={<ArrowRight className="w-3.5 h-3.5" />}
                      >
                        Explore Career
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="text-center py-16">
              <Search className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-[var(--text-primary)]">No Careers Found</h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm mx-auto mb-4">
                No career matches the active search query or filter combination.
              </p>
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Clear All Filters
              </Button>
            </Card>
          )}
        </div>
      )}

      {/* COMPREHENSIVE CAREER DETAIL MODAL (TABBED NAVIGATION) */}
      {selectedCareer && (
        <Modal
          isOpen={!!selectedCareer}
          onClose={() => setSelectedCareer(null)}
          title={selectedCareer.title}
          description={`${selectedCareer.category_name || 'Professional Profile'} • ${selectedCareer.sector} Sector • ${selectedCareer.work_type || 'Professional'}`}
          maxWidth="2xl"
        >
          <div className="flex flex-col gap-5 max-h-[75vh] overflow-y-auto pr-2">
            {/* Sector / Official Website Header Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-dark-surface border border-dark-border">
              <div className="flex items-center gap-2 text-xs">
                <Badge variant={selectedCareer.sector === 'Government' ? 'amber' : selectedCareer.sector === 'Both' ? 'cyan' : 'slate'}>
                  {selectedCareer.sector === 'Government' ? '🏛️ Government Sector' : selectedCareer.sector === 'Both' ? '🌐 Govt & Private' : '🏢 Private Sector'}
                </Badge>
                <Badge variant="purple">{selectedCareer.demand_level} Demand</Badge>
                <span className="text-[11px] text-[#686761]">
                  Last Verified:{' '}
                  {selectedCareer.last_verified_at
                    ? new Date(selectedCareer.last_verified_at).toLocaleDateString()
                    : 'Verified'}
                </span>
              </div>

              {selectedCareer.official_website && (
                <a
                  href={selectedCareer.official_website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#252525] hover:text-[#252525] font-semibold px-2.5 py-1 rounded-lg bg-[#EEECE6] border border-[#E2E0D9] transition-all shadow-sm"
                >
                  <span>Official Recruitment Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {/* Modal Internal Navigation Tabs */}
            <div className="flex border-b border-dark-border gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setProfileTab('overview')}
                className={`pb-2.5 px-3 border-b-2 transition-all flex items-center gap-1.5 ${
                  profileTab === 'overview'
                    ? 'border-brand-500 text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Overview &amp; Salary</span>
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('eligibility')}
                className={`pb-2.5 px-3 border-b-2 transition-all flex items-center gap-1.5 ${
                  profileTab === 'eligibility'
                    ? 'border-brand-500 text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Eligibility &amp; Exams</span>
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('roadmap')}
                className={`pb-2.5 px-3 border-b-2 transition-all flex items-center gap-1.5 ${
                  profileTab === 'roadmap'
                    ? 'border-brand-500 text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>Roadmap &amp; Courses</span>
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('advantages')}
                className={`pb-2.5 px-3 border-b-2 transition-all flex items-center gap-1.5 ${
                  profileTab === 'advantages'
                    ? 'border-brand-500 text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Pros &amp; Cons</span>
              </button>
            </div>

            {/* TAB 1: OVERVIEW & SALARY */}
            {profileTab === 'overview' && (
              <div className="flex flex-col gap-5">
                {/* Description */}
                <div className="p-4 rounded-xl bg-dark-surface/80 border border-dark-border text-xs text-[var(--text-secondary)] leading-relaxed">
                  <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#252525]" />
                    Career Description &amp; Scope
                  </h4>
                  <p>{selectedCareer.description}</p>
                </div>

                {/* Indian Salary Hierarchy */}
                <div>
                  <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-[#252525]" />
                    Salary Structure in India (INR)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-dark-surface border border-dark-border">
                      <span className="text-[10px] text-[var(--text-secondary)] uppercase font-semibold block">Starting Salary</span>
                      <span className="text-base font-bold text-[#252525]">{selectedCareer.starting_salary || '₹5-8 LPA'}</span>
                      <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">Entry-level standard</span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-dark-surface border border-dark-border">
                      <span className="text-[10px] text-[var(--text-secondary)] uppercase font-semibold block">Experienced Salary</span>
                      <span className="text-base font-bold text-[#252525]">{selectedCareer.experienced_salary || '₹20-40+ LPA'}</span>
                      <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">Senior / Specialized</span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-dark-surface border border-dark-border">
                      <span className="text-[10px] text-[var(--text-secondary)] uppercase font-semibold block">Average Compensation</span>
                      <span className="text-base font-bold text-[var(--text-primary)]">{selectedCareer.average_salary}</span>
                      <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">National industry median</span>
                    </div>
                  </div>
                </div>

                {/* Key Responsibilities */}
                {selectedCareer.responsibilities && selectedCareer.responsibilities.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-[#252525]" />
                      Key Responsibilities
                    </h4>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[var(--text-secondary)]">
                      {selectedCareer.responsibilities.map((resp, i) => (
                        <li key={i} className="p-2.5 rounded-lg bg-dark-surface border border-dark-border flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#252525] shrink-0 mt-0.5" />
                          <span>{resp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Important Skills & Relevant Subjects */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2">Important Skills</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCareer.required_skills.map((sk, i) => (
                        <span key={i} className="text-[11px] px-2.5 py-1 rounded-md bg-dark-surface border border-dark-border text-[var(--text-secondary)]">
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>

                  {selectedCareer.subjects && selectedCareer.subjects.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2">Relevant Academic Subjects</h4>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedCareer.subjects.map((sub, i) => (
                          <span key={i} className="text-[11px] px-2.5 py-1 rounded-md bg-[#EEECE6] border border-[#E2E0D9] text-sky-200">
                            {sub.subject_name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: ELIGIBILITY & EXAMINATIONS */}
            {profileTab === 'eligibility' && (
              <div className="flex flex-col gap-5">
                {/* Government & Statutory Eligibility Standards */}
                <div>
                  <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#686761]" />
                    Eligibility Criteria &amp; Recruitment Standards
                  </h4>

                  <div className="p-4 rounded-xl bg-dark-surface border border-dark-border flex flex-col gap-3 text-xs">
                    {selectedCareer.eligibility_criteria?.min_qualification && (
                      <div>
                        <span className="text-[var(--text-secondary)] font-semibold block text-[11px]">Minimum Educational Qualification:</span>
                        <span className="text-[var(--text-primary)]">{selectedCareer.eligibility_criteria.min_qualification}</span>
                      </div>
                    )}

                    {selectedCareer.eligibility_criteria?.age_limit && (
                      <div>
                        <span className="text-[var(--text-secondary)] font-semibold block text-[11px]">Age Limit &amp; Category Relaxations:</span>
                        <span className="text-[var(--text-primary)]">
                          {selectedCareer.eligibility_criteria.age_limit}
                          {selectedCareer.eligibility_criteria.relaxations && ` (${selectedCareer.eligibility_criteria.relaxations})`}
                        </span>
                      </div>
                    )}

                    {selectedCareer.eligibility_criteria?.physical_standards && (
                      <div>
                        <span className="text-[var(--text-secondary)] font-semibold block text-[11px]">Physical / Medical Standards:</span>
                        <span className="text-[#686761] font-medium">{selectedCareer.eligibility_criteria.physical_standards}</span>
                      </div>
                    )}

                    {/* Statutory Disclaimer */}
                    <div className="mt-2 p-3 rounded-lg bg-[#EEECE6] border border-[#E2E0D9] text-[11px] text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#686761] shrink-0 mt-0.5" />
                      <div>
                        <strong>Statutory Notice:</strong> Eligibility criteria, age limits, and medical qualifications are subject to notifications issued by the respective recruitment commissions (e.g., UPSC, MPSC, Armed Forces Boards, Bar Council). Always verify against latest official gazette announcements.
                      </div>
                    </div>
                  </div>
                </div>

                {/* Entrance Examinations / Recruitment Tests */}
                {selectedCareer.exams && selectedCareer.exams.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-[#252525]" />
                      Key Entrance &amp; Recruitment Examinations
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {selectedCareer.exams.map((ex, idx) => (
                        <div key={idx} className="p-3 rounded-xl bg-dark-surface border border-dark-border flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-[var(--text-primary)]">{ex.exam_name}</div>
                            <div className="text-[11px] text-[var(--text-secondary)]">
                              {ex.conducting_body && `Body: ${ex.conducting_body}`}
                              {ex.exam_level && ` • ${ex.exam_level} Level`}
                              {ex.last_verified_at && ` • Verified ${new Date(ex.last_verified_at).toLocaleDateString()}`}
                            </div>
                          </div>
                          {ex.official_url && (
                            <a
                              href={ex.official_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#252525] hover:text-[#252525] p-1"
                              title="Visit Exam Portal"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Required Educational Qualifications */}
                {selectedCareer.educational_qualifications && selectedCareer.educational_qualifications.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                      <GraduationCap className="w-3.5 h-3.5 text-[#252525]" />
                      Recognized Degrees &amp; Qualifications
                    </h4>
                    <ul className="list-disc list-inside text-xs text-[var(--text-secondary)] flex flex-col gap-1.5 p-3 rounded-xl bg-dark-surface border border-dark-border">
                      {selectedCareer.educational_qualifications.map((eq, i) => (
                        <li key={i}>{eq}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: ROADMAP & COURSES */}
            {profileTab === 'roadmap' && (
              <div className="flex flex-col gap-5">
                {/* Learning Roadmap Stages */}
                {selectedCareer.roadmap && selectedCareer.roadmap.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <GitBranch className="w-4 h-4 text-[#252525]" />
                      <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">Structured Learning Roadmap</h4>
                    </div>
                    <div className="flex flex-col gap-3">
                      {selectedCareer.roadmap.map((stage, i) => (
                        <div key={i} className="p-3.5 rounded-xl bg-dark-surface border border-dark-border">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-bold text-[#252525]">{stage.stage}: {stage.title}</span>
                            <span className="text-[var(--text-secondary)] text-[11px] font-semibold">{stage.duration}</span>
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] mt-1">{stage.description}</p>
                          <div className="flex flex-wrap gap-1.5 mt-2.5">
                            {stage.key_skills.map((ks, kIdx) => (
                              <span key={kIdx} className="text-[10px] px-2 py-0.5 rounded bg-[#EEECE6] border border-[#E2E0D9] text-[#252525]">
                                {ks}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recommended Courses & Related Roles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {selectedCareer.courses && selectedCareer.courses.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2">Recommended Courses</h4>
                      <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                        {selectedCareer.courses.map((cr, idx) => (
                          <li key={idx} className="p-2 rounded-lg bg-dark-surface border border-dark-border flex items-center justify-between">
                            <span>{cr.course_title} ({cr.provider})</span>
                            {cr.url && (
                              <a href={cr.url} target="_blank" rel="noopener noreferrer" className="text-[#252525]">
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedCareer.related_professions && selectedCareer.related_professions.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-2">Related Career Paths</h4>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedCareer.related_professions.map((rp, idx) => (
                          <span key={idx} className="text-[11px] px-2.5 py-1 rounded-md bg-dark-surface border border-dark-border text-[var(--text-secondary)]">
                            {rp}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: ADVANTAGES & CHALLENGES */}
            {profileTab === 'advantages' && (
              <div className="flex flex-col gap-5">
                {(selectedCareer.advantages?.length || selectedCareer.challenges?.length) ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {selectedCareer.advantages && selectedCareer.advantages.length > 0 && (
                      <div className="p-4 rounded-xl bg-[#EEECE6] border border-[#E2E0D9]">
                        <span className="text-xs font-bold text-[#252525] uppercase tracking-wider block mb-2.5">
                          ✓ Key Advantages &amp; Rewards
                        </span>
                        <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                          {selectedCareer.advantages.map((adv, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <Check className="w-4 h-4 text-[#252525] shrink-0 mt-0.5" />
                              <span>{adv}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {selectedCareer.challenges && selectedCareer.challenges.length > 0 && (
                      <div className="p-4 rounded-xl bg-[#EEECE6] border border-rose-500/30">
                        <span className="text-xs font-bold text-[#686761] uppercase tracking-wider block mb-2.5">
                          ⚠️ Potential Challenges &amp; Demands
                        </span>
                        <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                          {selectedCareer.challenges.map((ch, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-[#686761] shrink-0 mt-0.5" />
                              <span>{ch}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">Detailed advantages and challenges are being verified for this profile.</p>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* COMPARE CAREERS MODAL */}
      {showCompareModal && (
        <Modal
          isOpen={showCompareModal}
          onClose={() => setShowCompareModal(false)}
          title="Side-by-Side Career Comparison"
          description="Directly compare qualifications, salary in India, work type, examinations, and advantages."
          maxWidth="2xl"
        >
          <div className="overflow-x-auto max-h-[70vh]">
            <table className="w-full text-xs text-left text-[var(--text-secondary)] border-collapse">
              <thead>
                <tr className="border-b border-dark-border">
                  <th className="p-3 font-semibold text-[var(--text-secondary)] w-36">Attribute</th>
                  {compareList.map((c) => (
                    <th key={c.id} className="p-3 font-bold text-[var(--text-primary)] text-sm">
                      {c.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border">
                <tr>
                  <td className="p-3 font-semibold text-[var(--text-secondary)]">Category</td>
                  {compareList.map((c) => (
                    <td key={c.id} className="p-3 font-medium text-[#252525]">{c.category_name}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[var(--text-secondary)]">Sector &amp; Type</td>
                  {compareList.map((c) => (
                    <td key={c.id} className="p-3">
                      <span className="px-2 py-0.5 rounded bg-[#EEECE6] text-[var(--text-primary)] mr-1.5 font-medium">
                        {c.sector}
                      </span>
                      <span className="text-[var(--text-secondary)]">{c.work_type}</span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[var(--text-secondary)]">Starting Salary (India)</td>
                  {compareList.map((c) => (
                    <td key={c.id} className="p-3 font-bold text-[#252525]">{c.starting_salary || '₹5-8 LPA'}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[var(--text-secondary)]">Experienced Salary</td>
                  {compareList.map((c) => (
                    <td key={c.id} className="p-3 font-bold text-[#252525]">{c.experienced_salary || '₹20-35 LPA'}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[var(--text-secondary)]">Demand Level</td>
                  {compareList.map((c) => (
                    <td key={c.id} className="p-3 font-bold text-[#252525]">{c.demand_level}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[var(--text-secondary)]">Min. Qualification</td>
                  {compareList.map((c) => (
                    <td key={c.id} className="p-3 text-[11px] leading-relaxed">
                      {c.minimum_education || c.educational_qualifications[0]}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[var(--text-secondary)]">Key Entrance Exams</td>
                  {compareList.map((c) => (
                    <td key={c.id} className="p-3 text-[11px]">
                      {c.exams?.map((e) => e.exam_name).join(', ') || 'Direct / Merit'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[var(--text-secondary)]">Top Skills</td>
                  {compareList.map((c) => (
                    <td key={c.id} className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {c.required_skills.slice(0, 4).map((s, idx) => (
                          <span key={idx} className="text-[10px] px-1.5 py-0.5 rounded bg-[#EEECE6] text-[var(--text-secondary)]">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[var(--text-secondary)]">Primary Advantage</td>
                  {compareList.map((c) => (
                    <td key={c.id} className="p-3 text-[11px] text-[#252525]">
                      {c.advantages?.[0] || 'High impact career'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </Modal>
      )}
    </div>
  );
};
