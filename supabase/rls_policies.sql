-- =============================================================================
-- SkillGen Platform: Supabase Row Level Security (RLS) Policies
-- Ensures secure data isolation and access control across student profiles,
-- private channels, forum posts, deployments, and saved items.
-- =============================================================================

-- Enable Row Level Security on all user-facing tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_education ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_purposes ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_saved_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_subject_interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE career_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE career_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE mentorship_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE github_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE deployments ENABLE ROW LEVEL SECURITY;
ALTER TABLE guidance_scoring_weights ENABLE ROW LEVEL SECURITY;
ALTER TABLE guidance_quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE guidance_quiz_attempts ENABLE ROW LEVEL SECURITY;

-- 1. USERS & PROFILES
-- Users can view their own record; admins can view all
CREATE POLICY "Users can view own user record"
ON users FOR SELECT
USING (auth.uid() = id);

-- Public profiles are visible to all authenticated students
CREATE POLICY "Profiles are viewable by all authenticated users"
ON user_profiles FOR SELECT
USING (auth.role() = 'authenticated');

-- Users can only modify their own profile
CREATE POLICY "Users can update own profile"
ON user_profiles FOR UPDATE
USING (auth.uid() = user_id);

-- 2. SAVED COURSES & SUBJECT INTERESTS
CREATE POLICY "Users can view own saved courses"
ON user_saved_courses FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own saved courses"
ON user_saved_courses FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own saved courses"
ON user_saved_courses FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own saved courses"
ON user_saved_courses FOR DELETE
USING (auth.uid() = user_id);

CREATE POLICY "Users can view own subject interests"
ON user_subject_interests FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own subject interests"
ON user_subject_interests FOR ALL
USING (auth.uid() = user_id);

-- 3. CAREER ASSESSMENTS & RECOMMENDATIONS
CREATE POLICY "Users can view own career assessments"
ON career_assessments FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create own career assessments"
ON career_assessments FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view own career recommendations"
ON career_recommendations FOR SELECT
USING (auth.uid() = user_id);

-- 4. COMMUNITY MESSAGES & POSTS
CREATE POLICY "Community messages visible to members"
ON community_messages FOR SELECT
USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can post messages"
ON community_messages FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own messages"
ON community_messages FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Discussion posts viewable by all authenticated users"
ON community_posts FOR SELECT
USING (auth.role() = 'authenticated');

CREATE POLICY "Users can create forum posts"
ON community_posts FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- 5. MENTORSHIP
CREATE POLICY "Students and mentors can view their mentorship requests"
ON mentorship_requests FOR SELECT
USING (auth.uid() = student_id OR auth.uid() IN (
    SELECT user_id FROM mentorship_profiles WHERE id = mentor_id
));

-- 6. DEPLOYMENTS (PRIVATE TO STUDENT)
CREATE POLICY "Users can only access their own deployments"
ON deployments FOR ALL
USING (auth.uid() = user_id);

-- 7. P1 SYNOPSIS GUIDANCE QUIZZES & WEIGHTS
CREATE POLICY "Public can read scoring weights"
ON guidance_scoring_weights FOR SELECT
USING (true);

CREATE POLICY "Public can read active guidance quiz questions"
ON guidance_quiz_questions FOR SELECT
USING (is_active = true);

CREATE POLICY "Users can view own guidance quiz attempts"
ON guidance_quiz_attempts FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create own guidance quiz attempts"
ON guidance_quiz_attempts FOR INSERT
WITH CHECK (auth.uid() = user_id);
