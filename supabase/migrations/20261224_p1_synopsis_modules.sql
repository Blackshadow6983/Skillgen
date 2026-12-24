-- =============================================================================
-- SkillGen P1 Synopsis Modules: Additive PostgreSQL Schema Extensions
-- Safe / Non-Destructive: uses ADD COLUMN IF NOT EXISTS & CREATE TABLE IF NOT EXISTS
-- =============================================================================

ALTER TABLE assessment_questions
  ADD COLUMN IF NOT EXISTS riasec_dimension VARCHAR(32),
  ADD COLUMN IF NOT EXISTS target_group VARCHAR(32) DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE career_assessments
  ADD COLUMN IF NOT EXISTS student_group VARCHAR(32),
  ADD COLUMN IF NOT EXISTS stream_or_branch VARCHAR(100),
  ADD COLUMN IF NOT EXISTS year_of_study VARCHAR(50),
  ADD COLUMN IF NOT EXISTS riasec_scores JSONB,
  ADD COLUMN IF NOT EXISTS aptitude_score DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS skill_track VARCHAR(100),
  ADD COLUMN IF NOT EXISTS skill_quiz_score DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS skill_level VARCHAR(32),
  ADD COLUMN IF NOT EXISTS weights_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS top_recommendations JSONB;

ALTER TABLE careers
  ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS has_skill_quiz BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS skill_track VARCHAR(100);

ALTER TABLE career_exams
  ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE user_saved_courses
  ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'saved',
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS guidance_scoring_weights (
  id VARCHAR(36) PRIMARY KEY,
  group_key VARCHAR(32) UNIQUE NOT NULL,
  riasec_weight DOUBLE PRECISION NOT NULL DEFAULT 0.6,
  aptitude_weight DOUBLE PRECISION NOT NULL DEFAULT 0.4,
  skill_weight DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS guidance_quiz_questions (
  id VARCHAR(36) PRIMARY KEY,
  track VARCHAR(64) NOT NULL,
  target_group VARCHAR(32) NOT NULL DEFAULT 'engineering',
  difficulty VARCHAR(32) NOT NULL DEFAULT 'Beginner',
  question_text TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_index INTEGER NOT NULL,
  explanation TEXT,
  time_limit_seconds INTEGER NOT NULL DEFAULT 60,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_guidance_quiz_questions_track
  ON guidance_quiz_questions (track);

CREATE TABLE IF NOT EXISTS guidance_quiz_attempts (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_group VARCHAR(32) NOT NULL,
  track VARCHAR(64) NOT NULL,
  score_percentage DOUBLE PRECISION NOT NULL,
        correct_count INTEGER NOT NULL,
  total_questions INTEGER NOT NULL,
  placed_level VARCHAR(32),
  time_taken_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_guidance_quiz_attempts_user_id
  ON guidance_quiz_attempts (user_id);

-- Default adjustable scoring weights
INSERT INTO guidance_scoring_weights (id, group_key, riasec_weight, aptitude_weight, skill_weight)
VALUES
  ('w-school-default', 'school', 0.60, 0.40, 0.00),
  ('w-engineering-default', 'engineering', 0.55, 0.00, 0.45),
  ('w-fallback-default', 'default', 1.00, 0.00, 0.00)
ON CONFLICT (group_key) DO NOTHING;
