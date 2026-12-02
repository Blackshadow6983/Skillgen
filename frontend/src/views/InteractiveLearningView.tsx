import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  PlayCircle,
  CheckCircle2,
  Circle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Star,
  FileText,
  Code2,
  Award,
  UserPlus,
  UserCheck,
  Flag,
  HelpCircle,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { SearchBar } from '../components/common/SearchBar';
import { ProgressBar } from '../components/common/ProgressBar';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { Modal } from '../components/common/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

function getYoutubeEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{6,})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : null;
}

export const InteractiveLearningView: React.FC = () => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const { success, warning } = useToast();

  const [courses, setCourses] = useState<any[]>([]);
  const [creators, setCreators] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [sort, setSort] = useState('recommended');

  // Active Course Player state
  const [activeCourse, setActiveCourse] = useState<any | null>(null);
  const [activeLesson, setActiveLesson] = useState<any | null>(null);
  const [isLoadingCourse, setIsLoadingCourse] = useState(false);

  // Quiz Runner state
  const [activeQuiz, setActiveQuiz] = useState<any | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, any>>({});
  const [quizResult, setQuizResult] = useState<any | null>(null);
  const [quizHistory, setQuizHistory] = useState<any[]>([]);
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);
  const [practiceMode, setPracticeMode] = useState(false);

  // Review state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const loadDiscovery = async () => {
    setIsLoading(true);
    try {
      const [cRes, crRes] = await Promise.all([
        api.discoverLearningCourses({
          search: search.trim(),
          difficulty: difficulty === 'all' ? '' : difficulty,
          sort,
        }),
        api.listCreators(),
      ]);
      setCourses(cRes);
      setCreators(crRes);
    } catch (err: any) {
      warning('Load Failed', err.message || 'Could not load learning courses.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      loadDiscovery();
    }, 200);
    return () => clearTimeout(t);
  }, [search, difficulty, sort]);

  const openCoursePlayer = async (courseId: string) => {
    setIsLoadingCourse(true);
    try {
      const detail = await api.getLearningCourseDetail(courseId);
      setActiveCourse(detail);
      // Resume from last_lesson_id if available, else first lesson
      const allLessons = (detail.chapters || []).flatMap((ch: any) => ch.lessons || []);
      const resume = detail.enrollment?.last_lesson_id
        ? allLessons.find((l: any) => l.id === detail.enrollment.last_lesson_id)
        : null;
      const firstLesson = resume || allLessons[0] || null;
      setActiveLesson(firstLesson);
      if (firstLesson && isAuthenticated) {
        api.accessLearningLesson(firstLesson.id).catch(() => {});
      }
    } catch (err: any) {
      warning('Course Error', err.message);
    } finally {
      setIsLoadingCourse(false);
    }
  };

  const handleEnroll = async () => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    if (!activeCourse) return;
    try {
      await api.enrollLearningCourse(activeCourse.id);
      const updated = await api.getLearningCourseDetail(activeCourse.id);
      setActiveCourse(updated);
      success('Enrolled!', `You are now enrolled in ${activeCourse.title}.`);
    } catch (err: any) {
      warning('Enrollment Failed', err.message);
    }
  };

  const selectLesson = async (lesson: any) => {
    setActiveLesson(lesson);
    if (isAuthenticated) {
      api.accessLearningLesson(lesson.id).catch(() => {});
    }
  };

  const handleCompleteLesson = async () => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    if (!activeLesson || !activeCourse) return;
    try {
      const res = await api.completeLearningLesson(activeLesson.id);
      const updated = await api.getLearningCourseDetail(activeCourse.id);
      setActiveCourse(updated);
      const allLessons = (updated.chapters || []).flatMap((ch: any) => ch.lessons || []);
      const refreshed = allLessons.find((l: any) => l.id === activeLesson.id);
      if (refreshed) setActiveLesson(refreshed);
      success('Lesson Completed', `Course progress: ${res.progress_percentage}%`);
    } catch (err: any) {
      warning('Progress Error', err.message);
    }
  };

  const handleFollowCreator = async (creatorId: string) => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    try {
      const res = await api.toggleFollowCreator(creatorId);
      setCreators((prev) =>
        prev.map((c) =>
          c.id === creatorId ? { ...c, is_following: res.following, followers_count: res.followers_count } : c
        )
      );
      success(res.following ? 'Following Creator' : 'Unfollowed Creator', '');
    } catch (err: any) {
      warning('Follow Error', err.message);
    }
  };

  const openQuizModal = async (quizId: string) => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    try {
      const [qData, hist] = await Promise.all([
        api.getQuiz(quizId),
        api.getQuizHistory(quizId).catch(() => []),
      ]);
      setActiveQuiz(qData);
      setQuizAnswers({});
      setQuizResult(null);
      setQuizHistory(hist);
    } catch (err: any) {
      warning('Quiz Error', err.message);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    setIsSubmittingQuiz(true);
    try {
      const res = await api.submitQuiz(activeQuiz.id, {
        answers: quizAnswers,
        time_taken_seconds: 60,
        practice_mode: practiceMode,
      });
      setQuizResult(res);
      const hist = await api.getQuizHistory(activeQuiz.id).catch(() => []);
      setQuizHistory(hist);
      success(res.passed ? 'Quiz Passed!' : 'Quiz Submitted', `Score: ${res.percentage}%`);
    } catch (err: any) {
      warning('Submit Error', err.message);
    } finally {
      setIsSubmittingQuiz(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    if (!activeCourse) return;
    try {
      await api.submitCourseReview(activeCourse.id, {
        rating: reviewRating,
        clarity_rating: reviewRating,
        usefulness_rating: reviewRating,
        accuracy_rating: reviewRating,
        comment: reviewComment,
      });
      const updated = await api.getLearningCourseDetail(activeCourse.id);
      setActiveCourse(updated);
      setReviewComment('');
      success('Review Submitted', 'Thank you for rating this course.');
    } catch (err: any) {
      warning('Review Error', err.message);
    }
  };

  const handleReportCourse = async () => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    if (!activeCourse) return;
    try {
      await api.reportLearningContent({
        target_type: 'course',
        target_id: activeCourse.id,
        reason: 'Reported by student for moderation review.',
      });
      success('Report Submitted', 'Administrators have been notified.');
    } catch (err: any) {
      warning('Report Error', err.message);
    }
  };

  // Course Player View
  if (activeCourse) {
    const flatLessons = (activeCourse.chapters || []).flatMap((ch: any) => ch.lessons || []);
    const currentIdx = activeLesson ? flatLessons.findIndex((l: any) => l.id === activeLesson.id) : -1;
    const prevLesson = currentIdx > 0 ? flatLessons[currentIdx - 1] : null;
    const nextLesson = currentIdx >= 0 && currentIdx < flatLessons.length - 1 ? flatLessons[currentIdx + 1] : null;
    const embedUrl = getYoutubeEmbedUrl(activeLesson?.youtube_url);

    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-8 space-y-6 animate-fade-in">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2E0D9] pb-4">
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setActiveCourse(null);
                setActiveLesson(null);
              }}
              icon={<ChevronLeft className="w-4 h-4" />}
            >
              Back to Courses
            </Button>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#252525]">{activeCourse.title}</h1>
              <div className="text-xs text-[#686761]">
                {activeCourse.difficulty} • {activeCourse.estimated_hours}h • By{' '}
                {activeCourse.creator?.display_name || 'SkillGen'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!activeCourse.enrollment?.enrolled ? (
              <Button variant="primary" size="sm" onClick={handleEnroll}>
                Enroll Now
              </Button>
            ) : (
              <div className="w-44">
                <ProgressBar
                  value={activeCourse.enrollment?.progress_percentage || 0}
                  label="Course Progress"
                  showPercentage
                  size="sm"
                />
              </div>
            )}
            <Button variant="ghost" size="sm" onClick={handleReportCourse} title="Report content">
              <Flag className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Player Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Chapters & Quizzes (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            <Card className="p-4 space-y-4">
              <h2 className="text-xs font-semibold text-[#686761] uppercase tracking-wider">
                Course Curriculum
              </h2>
              {(activeCourse.chapters || []).map((ch: any) => (
                <div key={ch.id} className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#252525] px-1">{ch.title}</div>
                  <div className="space-y-1">
                    {(ch.lessons || []).map((l: any) => {
                      const isSel = activeLesson?.id === l.id;
                      return (
                        <button
                          key={l.id}
                          onClick={() => selectLesson(l)}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors border ${
                            isSel
                              ? 'bg-[#252525] text-[#FFFFFF] border-[#252525] font-medium'
                              : 'bg-[#FAF9F6] text-[#686761] border-[#E2E0D9] hover:bg-[#EAE8E1] hover:text-[#252525]'
                          }`}
                        >
                          <span className="truncate flex items-center gap-2">
                            {l.is_completed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Circle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {l.title}
                          </span>
                          <span className="text-[10px] opacity-75 shrink-0">{l.estimated_minutes}m</span>
                        </button>
                      );
                    })}
                  </div>
                  {(ch.quizzes || []).map((qz: any) => (
                    <button
                      key={qz.id}
                      onClick={() => openQuizModal(qz.id)}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between bg-[#EEECE6] border border-[#E2E0D9] text-[#252525] hover:bg-[#EAE8E1] font-medium"
                    >
                      <span className="flex items-center gap-2">
                        <HelpCircle className="w-3.5 h-3.5" />
                        {qz.title}
                      </span>
                      <Badge variant="outline">Quiz</Badge>
                    </button>
                  ))}
                </div>
              ))}
            </Card>
          </div>

          {/* Right: Lesson Player + Notes + Exercises + Reviews (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            {activeLesson ? (
              <Card className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E0D9] pb-4">
                  <div>
                    <Badge variant="muted">Lesson</Badge>
                    <h2 className="text-xl font-bold text-[#252525] mt-1">{activeLesson.title}</h2>
                  </div>
                  <Button
                    variant={activeLesson.is_completed ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={handleCompleteLesson}
                    icon={<CheckCircle2 className="w-4 h-4" />}
                  >
                    {activeLesson.is_completed ? 'Completed' : 'Mark Lesson Completed'}
                  </Button>
                </div>

                {embedUrl && (
                  <div className="aspect-video w-full rounded-xl overflow-hidden border border-[#E2E0D9] bg-[#FAF9F6]">
                    <iframe
                      src={embedUrl}
                      title={activeLesson.title}
                      className="w-full h-full"
                      allowFullScreen
                    />
                  </div>
                )}

                {activeLesson.content_markdown && (
                  <div className="bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-4 space-y-2">
                    <div className="text-xs font-semibold text-[#252525] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      Lesson Notes
                    </div>
                    <p className="text-sm text-[#252525] whitespace-pre-line leading-relaxed">
                      {activeLesson.content_markdown}
                    </p>
                  </div>
                )}

                {activeLesson.code_example && (
                  <div className="bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-4 space-y-2">
                    <div className="text-xs font-semibold text-[#252525] flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5" />
                      Code Example ({activeLesson.code_language || 'code'})
                    </div>
                    <pre className="text-xs font-mono text-[#252525] overflow-x-auto bg-[#FFFFFF] p-3 rounded-lg border border-[#E2E0D9]">
                      <code>{activeLesson.code_example}</code>
                    </pre>
                  </div>
                )}

                {activeLesson.practice_exercise && (
                  <div className="bg-[#EEECE6] border border-[#E2E0D9] rounded-xl p-4 space-y-1.5">
                    <div className="text-xs font-semibold text-[#252525]">Practice Exercise</div>
                    <p className="text-xs text-[#686761] leading-relaxed">
                      {activeLesson.practice_exercise}
                    </p>
                  </div>
                )}

                {activeLesson.materials && activeLesson.materials.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#252525]">Downloadable Resources</div>
                    <div className="flex flex-wrap gap-2">
                      {activeLesson.materials.map((m: any) => (
                        <a
                          key={m.id}
                          href={m.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-[#252525] hover:bg-[#EAE8E1]"
                        >
                          {m.title} ({m.material_type.toUpperCase()})
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Prev / Next Navigation */}
                <div className="flex items-center justify-between pt-4 border-t border-[#E2E0D9]">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!prevLesson}
                    onClick={() => prevLesson && selectLesson(prevLesson)}
                    icon={<ChevronLeft className="w-4 h-4" />}
                  >
                    Previous Lesson
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!nextLesson}
                    onClick={() => nextLesson && selectLesson(nextLesson)}
                    icon={<ChevronRight className="w-4 h-4" />}
                  >
                    Next Lesson
                  </Button>
                </div>
              </Card>
            ) : (
              <EmptyState
                icon={<BookOpen className="w-5 h-5" />}
                title="No Lessons Yet"
                description="Select a chapter quiz or check back soon for lessons."
              />
            )}

            {/* Reviews Section */}
            <Card className="space-y-4">
              <h3 className="text-sm font-semibold text-[#252525]">
                Course Reviews ({activeCourse.review_count || 0})
              </h3>
              <form onSubmit={handleSubmitReview} className="flex flex-col sm:flex-row gap-2">
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl px-3 py-2 text-xs text-[#252525]"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} Stars
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Write a helpful review..."
                  className="flex-1 bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl px-3 py-2 text-xs text-[#252525]"
                />
                <Button type="submit" variant="primary" size="sm">
                  Submit Review
                </Button>
              </form>
            </Card>
          </div>
        </div>

        {/* 7-Type Quiz Runner Modal */}
        {activeQuiz && (
          <Modal
            isOpen={!!activeQuiz}
            onClose={() => setActiveQuiz(null)}
            title={activeQuiz.title}
            description={`Category: ${activeQuiz.quiz_category} • Passing: ${activeQuiz.passing_percentage}% • Attempts used: ${activeQuiz.attempts_used}/${activeQuiz.max_attempts}`}
            maxWidth="2xl"
          >
            <div className="space-y-5 max-h-[70vh] overflow-y-auto pr-2">
              {!quizResult ? (
                <>
                  <div className="flex items-center justify-between bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-3 text-xs">
                    <span className="text-[#686761]">Mode:</span>
                    <button
                      type="button"
                      onClick={() => setPracticeMode(!practiceMode)}
                      className="px-3 py-1 rounded-lg bg-[#252525] text-[#FFFFFF] font-medium"
                    >
                      {practiceMode ? 'Practice Mode (Unlimited)' : 'Graded Assessment Mode'}
                    </button>
                  </div>

                  {(activeQuiz.questions || []).map((q: any, idx: number) => (
                    <div key={q.id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] space-y-3">
                      <div className="flex items-center justify-between text-xs text-[#92918A]">
                        <span>
                          Q{idx + 1} • {q.question_type.replace('_', ' ').toUpperCase()}
                        </span>
                        <span>{q.marks} pts</span>
                      </div>
                      <p className="text-sm font-medium text-[#252525]">{q.question_text}</p>

                      {q.question_type === 'mcq' && Array.isArray(q.options_json) && (
                        <div className="space-y-2">
                          {q.options_json.map((opt: any, oIdx: number) => {
                            const val = typeof opt === 'object' ? opt.index : oIdx;
                            const label = typeof opt === 'object' ? opt.text : opt;
                            const selected = quizAnswers[q.id] === val;
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                onClick={() => setQuizAnswers((p) => ({ ...p, [q.id]: val }))}
                                className={`w-full text-left px-3 py-2 rounded-lg text-xs border ${
                                  selected
                                    ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]'
                                    : 'bg-[#FFFFFF] text-[#252525] border-[#E2E0D9] hover:bg-[#EAE8E1]'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.question_type === 'multi_select' && Array.isArray(q.options_json) && (
                        <div className="space-y-2">
                          {q.options_json.map((opt: string, oIdx: number) => {
                            const arr: number[] = Array.isArray(quizAnswers[q.id]) ? quizAnswers[q.id] : [];
                            const selected = arr.includes(oIdx);
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                onClick={() => {
                                  const next = selected ? arr.filter((x) => x !== oIdx) : [...arr, oIdx];
                                  setQuizAnswers((p) => ({ ...p, [q.id]: next }));
                                }}
                                className={`w-full text-left px-3 py-2 rounded-lg text-xs border ${
                                  selected
                                    ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]'
                                    : 'bg-[#FFFFFF] text-[#252525] border-[#E2E0D9]'
                                }`}
                              >
                                {selected ? '☑ ' : '☐ '}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.question_type === 'true_false' && (
                        <div className="flex gap-2">
                          {[true, false].map((val) => (
                            <button
                              key={String(val)}
                              type="button"
                              onClick={() => setQuizAnswers((p) => ({ ...p, [q.id]: val }))}
                              className={`flex-1 py-2 rounded-lg text-xs border font-medium ${
                                quizAnswers[q.id] === val
                                  ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]'
                                  : 'bg-[#FFFFFF] text-[#252525] border-[#E2E0D9]'
                              }`}
                            >
                              {val ? 'True' : 'False'}
                            </button>
                          ))}
                        </div>
                      )}

                      {(q.question_type === 'fill_blank' || q.question_type === 'short_answer') && (
                        <textarea
                          rows={q.question_type === 'short_answer' ? 3 : 1}
                          value={quizAnswers[q.id] || ''}
                          onChange={(e) => setQuizAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                          placeholder="Type your answer..."
                          className="w-full bg-[#FFFFFF] border border-[#E2E0D9] rounded-lg p-2.5 text-xs text-[#252525]"
                        />
                      )}

                      {q.question_type === 'coding' && (
                        <textarea
                          rows={4}
                          value={quizAnswers[q.id] ?? (q.options_json?.starter_code || '')}
                          onChange={(e) => setQuizAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                          className="w-full bg-[#FFFFFF] border border-[#E2E0D9] rounded-lg p-2.5 text-xs font-mono text-[#252525]"
                        />
                      )}

                      {q.question_type === 'match' && q.options_json?.left && (
                        <div className="space-y-2">
                          {q.options_json.left.map((leftItem: string) => {
                            const currentMap = quizAnswers[q.id] || {};
                            return (
                              <div key={leftItem} className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-mono bg-[#FFFFFF] px-2.5 py-1.5 rounded border border-[#E2E0D9]">
                                  {leftItem}
                                </span>
                                <select
                                  value={currentMap[leftItem] || ''}
                                  onChange={(e) =>
                                    setQuizAnswers((p) => ({
                                      ...p,
                                      [q.id]: { ...(p[q.id] || {}), [leftItem]: e.target.value },
                                    }))
                                  }
                                  className="bg-[#FFFFFF] border border-[#E2E0D9] rounded-lg px-2.5 py-1.5 text-xs text-[#252525]"
                                >
                                  <option value="">Select match...</option>
                                  {(q.options_json.right || []).map((rOpt: string) => (
                                    <option key={rOpt} value={rOpt}>
                                      {rOpt}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}

                  <Button
                    variant="primary"
                    size="lg"
                    isLoading={isSubmittingQuiz}
                    onClick={handleSubmitQuiz}
                    className="w-full"
                  >
                    Submit Quiz
                  </Button>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-between">
                    <div>
                      <div className="text-lg font-bold text-[#252525]">
                        Score: {quizResult.score} / {quizResult.max_score} ({quizResult.percentage}%)
                      </div>
                      <div className="text-xs text-[#686761]">
                        {quizResult.passed ? 'Passed' : 'Did not meet passing score'} (Required:{' '}
                        {quizResult.passing_percentage}%)
                      </div>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => setQuizResult(null)}>
                      Retake Quiz
                    </Button>
                  </div>

                  {(quizResult.breakdown || []).map((b: any, i: number) => (
                    <div key={i} className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] text-xs space-y-1">
                      <div className="flex items-center justify-between font-semibold text-[#252525]">
                        <span>{b.question_text}</span>
                        <span>
                          {b.marks_awarded}/{b.max_marks} pts
                        </span>
                      </div>
                      <div className="text-[#686761]">{b.explanation}</div>
                    </div>
                  ))}
                </div>
              )}

              {quizHistory.length > 0 && (
                <div className="pt-3 border-t border-[#E2E0D9]">
                  <div className="text-xs font-semibold text-[#686761] mb-2">Previous Attempts</div>
                  <div className="flex flex-wrap gap-2">
                    {quizHistory.slice(0, 5).map((h: any) => (
                      <Badge key={h.attempt_id} variant="muted">
                        {h.percentage}% ({h.passed ? 'Passed' : 'Retry'})
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Modal>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-8 space-y-8 animate-fade-in">
      {/* Header */}
      <div className="border-b border-[#E2E0D9] pb-5">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#EEECE6] border border-[#E2E0D9] text-[11px] font-medium text-[#686761] mb-2">
          <BookOpen className="w-3.5 h-3.5 text-[#252525]" />
          <span>Interactive Chapter-Based Learning</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#252525] tracking-tight">
          Interactive Learning &amp; Courses
        </h1>
        <p className="text-xs sm:text-sm text-[#686761] mt-1 max-w-2xl">
          Learn through structured chapters, YouTube lessons, code examples, exercises, and multi-type quizzes aligned to your career goals.
        </p>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search courses by title, skill, or target career..."
          className="flex-1"
        />
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl px-3.5 py-2 text-xs text-[#252525]"
        >
          <option value="all">All Levels</option>
          <option value="Beginner">Beginner</option>
          <option value="Intermediate">Intermediate</option>
          <option value="Advanced">Advanced</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl px-3.5 py-2 text-xs text-[#252525]"
        >
          <option value="recommended">Recommended</option>
          <option value="trending">Trending</option>
          <option value="recent">Recently Published</option>
          <option value="rating">Top Rated</option>
        </select>
      </div>

      {/* Courses Grid */}
      {isLoading || isLoadingCourse ? (
        <LoadingState rows={3} />
      ) : courses.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {courses.map((c) => (
            <Card key={c.id} hover className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="muted">{c.difficulty}</Badge>
                  <span className="text-xs text-[#686761] inline-flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-[#252525]" />
                    {c.avg_rating || 'New'}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-[#252525]">{c.title}</h3>
                <p className="text-xs text-[#686761] line-clamp-2 leading-relaxed">{c.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(c.skills || []).slice(0, 3).map((sk: string, idx: number) => (
                    <span
                      key={idx}
                      className="text-[11px] px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E2E0D9] text-[#686761]"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#92918A]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {c.estimated_hours}h
                  </span>
                  <span>• {c.total_chapters} chapters</span>
                  <span>• {c.total_lessons} lessons</span>
                </div>
              </div>
              <div className="pt-3 border-t border-[#E2E0D9]">
                <Button
                  variant="primary"
                  size="sm"
                  className="w-full"
                  onClick={() => openCoursePlayer(c.id)}
                  icon={<PlayCircle className="w-4 h-4" />}
                >
                  {c.is_enrolled ? 'Continue Learning' : 'Start Course'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="No Matching Courses"
          description="Try adjusting your search query or difficulty filter."
        />
      )}

      {/* Popular Creators */}
      {creators.length > 0 && (
        <section className="space-y-4 pt-4 border-t border-[#E2E0D9]">
          <h2 className="text-lg font-semibold text-[#252525]">Featured Content Creators</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {creators.slice(0, 6).map((cr) => (
              <Card key={cr.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-[#252525] truncate">{cr.display_name}</span>
                    {cr.is_verified && <Award className="w-3.5 h-3.5 text-[#252525] shrink-0" />}
                  </div>
                  <div className="text-[11px] text-[#686761] mt-0.5">
                    Quality: {cr.quality_score || 'New'} • {cr.followers_count} followers
                  </div>
                </div>
                <Button
                  variant={cr.is_following ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => handleFollowCreator(cr.id)}
                  icon={cr.is_following ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                >
                  {cr.is_following ? 'Following' : 'Follow'}
                </Button>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
