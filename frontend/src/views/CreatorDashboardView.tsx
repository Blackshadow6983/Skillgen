import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  CheckCircle2,
  FileText,
  Layers,
  Plus,
  Send,
  Sparkles,
  Star,
  Upload,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

interface CreatorDashboardViewProps {
  activeSection?: string;
  onSwitchToStudent: () => void;
}

export const CreatorDashboardView: React.FC<CreatorDashboardViewProps> = ({
  activeSection = 'cc-overview',
  onSwitchToStudent,
}) => {
  const { user } = useAuth();
  const { success, warning } = useToast();

  const [dashboard, setDashboard] = useState<any>(null);
  const [content, setContent] = useState<{ courses: any[]; videos: any[] }>({ courses: [], videos: [] });
  const [followers, setFollowers] = useState<any>({ total: 0, followers: [] });
  const [reviews, setReviews] = useState<any>({ average_rating: 0, total: 0, reviews: [] });
  const [analytics, setAnalytics] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Forms
  const [courseForm, setCourseForm] = useState({ title: '', description: '', difficulty: 'Beginner', skills: 'Python, Problem Solving', thumbnail_url: '' });
  const [videoForm, setVideoForm] = useState({ title: '', description: '', youtube_url: '', category: 'Engineering & Technology', difficulty: 'Beginner' });
  const [chapterForm, setChapterForm] = useState({ course_id: '', title: '' });
  const [lessonForm, setLessonForm] = useState({ chapter_id: '', title: '', youtube_url: '', content_markdown: '' });
  const [materialForm, setMaterialForm] = useState({ course_id: '', title: '', file_url: '' });
  const [quizForm, setQuizForm] = useState({ course_id: '', title: '', topic: '', content_text: '' });
  const [profileForm, setProfileForm] = useState({ display_name: '', headline: '', bio: '', expertise: '', qualifications: '' });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [dash, cont, foll, rev, an, notifs] = await Promise.all([
        api.getCcDashboard().catch(() => null),
        api.getCcContent().catch(() => ({ courses: [], videos: [] })),
        api.getCcFollowers().catch(() => ({ total: 0, followers: [] })),
        api.getCcReviews().catch(() => ({ average_rating: 0, total: 0, reviews: [] })),
        api.getCcAnalytics().catch(() => null),
        api.getCcNotifications().catch(() => []),
      ]);
      setDashboard(dash);
      setContent(cont || { courses: [], videos: [] });
      setFollowers(foll || { total: 0, followers: [] });
      setReviews(rev || { average_rating: 0, total: 0, reviews: [] });
      setAnalytics(an);
      setNotifications(notifs || []);
      if (dash?.creator) {
        setProfileForm({
          display_name: dash.creator.display_name || '',
          headline: dash.creator.headline || '',
          bio: dash.creator.bio || '',
          expertise: (dash.creator.expertise || []).join(', '),
          qualifications: dash.creator.qualifications || '',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [activeSection]);

  if (loading && !dashboard) {
    return <div className="p-8 text-center text-[#686761]">Loading Content Creator Workspace...</div>;
  }

  const metrics = dashboard?.metrics || {};
  const creator = dashboard?.creator || {};

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.creatorCreateCourse({
        title: courseForm.title,
        description: courseForm.description,
        difficulty: courseForm.difficulty,
        skills: courseForm.skills.split(',').map((s) => s.trim()).filter(Boolean),
        thumbnail_url: courseForm.thumbnail_url || undefined,
      });
      setCourseForm({ title: '', description: '', difficulty: 'Beginner', skills: 'Python, Problem Solving', thumbnail_url: '' });
      success('Course Created', 'Draft course created.');
      loadAll();
    } catch (err: any) {
      warning('Error', err.message);
    }
  };

  const handlePublishVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.creatorPublishVideo(videoForm);
      setVideoForm({ title: '', description: '', youtube_url: '', category: 'Engineering & Technology', difficulty: 'Beginner' });
      success('Video Published', 'Educational video published to your channel.');
      loadAll();
    } catch (err: any) {
      warning('Error', err.message);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>, folder: 'thumbnails' | 'pdfs') => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.uploadLearningFile(file, folder);
      if (folder === 'thumbnails') {
        setCourseForm((prev) => ({ ...prev, thumbnail_url: res.file_url }));
      } else {
        setMaterialForm((prev) => ({ ...prev, file_url: res.file_url }));
      }
      success('Uploaded', `${file.name} uploaded.`);
    } catch (err: any) {
      warning('Upload Failed', err.message);
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-6xl mx-auto">
      {/* CC Workspace Header */}
      <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#252525] text-white flex items-center justify-center font-bold">
            CC
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[#252525]">
                {creator.display_name || user?.profile?.full_name || 'Content Creator Studio'}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EEECE6] border border-[#E2E0D9] text-xs font-medium text-[#252525]">
                Approved CC
              </span>
            </div>
            <p className="text-sm text-[#686761]">
              Independent Content Creator Workspace • Manage courses, chapters, videos, quizzes & followers
            </p>
          </div>
        </div>
        <button
          onClick={onSwitchToStudent}
          className="px-4 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs font-medium text-[#252525] hover:bg-[#EAE8E1]"
        >
          Switch to Student Dashboard
        </button>
      </div>

      {/* OVERVIEW */}
      {activeSection === 'cc-overview' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total Courses', value: metrics.total_courses ?? 0 },
            { label: 'Published Courses', value: metrics.published_courses ?? 0 },
            { label: 'Videos Published', value: metrics.total_videos ?? 0 },
            { label: 'Followers', value: metrics.followers_count ?? 0 },
            { label: 'Total Enrollments', value: metrics.total_enrollments ?? 0 },
            { label: 'Average Rating', value: `${metrics.average_rating ?? 0} / 5` },
            { label: 'Total Reviews', value: metrics.total_reviews ?? 0 },
            { label: 'Quizzes Created', value: metrics.total_quizzes ?? 0 },
          ].map((k) => (
            <div key={k.label} className="bg-white border border-[#E2E0D9] rounded-xl p-4">
              <p className="text-xs text-[#686761]">{k.label}</p>
              <p className="text-2xl font-bold text-[#252525] mt-1">{k.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* MY CONTENT */}
      {activeSection === 'cc-content' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
              <BookOpen className="w-4 h-4" /> My Courses ({content.courses.length})
            </h2>
            {content.courses.map((c) => (
              <div key={c.id} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#252525]">{c.title}</p>
                  <p className="text-xs text-[#686761]">{c.difficulty} • {c.chapters?.length || 0} chapters • {c.moderation_status}</p>
                </div>
                {!c.is_published && (
                  <button
                    onClick={() => api.creatorSubmitCourse(c.id).then(() => { success('Published', 'Course published.'); loadAll(); })}
                    className="px-3 py-1.5 rounded bg-[#252525] text-white text-xs"
                  >
                    Publish Course
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
              <Video className="w-4 h-4" /> My Videos ({content.videos.length})
            </h2>
            {content.videos.map((v) => (
              <div key={v.id} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#252525]">{v.title}</p>
                  <p className="text-xs text-[#686761]">{v.category} • {v.moderation_status}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* UPLOAD VIDEO */}
      {activeSection === 'cc-upload-video' && (
        <form onSubmit={handlePublishVideo} className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <Video className="w-4 h-4" /> Publish Educational Video
          </h2>
          <input
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Video Title"
            value={videoForm.title}
            onChange={(e) => setVideoForm({ ...videoForm, title: e.target.value })}
          />
          <input
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="YouTube Video URL"
            value={videoForm.youtube_url}
            onChange={(e) => setVideoForm({ ...videoForm, youtube_url: e.target.value })}
          />
          <textarea
            rows={3}
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Description"
            value={videoForm.description}
            onChange={(e) => setVideoForm({ ...videoForm, description: e.target.value })}
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
            Publish Video
          </button>
        </form>
      )}

      {/* MY COURSES */}
      {activeSection === 'cc-courses' && (
        <form onSubmit={handleCreateCourse} className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <Plus className="w-4 h-4" /> Create New Course
          </h2>
          <input
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Course Title"
            value={courseForm.title}
            onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
          />
          <textarea
            required
            rows={3}
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Course Description"
            value={courseForm.description}
            onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              value={courseForm.difficulty}
              onChange={(e) => setCourseForm({ ...courseForm, difficulty: e.target.value })}
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
            <input
              className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Skills (comma-separated)"
              value={courseForm.skills}
              onChange={(e) => setCourseForm({ ...courseForm, skills: e.target.value })}
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#252525] cursor-pointer">
            <Upload className="w-4 h-4" /> Upload Thumbnail
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadFile(e, 'thumbnails')} />
          </label>
          <div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
              Create Draft Course
            </button>
          </div>
        </form>
      )}

      {/* COURSE CHAPTERS & LESSONS */}
      {activeSection === 'cc-chapters' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.creatorAddChapter(chapterForm.course_id, { title: chapterForm.title });
              setChapterForm({ ...chapterForm, title: '' });
              success('Chapter Added', 'Chapter added to course.');
              loadAll();
            }}
            className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3"
          >
            <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
              <Layers className="w-4 h-4" /> Add Course Chapter
            </h2>
            <select
              required
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              value={chapterForm.course_id}
              onChange={(e) => setChapterForm({ ...chapterForm, course_id: e.target.value })}
            >
              <option value="">Select Course</option>
              {content.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <input
              required
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Chapter Title"
              value={chapterForm.title}
              onChange={(e) => setChapterForm({ ...chapterForm, title: e.target.value })}
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
              Add Chapter
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.creatorAddLesson(lessonForm.chapter_id, {
                title: lessonForm.title,
                youtube_url: lessonForm.youtube_url || undefined,
                content_markdown: lessonForm.content_markdown,
              });
              setLessonForm({ ...lessonForm, title: '', youtube_url: '', content_markdown: '' });
              success('Lesson Added', 'Lesson added to chapter.');
              loadAll();
            }}
            className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3"
          >
            <h2 className="text-base font-semibold text-[#252525]">Add Lesson to Chapter</h2>
            <select
              required
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              value={lessonForm.chapter_id}
              onChange={(e) => setLessonForm({ ...lessonForm, chapter_id: e.target.value })}
            >
              <option value="">Select Chapter</option>
              {content.courses.flatMap((c) =>
                (c.chapters || []).map((ch: any) => (
                  <option key={ch.id} value={ch.id}>{c.title} — {ch.title}</option>
                ))
              )}
            </select>
            <input
              required
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Lesson Title"
              value={lessonForm.title}
              onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
            />
            <input
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="YouTube URL (optional)"
              value={lessonForm.youtube_url}
              onChange={(e) => setLessonForm({ ...lessonForm, youtube_url: e.target.value })}
            />
            <textarea
              rows={2}
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Lesson notes (Markdown)"
              value={lessonForm.content_markdown}
              onChange={(e) => setLessonForm({ ...lessonForm, content_markdown: e.target.value })}
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
              Add Lesson
            </button>
          </form>
        </div>
      )}

      {/* LEARNING MATERIALS */}
      {activeSection === 'cc-materials' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.creatorAttachMaterial(materialForm.course_id, {
              title: materialForm.title,
              file_url: materialForm.file_url,
              material_type: 'pdf',
            });
            setMaterialForm({ course_id: '', title: '', file_url: '' });
            success('Material Attached', 'PDF/Resource attached to course.');
          }}
          className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3"
        >
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <FileText className="w-4 h-4" /> Attach Learning Material
          </h2>
          <select
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            value={materialForm.course_id}
            onChange={(e) => setMaterialForm({ ...materialForm, course_id: e.target.value })}
          >
            <option value="">Select Course</option>
            {content.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <input
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Material Title"
            value={materialForm.title}
            onChange={(e) => setMaterialForm({ ...materialForm, title: e.target.value })}
          />
          <label className="inline-flex items-center gap-2 text-xs text-[#252525] cursor-pointer">
            <Upload className="w-4 h-4" /> Upload PDF / Resource
            <input type="file" className="hidden" onChange={(e) => handleUploadFile(e, 'pdfs')} />
          </label>
          <input
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="File URL"
            value={materialForm.file_url}
            onChange={(e) => setMaterialForm({ ...materialForm, file_url: e.target.value })}
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
            Attach Material
          </button>
        </form>
      )}

      {/* QUIZ MANAGEMENT */}
      {activeSection === 'cc-quizzes' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const qz = await api.createQuiz({ course_id: quizForm.course_id, title: quizForm.title, quiz_category: 'course' });
            if (quizForm.content_text.trim()) {
              await api.generateAiQuizQuestions(qz.id, {
                topic: quizForm.topic || quizForm.title,
                content_text: quizForm.content_text,
                difficulty: 'Intermediate',
                num_questions: 3,
              });
            }
            setQuizForm({ course_id: '', title: '', topic: '', content_text: '' });
            success('Quiz Created', 'Quiz and AI draft questions created.');
            loadAll();
          }}
          className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3"
        >
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> Quiz Management & AI Question Generator
          </h2>
          <select
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            value={quizForm.course_id}
            onChange={(e) => setQuizForm({ ...quizForm, course_id: e.target.value })}
          >
            <option value="">Select Course</option>
            {content.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <input
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Quiz Title"
            value={quizForm.title}
            onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })}
          />
          <textarea
            rows={3}
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Source notes for AI question generation (optional)..."
            value={quizForm.content_text}
            onChange={(e) => setQuizForm({ ...quizForm, content_text: e.target.value })}
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
            Create Quiz
          </button>
        </form>
      )}

      {/* FOLLOWERS */}
      {activeSection === 'cc-followers' && (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <Users className="w-4 h-4" /> Followers ({followers.total})
          </h2>
          {(followers.followers || []).length === 0 ? (
            <p className="text-sm text-[#686761]">No followers yet.</p>
          ) : (
            followers.followers.map((f: any) => (
              <div key={f.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex justify-between text-xs">
                <span className="font-medium text-[#252525]">{f.name}</span>
                <span className="text-[#686761]">{new Date(f.followed_at).toLocaleDateString()}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* RATINGS & REVIEWS */}
      {activeSection === 'cc-reviews' && (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <Star className="w-4 h-4" /> Ratings & Reviews ({reviews.average_rating} avg • {reviews.total} total)
          </h2>
          {(reviews.reviews || []).length === 0 ? (
            <p className="text-sm text-[#686761]">No student reviews yet.</p>
          ) : (
            reviews.reviews.map((r: any) => (
              <div key={r.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs space-y-1">
                <div className="flex justify-between font-semibold text-[#252525]">
                  <span>{r.course_title}</span>
                  <span>{r.rating} / 5</span>
                </div>
                {r.comment && <p className="text-[#686761]">{r.comment}</p>}
              </div>
            ))
          )}
        </div>
      )}

      {/* ANALYTICS */}
      {activeSection === 'cc-analytics' && analytics && (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <BarChart3 className="w-4 h-4" /> Creator Analytics
          </h2>
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
              <p className="text-xs text-[#686761]">Enrollments</p>
              <p className="text-xl font-bold text-[#252525]">{analytics.total_enrollments}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
              <p className="text-xs text-[#686761]">Completions</p>
              <p className="text-xl font-bold text-[#252525]">{analytics.total_completions}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
              <p className="text-xs text-[#686761]">Completion Rate</p>
              <p className="text-xl font-bold text-[#252525]">{analytics.completion_rate}%</p>
            </div>
          </div>
        </div>
      )}

      {/* CREATOR PROFILE */}
      {activeSection === 'cc-profile' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.updateCcProfile({
              display_name: profileForm.display_name,
              headline: profileForm.headline,
              bio: profileForm.bio,
              expertise: profileForm.expertise.split(',').map((s) => s.trim()).filter(Boolean),
              qualifications: profileForm.qualifications,
            });
            success('Profile Saved', 'Creator profile updated.');
            loadAll();
          }}
          className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3"
        >
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <UserCheck className="w-4 h-4" /> Creator Profile
          </h2>
          <input
            required
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Display Name"
            value={profileForm.display_name}
            onChange={(e) => setProfileForm({ ...profileForm, display_name: e.target.value })}
          />
          <input
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Headline"
            value={profileForm.headline}
            onChange={(e) => setProfileForm({ ...profileForm, headline: e.target.value })}
          />
          <textarea
            rows={3}
            className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
            placeholder="Bio"
            value={profileForm.bio}
            onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
            Save Creator Profile
          </button>
        </form>
      )}

      {/* NOTIFICATIONS */}
      {activeSection === 'cc-notifications' && (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-2">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <Bell className="w-4 h-4" /> Creator Notifications
          </h2>
          {notifications.length === 0 ? (
            <p className="text-sm text-[#686761]">No notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs">
                <div className="font-semibold text-[#252525]">{n.title}</div>
                <div className="text-[#686761]">{n.message}</div>
              </div>
            ))
          )}
        </div>
      )}

      {/* SETTINGS */}
      {activeSection === 'cc-settings' && (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Content Creator Workspace Settings
          </h2>
          <p className="text-sm text-[#686761]">
            Your Content Creator (CC) role is active alongside your Student role. Switch workspaces anytime from the top bar.
          </p>
          <button
            onClick={onSwitchToStudent}
            className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium flex items-center gap-2"
          >
            <Send className="w-4 h-4" /> Return to Student Dashboard
          </button>
        </div>
      )}
    </div>
  );
};
