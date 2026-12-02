-- =============================================================================
-- SkillGen Platform Database Schema
-- Supabase PostgreSQL Migration
-- Created for: SkillGen Career Guidance & Student Development Platform
-- =============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. USERS & PROFILES
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    hashed_password VARCHAR(255) NOT NULL,
    is_verified BOOLEAN DEFAULT FALSE NOT NULL,
    is_new_user BOOLEAN DEFAULT TRUE NOT NULL,
    is_onboarded BOOLEAN DEFAULT FALSE NOT NULL,
    primary_purpose VARCHAR(100),
    role VARCHAR(50) DEFAULT 'student' NOT NULL, -- student, mentor, admin
    is_active BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name VARCHAR(150) NOT NULL,
    phone_number VARCHAR(25),
    date_of_birth VARCHAR(20),
    address TEXT,
    avatar_url VARCHAR(500),
    bio TEXT,
    reputation_points INT DEFAULT 10 NOT NULL,
    reputation_level VARCHAR(50) DEFAULT 'Newcomer' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS user_education (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    current_education VARCHAR(100) NOT NULL,
    institution_name VARCHAR(200),
    current_course_branch VARCHAR(150),
    current_year_semester VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS user_purposes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS email_verifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    attempts INT DEFAULT 0 NOT NULL,
    max_attempts INT DEFAULT 5 NOT NULL,
    is_used BOOLEAN DEFAULT FALSE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    is_used BOOLEAN DEFAULT FALSE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 2. CAREER GUIDANCE
CREATE TABLE IF NOT EXISTS career_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    icon VARCHAR(50) DEFAULT 'Briefcase'
);

CREATE TABLE IF NOT EXISTS careers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    category_id UUID REFERENCES career_categories(id) ON DELETE SET NULL,
    title VARCHAR(150) UNIQUE NOT NULL,
    description TEXT NOT NULL,
    required_skills JSONB DEFAULT '[]'::jsonb NOT NULL,
    educational_qualifications JSONB DEFAULT '[]'::jsonb NOT NULL,
    roadmap JSONB DEFAULT '[]'::jsonb NOT NULL,
    future_opportunities JSONB DEFAULT '[]'::jsonb NOT NULL,
    related_professions JSONB DEFAULT '[]'::jsonb NOT NULL,
    average_salary VARCHAR(100) DEFAULT 'Competitive',
    demand_level VARCHAR(50) DEFAULT 'High',
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS assessment_questions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    category VARCHAR(100) NOT NULL,
    question_text TEXT NOT NULL,
    question_type VARCHAR(50) DEFAULT 'multiple_choice',
    weight FLOAT DEFAULT 1.0,
    options JSONB DEFAULT '[]'::jsonb NOT NULL,
    order_index INT DEFAULT 0
);

CREATE TABLE IF NOT EXISTS career_assessments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    responses JSONB DEFAULT '{}'::jsonb NOT NULL,
    completed_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS career_recommendations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    assessment_id UUID REFERENCES career_assessments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    career_id UUID NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
    match_percentage FLOAT NOT NULL,
    why_matched TEXT NOT NULL,
    saved BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 3. SUBJECT-BASED DISCOVERY
CREATE TABLE IF NOT EXISTS education_streams (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) UNIQUE NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS academic_subjects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    stream_id UUID NOT NULL REFERENCES education_streams(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50) NOT NULL,
    description TEXT,
    category VARCHAR(100) DEFAULT 'Core',
    CONSTRAINT uix_stream_subject_code UNIQUE (stream_id, code)
);

CREATE TABLE IF NOT EXISTS user_subject_interests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES academic_subjects(id) ON DELETE CASCADE,
    interest_rating INT DEFAULT 5 NOT NULL CHECK (interest_rating >= 1 AND interest_rating <= 5),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT uix_user_subject UNIQUE (user_id, subject_id)
);

CREATE TABLE IF NOT EXISTS career_subject_mappings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    career_id UUID NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES academic_subjects(id) ON DELETE CASCADE,
    weight FLOAT DEFAULT 1.0 NOT NULL,
    importance VARCHAR(50) DEFAULT 'High',
    CONSTRAINT uix_career_subject UNIQUE (career_id, subject_id)
);

-- 4. CERTIFIED COURSES
CREATE TABLE IF NOT EXISTS course_providers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) UNIQUE NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    logo_url VARCHAR(500),
    website_url VARCHAR(500) NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS courses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id UUID NOT NULL REFERENCES course_providers(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    official_url VARCHAR(500) NOT NULL,
    difficulty VARCHAR(50) DEFAULT 'Beginner',
    duration VARCHAR(50) DEFAULT '4-6 Weeks',
    is_free BOOLEAN DEFAULT TRUE NOT NULL,
    price_info VARCHAR(100) DEFAULT 'Free Audit Available',
    certificate_available BOOLEAN DEFAULT TRUE NOT NULL,
    course_type VARCHAR(50) DEFAULT 'Self-Paced',
    skills JSONB DEFAULT '[]'::jsonb NOT NULL,
    related_careers JSONB DEFAULT '[]'::jsonb NOT NULL,
    rating VARCHAR(20) DEFAULT '4.8',
    enrollment_count VARCHAR(50) DEFAULT '10,000+ Students',
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS user_saved_courses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    saved_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT uix_user_course_save UNIQUE (user_id, course_id)
);

