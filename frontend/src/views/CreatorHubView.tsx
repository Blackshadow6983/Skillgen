import React, { useEffect, useState } from 'react';
import {
  Video,
  Plus,
  Sparkles,
  CheckCircle2,
  XCircle,
  Send,
  Upload,
  Award,
  BookOpen,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

export const CreatorHubView: React.FC = () => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const { success, warning } = useToast();

  const [isLoading, setIsLoading] = useState(true);
  const [studio, setStudio] = useState<any | null>(null);

  // Apply as Creator state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [expertise, setExpertise] = useState('Python, Cloud Computing');
  const [qualifications, setQualifications] = useState('');

  // Create Course state
  const [courseTitle, setCourseTitle] = useState('');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseDifficulty, setCourseDifficulty] = useState('Beginner');
  const [courseSkills, setCourseSkills] = useState('Python, Problem Solving');
  const [thumbnailUrl, setThumbnailUrl] = useState('');

  // Chapter / Lesson / Quiz / AI state
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [chapterTitle, setChapterTitle] = useState('');
  const [selectedChapterId, setSelectedChapterId] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonYoutube, setLessonYoutube] = useState('');
  const [lessonContent, setLessonContent] = useState('');

  const [selectedQuizId, setSelectedQuizId] = useState('');
  const [aiTopic, setAiTopic] = useState('');
  const [aiContent, setAiContent] = useState('');
  const [pendingQuestions, setPendingQuestions] = useState<any[]>([]);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  const loadStudio = async () => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }
    try {
      const res = await api.getMyCreatorStudio();
      setStudio(res);
      if (res.courses?.length && !selectedCourseId) {
        setSelectedCourseId(res.courses[0].id);
        if (res.courses[0].chapters?.length) setSelectedChapterId(res.courses[0].chapters[0].id);
        if (res.courses[0].quizzes?.length) setSelectedQuizId(res.courses[0].quizzes[0].id);
      }
    } catch {
      setStudio(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStudio();
  }, [isAuthenticated]);

  const handleApplyCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.applyAsCreator({
        display_name: displayName,
        bio,
        expertise: expertise.split(',').map((s) => s.trim()).filter(Boolean),
        skills: expertise.split(',').map((s) => s.trim()).filter(Boolean),
        qualifications,
      });
      success('Creator Profile Created', 'Your profile has been submitted for verification.');
      loadStudio();
    } catch (err: any) {
      warning('Application Error', err.message);
    }
  };

  const handleUploadThumbnail = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.uploadLearningFile(file, 'thumbnails');
      setThumbnailUrl(res.file_url);
      success('Thumbnail Uploaded', `Stored via ${res.storage}`);
    } catch (err: any) {
      warning('Upload Error', err.message);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.creatorCreateCourse({
        title: courseTitle,
        description: courseDesc,
        thumbnail_url: thumbnailUrl || undefined,
        difficulty: courseDifficulty,
        skills: courseSkills.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setCourseTitle('');
      setCourseDesc('');
      setSelectedCourseId(created.id);
      success('Draft Course Created', 'Add chapters, lessons, and quizzes, then submit for moderation.');
      loadStudio();
    } catch (err: any) {
      warning('Create Course Failed', err.message);
    }
  };

  const handleAddChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !chapterTitle.trim()) return;
    try {
      const ch = await api.creatorAddChapter(selectedCourseId, { title: chapterTitle });
      setSelectedChapterId(ch.id);
      setChapterTitle('');
      success('Chapter Added', ch.title);
      loadStudio();
    } catch (err: any) {
      warning('Chapter Error', err.message);
    }
  };

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChapterId || !lessonTitle.trim()) return;
    try {
      await api.creatorAddLesson(selectedChapterId, {
        title: lessonTitle,
        youtube_url: lessonYoutube || undefined,
        content_markdown: lessonContent || undefined,
      });
      setLessonTitle('');
      setLessonYoutube('');
      setLessonContent('');
      success('Lesson Added', 'Lesson added to chapter.');
      loadStudio();
    } catch (err: any) {
      warning('Lesson Error', err.message);
    }
  };

  const handleCreateQuiz = async () => {
    if (!selectedCourseId) return;
    try {
      const q = await api.createQuiz({
        course_id: selectedCourseId,
        chapter_id: selectedChapterId || null,
        title: `Assessment (${new Date().toLocaleDateString()})`,
        quiz_category: 'chapter',
      });
      setSelectedQuizId(q.id);
      success('Quiz Created', 'Now add questions manually or generate with AI.');
      loadStudio();
    } catch (err: any) {
      warning('Quiz Error', err.message);
    }
  };

  const handleGenerateAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuizId) {
      warning('Select Quiz', 'Create or select a quiz first.');
      return;
    }
    setIsGeneratingAi(true);
    try {
      const res = await api.generateAiQuizQuestions(selectedQuizId, {
        topic: aiTopic,
        content_text: aiContent,
        difficulty: 'Beginner',
        num_questions: 3,
      });
      setPendingQuestions(res.pending_questions || []);
      success(
        'AI Questions Generated (Pending Review)',
        `Provider: ${res.provider_used}. Approve questions below before publishing.`
      );
    } catch (err: any) {
      warning('AI Generation Error', err.message);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleReviewAiQuestion = async (questionId: string, status: 'approved' | 'rejected') => {
    try {
      await api.reviewAiQuestion(questionId, { approval_status: status });
      setPendingQuestions((prev) => prev.filter((q) => q.id !== questionId));
      success(`Question ${status}`, '');
    } catch (err: any) {
      warning('Review Error', err.message);
    }
  };

  const handleSubmitCourse = async (courseId: string) => {
    try {
      const res = await api.creatorSubmitCourse(courseId);
      success(
        res.is_published ? 'Course Published!' : 'Submitted for Moderation',
        `Status: ${res.moderation_status}`
      );
      loadStudio();
    } catch (err: any) {
      warning('Submit Error', err.message);
    }
  };

  if (isLoading) return <LoadingState rows={3} />;

  if (!isAuthenticated) {
    return (
      <div className="max-w-4xl mx-auto p-4 sm:p-8">
        <EmptyState
          icon={<Video className="w-5 h-5" />}
          title="Sign in to access Content Creator Hub"
          description="Apply as a SkillGen Content Creator to publish courses, YouTube lessons, downloadable PDFs, and AI-assisted quizzes."
          action={
            <Button variant="primary" size="sm" onClick={() => openAuthModal('signin')}>
              Sign In
            </Button>
          }
        />
      </div>
    );
  }

  if (!studio) {
    return (
      <div className="max-w-3xl mx-auto p-4 sm:p-8 space-y-6 animate-fade-in">
        <div className="border-b border-[#E2E0D9] pb-4">
          <h1 className="text-2xl font-bold text-[#252525]">Become a Content Creator</h1>
          <p className="text-xs text-[#686761] mt-1">
            Create your creator profile to publish structured courses, videos, and quizzes.
          </p>
        </div>

        <Card>
          <form onSubmit={handleApplyCreator} className="space-y-4">
            <Input
              label="Creator Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Aryan's Tech Lab"
              required
            />
            <Input
              label="Expertise & Skills (comma separated)"
              value={expertise}
              onChange={(e) => setExpertise(e.target.value)}
            />
            <Input
              label="Qualifications / Background"
              value={qualifications}
              onChange={(e) => setQualifications(e.target.value)}
              placeholder="e.g. B.Tech CS, AWS Certified"
            />
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#686761]">Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-3 text-sm text-[#252525]"
              />
            </div>
            <Button type="submit" variant="primary" size="md">
              Create Creator Profile
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-8 space-y-6 animate-fade-in">
      <div className="border-b border-[#E2E0D9] pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#252525]">
            Creator Studio — {studio.creator.display_name}
          </h1>
          <p className="text-xs text-[#686761] mt-1">
            Quality Score: {studio.creator.quality_score} • Followers: {studio.creator.followers_count}
          </p>
        </div>
        <Badge variant={studio.creator.is_verified ? 'solid' : 'muted'} size="md">
          <Award className="w-3.5 h-3.5" />
          {studio.creator.is_verified ? 'Verified Creator' : `Status: ${studio.creator.verification_status}`}
        </Badge>
      </div>

      {/* Create Course & Curriculum Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <BookOpen className="w-4 h-4" /> Create New Course
          </h2>
          <form onSubmit={handleCreateCourse} className="space-y-3">
            <Input
              label="Course Title"
              value={courseTitle}
              onChange={(e) => setCourseTitle(e.target.value)}
              placeholder="e.g. FastAPI Backend Mastery"
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-[#686761] block mb-1">Difficulty</label>
                <select
                  value={courseDifficulty}
                  onChange={(e) => setCourseDifficulty(e.target.value)}
                  className="w-full bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl px-3 py-2 text-xs text-[#252525]"
                >
                  <option>Beginner</option>
                  <option>Intermediate</option>
                  <option>Advanced</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[#686761] block mb-1">Thumbnail Upload</label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] text-xs text-[#252525] cursor-pointer hover:bg-[#EAE8E1]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{thumbnailUrl ? 'Uploaded' : 'Upload Image'}</span>
                  <input type="file" accept="image/*" onChange={handleUploadThumbnail} className="hidden" />
                </label>
              </div>
            </div>
            <Input
              label="Skills (comma separated)"
              value={courseSkills}
              onChange={(e) => setCourseSkills(e.target.value)}
            />
            <textarea
              rows={3}
              value={courseDesc}
              onChange={(e) => setCourseDesc(e.target.value)}
              placeholder="Course description..."
              required
              className="w-full bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-3 text-xs text-[#252525]"
            />
            <Button type="submit" variant="primary" size="sm" icon={<Plus className="w-3.5 h-3.5" />}>
              Save Draft Course
            </Button>
          </form>
        </Card>

        {/* My Courses & Publish */}
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-[#252525]">Your Courses ({studio.courses.length})</h2>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {studio.courses.map((c: any) => (
              <div
                key={c.id}
                onClick={() => {
                  setSelectedCourseId(c.id);
                  if (c.chapters?.length) setSelectedChapterId(c.chapters[0].id);
                  if (c.quizzes?.length) setSelectedQuizId(c.quizzes[0].id);
                }}
                className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between gap-2 ${
                  selectedCourseId === c.id ? 'bg-[#FAF9F6] border-[#252525]' : 'bg-[#FFFFFF] border-[#E2E0D9]'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-[#252525]">{c.title}</div>
                  <div className="text-[11px] text-[#686761]">
                    {c.moderation_status} • {c.chapters?.length || 0} chapters
                  </div>
                </div>
                {!c.is_published && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSubmitCourse(c.id);
                    }}
                    icon={<Send className="w-3 h-3" />}
                  >
                    Submit
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Chapter, Lesson & AI Quiz Review */}
      {selectedCourseId && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="space-y-4">
            <h3 className="text-sm font-semibold text-[#252525]">Add Chapter &amp; Lesson</h3>
            <form onSubmit={handleAddChapter} className="flex gap-2">
              <input
                type="text"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder="New chapter title..."
                className="flex-1 bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl px-3 py-2 text-xs text-[#252525]"
              />
              <Button type="submit" variant="secondary" size="sm">
                Add Chapter
              </Button>
            </form>

            {selectedChapterId && (
              <form onSubmit={handleAddLesson} className="space-y-2.5 pt-3 border-t border-[#E2E0D9]">
                <Input
                  label="Lesson Title"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="e.g. 1.1 Introduction"
                  required
                />
                <Input
                  label="YouTube Video URL"
                  value={lessonYoutube}
                  onChange={(e) => setLessonYoutube(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                />
                <textarea
                  rows={3}
                  value={lessonContent}
                  onChange={(e) => setLessonContent(e.target.value)}
                  placeholder="Lesson text tutorial / notes..."
                  className="w-full bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-2.5 text-xs text-[#252525]"
                />
                <Button type="submit" variant="primary" size="sm">
                  Add Lesson
                </Button>
              </form>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#252525] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> AI Quiz Generator &amp; Approval
              </h3>
              <Button variant="secondary" size="sm" onClick={handleCreateQuiz}>
                New Quiz
              </Button>
            </div>

            <form onSubmit={handleGenerateAi} className="space-y-2.5">
              <Input
                label="Topic"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="e.g. Python Loops"
                required
              />
              <textarea
                rows={3}
                value={aiContent}
                onChange={(e) => setAiContent(e.target.value)}
                placeholder="Paste chapter notes, tutorial text, or transcript (min 15 chars)..."
                required
                className="w-full bg-[#FAF9F6] border border-[#E2E0D9] rounded-xl p-2.5 text-xs text-[#252525]"
              />
              <Button type="submit" variant="primary" size="sm" isLoading={isGeneratingAi}>
                Generate AI Questions (Draft)
              </Button>
            </form>

            {pendingQuestions.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-[#E2E0D9]">
                <div className="text-xs font-semibold text-[#686761]">
                  Pending Approval ({pendingQuestions.length})
                </div>
                {pendingQuestions.map((pq) => (
                  <div key={pq.id} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] text-xs space-y-2">
                    <div className="font-medium text-[#252525]">{pq.question_text}</div>
                    <div className="flex gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleReviewAiQuestion(pq.id, 'approved')}
                        icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleReviewAiQuestion(pq.id, 'rejected')}
                        icon={<XCircle className="w-3.5 h-3.5" />}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
