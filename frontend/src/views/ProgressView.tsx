import React, { useEffect, useState } from 'react';
import { TrendingUp, Flame, Award, CheckCircle2, ShieldCheck, Star, Users, Rocket, Compass, BookOpen, Lock } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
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
import { ProgressBar } from '../components/common/ProgressBar';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

export const ProgressView: React.FC = () => {
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const [learningDash, setLearningDash] = useState<any | null>(null);
  const [historyData, setHistoryData] = useState<{ assessments: any[]; quiz_attempts: any[] }>({
    assessments: [],
    quiz_attempts: [],
  });
  const [savedCourses, setSavedCourses] = useState<any[]>([]);

  useEffect(() => {
    if (!isAuthenticated) return;
    api.getMyLearningDashboard().then(setLearningDash).catch(() => {});
    api.getCareerAssessmentHistory().then(setHistoryData).catch(() => {});
    api.getSavedCourses().then(setSavedCourses).catch(() => {});
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] max-w-lg mx-auto p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#EEECE6] border border-brand-500/20 flex items-center justify-center text-[#252525] mb-5 shadow-lg shadow-brand-500/10">
          <Lock className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Private Growth Tracker</h2>
        <p className="text-sm text-[var(--text-secondary)] mb-6 leading-relaxed">
          Your learning milestones, assessment scores, and reputation tiers are strictly private to your account. Sign in to view your progress.
        </p>
        <div className="flex gap-3">
          <Button variant="primary" size="md" onClick={() => openAuthModal('signin')} icon={<ShieldCheck className="w-4 h-4" />}>
            Sign In to View Progress
          </Button>
          <Button variant="outline" size="md" onClick={() => openAuthModal('signup')}>
            Create Account
          </Button>
        </div>
      </div>
    );
  }

  const points = user?.profile?.reputation_points || 10;
  const currentTier = user?.profile?.reputation_level || 'Newcomer';

  const tiers = [
    { name: 'Newcomer', minPoints: 0, maxPoints: 50, color: 'text-[var(--text-secondary)]' },
    { name: 'Active Member', minPoints: 51, maxPoints: 150, color: 'text-[#252525]' },
    { name: 'Contributor', minPoints: 151, maxPoints: 300, color: 'text-[#252525]' },
    { name: 'Mentor', minPoints: 301, maxPoints: 600, color: 'text-[#252525]' },
    { name: 'Community Leader', minPoints: 601, maxPoints: 1000, color: 'text-[#686761]' },
  ];

  const currentTierObj = tiers.find((t) => t.name === currentTier) || tiers[0];
  const nextTierObj = tiers[tiers.indexOf(currentTierObj) + 1] || currentTierObj;

  const pointsNeeded = Math.max(0, nextTierObj.minPoints - points);
  const progressToNext = Math.min(100, Math.round(((points - currentTierObj.minPoints) / Math.max(1, nextTierObj.minPoints - currentTierObj.minPoints)) * 100));

  const reputationRules = [
    { action: 'Email Verification', pts: '+10 Points', icon: <CheckCircle2 className="w-4 h-4 text-[#252525]" /> },
    { action: 'Complete Career Assessment', pts: '+20 Points', icon: <Compass className="w-4 h-4 text-[#252525]" /> },
    { action: 'Rate Academic Subjects', pts: '+15 Points', icon: <BookOpen className="w-4 h-4 text-[#252525]" /> },
    { action: 'Join a Peer Community', pts: '+5 Points', icon: <Users className="w-4 h-4 text-[#252525]" /> },
    { action: 'Post Technical Forum Question', pts: '+5 Points', icon: <Star className="w-4 h-4 text-[#686761]" /> },
    { action: 'Answer Questions & Help Peers', pts: '+10 Points', icon: <Award className="w-4 h-4 text-[#252525]" /> },
    { action: 'Response Marked as Best Answer', pts: '+25 Points', icon: <Flame className="w-4 h-4 text-[#686761]" /> },
    { action: 'Deploy Project to Cloud Edge', pts: '+20 Points', icon: <Rocket className="w-4 h-4 text-[#252525]" /> },
  ];

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto p-4 sm:p-8">
      {/* Header */}
      <div className="border-b border-dark-border pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEECE6] border border-[#E2E0D9] text-[#252525] text-xs font-semibold mb-2">
          <TrendingUp className="w-3.5 h-3.5 text-[#252525]" />
          <span>Student Growth System</span>
        </div>
        <h1 className="font-serif-editorial text-2xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Learning & Reputation Progress
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
          Earn student reputation points by contributing to discussions, guiding newcomers, taking career assessments, and building cloud projects.
        </p>
      </div>

      {/* Hero Reputation Card */}
      <Card className="bg-gradient-to-r from-purple-950/40 via-dark-card to-dark-surface border-[#D5D2C9] p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#EEECE6] border border-[#D5D2C9] flex items-center justify-center text-[#252525] shadow-glow-purple shrink-0">
              <Flame className="w-8 h-8" />
            </div>
            <div>
              <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block">
                Current Standing
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] flex items-center gap-3 mt-0.5">
                <span>{currentTier}</span>
                <Badge variant="cyan">{points} Reputation Points</Badge>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {pointsNeeded > 0 ? (
                  <>Earn <strong>{pointsNeeded} more points</strong> to reach <strong>{nextTierObj.name}</strong> status.</>
                ) : (
                  <>Maximum platform leadership status achieved!</>
                )}
              </p>
            </div>
          </div>

          <div className="w-full md:w-64 bg-dark-surface/90 border border-dark-border rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-[var(--text-secondary)]">Progress to {nextTierObj.name}</span>
              <span className="font-bold text-[#252525]">{progressToNext}%</span>
            </div>
            <div className="w-full bg-[#EEECE6] h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-brand-500 to-brand-cyan h-full transition-all duration-500"
                style={{ width: `${progressToNext}%` }}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Tier Roadmap Progression */}
      <div>
        <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider mb-4 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#252525]" />
          <span>Reputation Tier Roadmap</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {tiers.map((tier) => {
            const isUnlocked = points >= tier.minPoints;
            const isCurrent = tier.name === currentTier;
            return (
              <Card
                key={tier.name}
                className={`p-4 flex flex-col justify-between ${
                  isCurrent ? 'border-brand-cyan shadow-glow-cyan' : isUnlocked ? 'border-[#E2E0D9]' : 'opacity-60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-xs font-bold ${tier.color}`}>{tier.name}</span>
                    {isUnlocked && <CheckCircle2 className="w-4 h-4 text-[#252525]" />}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] font-semibold mb-1">
                    {tier.minPoints}+ Points
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {tier.name === 'Newcomer' && 'Starting tier with full access to guidance & channels.'}
                    {tier.name === 'Active Member' && 'Unlocked community posting & project listings.'}
                    {tier.name === 'Contributor' && 'Recognized forum answerer & trusted student.'}
                    {tier.name === 'Mentor' && 'Eligible to offer verified 1-on-1 student guidance.'}
                    {tier.name === 'Community Leader' && 'Highest honor: platform moderator & curator.'}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* How to Earn Reputation Points */}
      <div>
        <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider mb-4 flex items-center gap-2">
          <Award className="w-4 h-4 text-[#686761]" />
          <span>Reputation Reward Matrix</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {reputationRules.map((rule, idx) => (
            <Card key={idx} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-dark-surface border border-dark-border shrink-0">
                  {rule.icon}
                </div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">{rule.action}</div>
              </div>
              <Badge variant="emerald" className="shrink-0">{rule.pts}</Badge>
            </Card>
          ))}
        </div>
      </div>

      {/* RIASEC Profile & Assessment Score Progression Over Time */}
      <div className="space-y-6 pt-4 border-t border-[#E2E0D9]">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-[#252525]">Score Progression Over Time</h4>
                <p className="text-xs text-[#686761]">Tracks top career match, aptitude, and timed skill quiz scores across retakes</p>
              </div>
              <Badge variant="outline">{historyData.assessments.length} Assessments</Badge>
            </div>
            {historyData.assessments.length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={historyData.assessments.map((a, idx) => ({
                      attempt: `#${idx + 1}`,
                      date: new Date(a.completed_at).toLocaleDateString(),
                      topMatch: Number(a.top_recommendations?.[0]?.match_percentage ?? 0),
                      skillOrAptitude: Number(a.skill_quiz_score ?? a.aptitude_score ?? 0),
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E0D9" />
                    <XAxis dataKey="attempt" tick={{ fontSize: 11, fill: '#686761' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#686761' }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="topMatch" name="Top Career Match %" stroke="#252525" fill="#EEECE6" strokeWidth={2} />
                    <Area type="monotone" dataKey="skillOrAptitude" name="Aptitude / Skill %" stroke="#686761" fill="#F5F4F0" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-[#92918A] py-8 text-center">
                Complete your first Career &amp; RIASEC Assessment to track score changes across retakes.
              </p>
            )}
          </Card>

          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-[#252525]">Latest Holland RIASEC Profile</h4>
                <p className="text-xs text-[#686761]">Realistic, Investigative, Artistic, Social, Enterprising &amp; Conventional breakdown</p>
              </div>
            </div>
            {historyData.assessments.length > 0 && historyData.assessments[historyData.assessments.length - 1]?.riasec_scores ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={Object.entries(
                      historyData.assessments[historyData.assessments.length - 1].riasec_scores
                    ).map(([dim, val]) => ({ dimension: dim, score: Number(val) }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E0D9" />
                    <XAxis dataKey="dimension" tick={{ fontSize: 10, fill: '#686761' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#686761' }} />
                    <Tooltip />
                    <Bar dataKey="score" name="RIASEC %" fill="#252525" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-[#92918A] py-8 text-center">
                No RIASEC profile recorded yet. Take an assessment in Career Guidance to generate your profile.
              </p>
            )}
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5 space-y-3">
            <h4 className="text-sm font-bold text-[#252525]">Timed Skill &amp; Aptitude Quiz History ({historyData.quiz_attempts.length})</h4>
            {historyData.quiz_attempts.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {historyData.quiz_attempts.slice().reverse().map((qa: any) => (
                  <div key={qa.id} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#252525] capitalize">{String(qa.track).replace(/_/g, ' ')}</div>
                      <div className="text-[11px] text-[#686761]">
                        {qa.correct_count}/{qa.total_questions} correct • {new Date(qa.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {qa.placed_level && <Badge variant="outline">{qa.placed_level}</Badge>}
                      <Badge variant="solid">{qa.score_percentage}%</Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#92918A]">No timed aptitude or engineering skill quizzes completed yet.</p>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h4 className="text-sm font-bold text-[#252525]">Curated Course Completion Tracker ({savedCourses.length})</h4>
            {savedCourses.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {savedCourses.map((c: any) => (
                  <div key={c.id} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between text-xs">
                    <div className="truncate pr-2">
                      <div className="font-semibold text-[#252525] truncate">{c.title}</div>
                      <div className="text-[11px] text-[#686761]">{c.provider?.name} • {c.difficulty}</div>
                    </div>
                    <Badge variant={c.user_status === 'completed' ? 'solid' : 'outline'}>
                      {c.user_status === 'completed' ? 'Completed' : c.user_status === 'started' ? 'Started' : 'Saved'}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#92918A]">Save or start curated courses in Certified Courses to track completion here.</p>
            )}
          </Card>
        </div>
      </div>

      {/* Synced Interactive Learning & Quiz Progress */}
      {learningDash && (
        <div className="space-y-6 pt-4 border-t border-[#E2E0D9]">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="text-xs text-[#686761]">Enrolled Courses</div>
              <div className="text-2xl font-bold text-[#252525] mt-1">{learningDash.enrolled_courses?.length || 0}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[#686761]">Completed Courses</div>
              <div className="text-2xl font-bold text-[#252525] mt-1">{learningDash.completed_courses?.length || 0}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[#686761]">Overall Learning Progress</div>
              <div className="mt-2">
                <ProgressBar value={learningDash.overall_progress_percentage || 0} showPercentage size="md" />
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[#686761]">Learning Streak</div>
              <div className="text-2xl font-bold text-[#252525] mt-1">{learningDash.learning_streak_days || 0} days</div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="space-y-3">
              <h4 className="text-sm font-semibold text-[#252525]">Recent Quiz Attempts</h4>
              {learningDash.recent_quiz_attempts?.length ? (
                <div className="space-y-2">
                  {learningDash.recent_quiz_attempts.map((a: any) => (
                    <div key={a.id} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between text-xs">
                      <span className="font-medium text-[#252525]">{a.quiz_title}</span>
                      <Badge variant={a.passed ? 'solid' : 'muted'}>
                        {a.percentage}% ({a.passed ? 'Passed' : 'Retry'})
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#92918A]">No quiz attempts recorded yet.</p>
              )}
            </Card>

            <Card className="space-y-3">
              <h4 className="text-sm font-semibold text-[#252525]">Recently Accessed Lessons &amp; Followed Creators</h4>
              {learningDash.recently_accessed_lessons?.length ? (
                <div className="space-y-2">
                  {learningDash.recently_accessed_lessons.map((l: any) => (
                    <div key={l.lesson_id} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between text-xs">
                      <span className="text-[#252525] truncate">{l.lesson_title}</span>
                      <Badge variant="muted">{l.is_completed ? 'Completed' : 'In Progress'}</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#92918A]">No recent lessons yet.</p>
              )}
              {learningDash.followed_creators?.length > 0 && (
                <div className="pt-2 border-t border-[#E2E0D9] flex flex-wrap gap-1.5">
                  {learningDash.followed_creators.map((fc: any) => (
                    <Badge key={fc.id} variant="outline">{fc.display_name}</Badge>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
