export type UserRole = 'student' | 'content_creator' | 'organization' | 'institute' | 'trainer' | 'creator' | 'mentor' | 'admin';

export interface OrganizationProfile {
  id: string;
  company_name: string;
  industry?: string;
  website?: string;
  company_size?: string;
  description?: string;
  contact_email?: string;
  location?: string;
  is_verified: boolean;
  verification_status: string;
}

export interface InstituteProfile {
  id: string;
  institute_name: string;
  institute_type: string;
  accreditation?: string;
  website?: string;
  city_state?: string;
  description?: string;
  is_verified: boolean;
  verification_status: string;
}

export interface UserProfile {
  full_name: string;
  phone_number?: string;
  date_of_birth?: string;
  address?: string;
  avatar_url?: string;
  bio?: string;
  reputation_points: number;
  reputation_level: string;
}

export interface UserEducation {
  current_education: string;
  institution_name?: string;
  current_course_branch?: string;
  current_year_semester?: string;
}

export interface User {
  id: string;
  email: string;
  is_verified: boolean;
  is_new_user: boolean;
  is_onboarded: boolean;
  primary_purpose?: string;
  role: UserRole;
  roles?: string[];
  profile?: UserProfile;
  education?: UserEducation;
  organization?: OrganizationProfile;
  institute?: InstituteProfile;
  purposes?: string[];
}

export interface CareerCategory {
  id: string;
  name: string;
  description: string;
  icon: string;
  career_count?: number;
}

export interface CareerRoadmapStage {
  stage: string;
  title: string;
  description: string;
  duration: string;
  key_skills: string[];
}

export interface CareerExam {
  id?: string;
  exam_name: string;
  conducting_body?: string;
  exam_level?: string;
  official_url?: string;
  last_verified_at?: string;
}

export interface CareerQualification {
  id?: string;
  qualification_title: string;
  education_level?: string;
  is_mandatory?: boolean;
}

export interface CareerSkill {
  id?: string;
  skill_name: string;
  skill_type?: string;
}

export interface CareerSubject {
  id?: string;
  subject_name: string;
  importance?: string;
  weight?: number;
}

export interface CareerCourse {
  id?: string;
  course_title: string;
  provider: string;
  url?: string;
}

export interface CareerEligibility {
  min_qualification?: string;
  age_limit?: string;
  relaxations?: string;
  physical_standards?: string;
  nationality?: string;
  official_note?: string;
}

export interface Career {
  id: string;
  title: string;
  slug?: string;
  description: string;
  category_id?: string;
  category_name?: string;

  sector?: 'Government' | 'Private' | 'Both' | string;
  work_type?: 'Technical' | 'Non-Technical' | 'Hybrid' | string;
  minimum_education?: string;
  is_government?: boolean;
  official_website?: string;
  last_verified_at?: string;
  has_skill_quiz?: boolean;
  skill_track?: string | null;

  starting_salary?: string;
  experienced_salary?: string;
  average_salary: string;
  demand_level: string;

  responsibilities?: string[];
  required_skills: string[];
  educational_qualifications: string[];
  eligibility_criteria?: CareerEligibility;
  advantages?: string[];
  challenges?: string[];
  roadmap: CareerRoadmapStage[];
  future_opportunities: string[];
  related_professions: string[];

  exams?: CareerExam[];
  qualifications?: CareerQualification[];
  skills?: CareerSkill[];
  subjects?: CareerSubject[];
  courses?: CareerCourse[];
}

export interface AssessmentQuestionOption {
  text: string;
  traits?: Record<string, number>;
}

export interface AssessmentQuestion {
  id: string;
  category: string;
  question_text: string;
  question_type: string;
  options: AssessmentQuestionOption[];
  order_index: number;
  riasec_dimension?: string;
  target_group?: string;
}

export interface CareerRecommendation {
  id: string;
  career: Career;
  match_percentage: number;
  why_matched: string;
  saved: boolean;
  matching_traits?: string[];
  skills_acquired?: string[];
  skills_to_develop?: string[];
  matched_subjects?: string[];
  education_required?: string;
  scoring_basis?: 'interest+skill' | 'interest+aptitude' | 'interest-based' | string;
  is_interest_based?: boolean;
  has_skill_quiz?: boolean;
  recommended_course_level?: 'Beginner' | 'Intermediate' | string | null;
}

export interface AcademicSubject {
  id: string;
  name: string;
  code: string;
  description?: string;
  category: string;
}

export interface EducationStream {
  id: string;
  name: string;
  code: string;
  description?: string;
  subjects: AcademicSubject[];
}

export interface CareerSubjectMatchResult {
  career_id: string;
  title: string;
  description: string;
  category: string;
  match_percentage: number;
  matched_subjects: string[];
  why_matched: string;
  demand_level: string;
  average_salary: string;
  required_skills: string[];
}