-- 5. COMMUNITIES & CHAT
CREATE TABLE IF NOT EXISTS communities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) UNIQUE NOT NULL,
    slug VARCHAR(150) UNIQUE NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(100) NOT NULL,
    logo_url VARCHAR(500),
    banner_url VARCHAR(500),
    member_count INT DEFAULT 1 NOT NULL,
    is_official BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS community_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    community_id UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) DEFAULT 'Member' NOT NULL, -- Owner, Admin, Moderator, Mentor, Member, Newcomer
    joined_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT uix_community_member UNIQUE (community_id, user_id)
);

CREATE TABLE IF NOT EXISTS community_channels (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    community_id UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    channel_type VARCHAR(50) DEFAULT 'text' NOT NULL,
    description VARCHAR(255),
    is_private BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT uix_community_channel_name UNIQUE (community_id, name)
);

CREATE TABLE IF NOT EXISTS community_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    channel_id UUID NOT NULL REFERENCES community_channels(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_id UUID REFERENCES community_messages(id) ON DELETE SET NULL,
    message_text TEXT NOT NULL,
    code_snippet TEXT,
    code_language VARCHAR(50),
    attachments JSONB DEFAULT '[]'::jsonb NOT NULL,
    reactions JSONB DEFAULT '{}'::jsonb NOT NULL,
    is_pinned BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS community_posts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    community_id UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    category VARCHAR(100) DEFAULT 'Question',
    tags JSONB DEFAULT '[]'::jsonb NOT NULL,
    upvotes INT DEFAULT 0 NOT NULL,
    is_solved BOOLEAN DEFAULT FALSE NOT NULL,
    best_answer_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS community_comments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    post_id UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    upvotes INT DEFAULT 0 NOT NULL,
    is_best_answer BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS mentorship_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    headline VARCHAR(200) NOT NULL,
    expertise JSONB DEFAULT '[]'::jsonb NOT NULL,
    experience_years INT DEFAULT 2,
    linkedin_url VARCHAR(500),
    github_url VARCHAR(500),
    available_slots INT DEFAULT 3,
    is_verified BOOLEAN DEFAULT FALSE NOT NULL,
    rating VARCHAR(20) DEFAULT '4.9',
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS mentorship_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    mentor_id UUID NOT NULL REFERENCES mentorship_profiles(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'pending' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 6. HACKATHONS
CREATE TABLE IF NOT EXISTS hackathons (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(200) NOT NULL,
    organizer VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    logo_url VARCHAR(500),
    banner_url VARCHAR(500),
    official_url VARCHAR(500) NOT NULL,
    status VARCHAR(50) DEFAULT 'upcoming' NOT NULL,
    mode VARCHAR(50) DEFAULT 'online' NOT NULL,
    location VARCHAR(150) DEFAULT 'Global / Virtual',
    start_date TIMESTAMPTZ NOT NULL,
    end_date TIMESTAMPTZ NOT NULL,
    registration_deadline TIMESTAMPTZ NOT NULL,
    eligibility VARCHAR(150) DEFAULT 'Open to all students & developers',
    prize_pool VARCHAR(100) DEFAULT '$10,000 in Prizes',
    category VARCHAR(100) DEFAULT 'Open Innovation',
    tags JSONB DEFAULT '[]'::jsonb NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS hackathon_teams (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    hackathon_id UUID NOT NULL REFERENCES hackathons(id) ON DELETE CASCADE,
    leader_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    team_name VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    roles_needed JSONB DEFAULT '[]'::jsonb NOT NULL,
    contact_info VARCHAR(200) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 7. GITHUB & CLOUD DEPLOYMENTS
CREATE TABLE IF NOT EXISTS github_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    github_username VARCHAR(100) NOT NULL,
    avatar_url VARCHAR(500),
    access_token_enc TEXT NOT NULL,
    connected_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS deployments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_name VARCHAR(150) NOT NULL,
    repository_name VARCHAR(200) NOT NULL,
    branch VARCHAR(100) DEFAULT 'main' NOT NULL,
    framework VARCHAR(100) DEFAULT 'React / Vite' NOT NULL,
    provider VARCHAR(50) DEFAULT 'Vercel' NOT NULL,
    status VARCHAR(50) DEFAULT 'Not Deployed' NOT NULL,
    live_url VARCHAR(500),
    build_settings JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS deployment_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    deployment_id UUID NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
    log_text TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_careers_category ON careers(category_id);
CREATE INDEX IF NOT EXISTS idx_subjects_stream ON academic_subjects(stream_id);
CREATE INDEX IF NOT EXISTS idx_courses_provider ON courses(provider_id);
CREATE INDEX IF NOT EXISTS idx_community_messages_channel ON community_messages(channel_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_posts_community ON community_posts(community_id, created_at);
CREATE INDEX IF NOT EXISTS idx_deployments_user ON deployments(user_id);