export interface CourseProvider {
  id: string;
  name: string;
  slug: string;
  logo_url?: string;
  website_url: string;
  description?: string;
}

export interface Course {
  id: string;
  title: string;
  description: string;
  official_url: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  duration: string;
  is_free: boolean;
  price_info: string;
  certificate_available: boolean;
  course_type: 'Self-Paced' | 'University' | 'Industry Certification';
  skills: string[];
  related_careers: string[];
  rating: string;
  enrollment_count: string;
  last_verified_at?: string;
  provider: CourseProvider;
  is_saved?: boolean;
  user_status?: 'saved' | 'started' | 'completed' | null;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface CommunityChannel {
  id: string;
  name: string;
  channel_type: string;
  description?: string;
  is_private: boolean;
}

export interface Community {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  logo_url?: string;
  banner_url?: string;
  member_count: number;
  is_official: boolean;
  is_member?: boolean;
  channels: CommunityChannel[];
}

export interface ChatMessage {
  id: string;
  channel_id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string;
  user_reputation_level: string;
  message_text: string;
  code_snippet?: string;
  code_language?: string;
  reactions: Record<string, string[]>;
  is_pinned: boolean;
  created_at: string;
  parent_id?: string;
}

export interface ForumComment {
  id: string;
  post_id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string;
  user_reputation_level: string;
  content: string;
  upvotes: number;
  is_best_answer: boolean;
  created_at: string;
}

export interface ForumPost {
  id: string;
  community_id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string;
  user_reputation_level: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  upvotes: number;
  is_solved: boolean;
  best_answer_id?: string;
  created_at: string;
  comment_count: number;
  comments?: ForumComment[];
}

export interface MentorProfile {
  id: string;
  user_id: string;
  full_name: string;
  avatar_url?: string;
  headline: string;
  expertise: string[];
  experience_years: number;
  linkedin_url?: string;
  github_url?: string;
  available_slots: number;
  is_verified: boolean;
  rating: string;
}

export interface HackathonTeam {
  id: string;
  team_name: string;
  description: string;
  roles_needed: string[];
  contact_info: string;
  leader_name: string;
  created_at: string;
}

export interface Hackathon {
  id: string;
  title: string;
  organizer: string;
  description: string;
  logo_url?: string;
  banner_url?: string;
  official_url: string;
  status: 'upcoming' | 'ongoing' | 'completed';
  mode: 'online' | 'offline' | 'hybrid';
  location: string;
  start_date: string;
  end_date: string;
  registration_deadline: string;
  eligibility: string;
  prize_pool: string;
  category: string;
  tags: string[];
  teams?: HackathonTeam[];
}

export interface GithubRepo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description?: string;
  default_branch: string;
  language?: string;
  private?: boolean;
  detected_framework: string;
}

export interface DeploymentLog {
  id: string;
  log_text: string;
  timestamp: string;
}

export interface Deployment {
  id: string;
  project_id?: string;
  project_name: string;
  repository_name: string;
  branch: string;
  framework: string;
  provider: string;
  source_type?: string;
  provider_deployment_id?: string;
  provider_inspector_url?: string;
  status: 'Queued' | 'Building' | 'Deploying' | 'Ready' | 'Failed' | 'Cancelled' | string;
  live_url?: string;
  error_message?: string;
  build_settings: Record<string, any>;
  created_at: string;
  updated_at: string;
  logs: DeploymentLog[];
}

export interface DashboardOverview {
  user: User;
  profile_completion: number;
  recommended_careers: Array<{
    id: string;
    title: string;
    category: string;
    match_percentage: number;
    demand_level: string;
    average_salary: string;
    why_matched: string;
    saved: boolean;
  }>;
  favourite_subjects: Array<{
    id: string;
    name: string;
    code: string;
    category: string;
    rating: number;
  }>;
  recommended_courses: Array<{
    id: string;
    title: string;
    provider_name: string;
    provider_logo?: string;
    difficulty: string;
    duration: string;
    is_free: boolean;
    certificate_available: boolean;
    official_url: string;
  }>;
  joined_communities: Array<{
    id: string;
    name: string;
    category: string;
    logo_url?: string;
    role: string;
    member_count: number;
  }>;
  upcoming_hackathons: Array<{
    id: string;
    title: string;
    organizer: string;
    mode: string;
    prize_pool: string;
    registration_deadline: string;
    official_url: string;
  }>;
  active_deployments: Array<{
    id: string;
    project_name: string;
    framework: string;
    provider: string;
    status: string;
    live_url?: string;
  }>;
  metrics: {
    reputation_points: number;
    reputation_level: string;
    saved_courses_count: number;
    communities_count: number;
    deployments_count: number;
  };
}
