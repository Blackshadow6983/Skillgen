import type {
  career_categories,
  career_courses,
  career_exams,
  career_qualifications,
  career_related_roles,
  career_skills,
  career_subjects,
  careers,
  communities,
  community_channels,
  course_providers,
  courses,
  deployment_logs,
  deployments,
  hackathon_teams,
  hackathons,
  institutes,
  organizations,
  user_education,
  user_profiles,
  user_purposes,
  user_roles,
  users,
} from "@prisma/client";
import { getEffectiveRoles } from "../middleware/auth.js";
import { decryptField, maskSensitiveData } from "../utils/security.js";

export type FullUserRecord = users & {
  user_profiles?: user_profiles | null;
  user_education?: user_education | null;
  user_purposes?: user_purposes[];
  organizations?: organizations | null;
  institutes?: institutes | null;
  user_roles?: user_roles[];
};

export function buildUserOut(user: FullUserRecord, maskSensitive = false) {
  let profileOut = null;
  if (user.user_profiles) {
    const p = user.user_profiles;
    const phone = maskSensitive
      ? maskSensitiveData(p.phone_number, "phone")
      : decryptField(p.phone_number);
    const dob = maskSensitive
      ? maskSensitiveData(p.date_of_birth, "dob")
      : decryptField(p.date_of_birth);
    const addr = maskSensitive
      ? maskSensitiveData(p.address, "address")
      : decryptField(p.address);

    profileOut = {
      full_name: p.full_name,
      phone_number: phone ?? null,
      date_of_birth: dob ?? null,
      address: addr ?? null,
      avatar_url: p.avatar_url ?? null,
      bio: p.bio ?? null,
      reputation_points: p.reputation_points,
      reputation_level: p.reputation_level,
    };
  }

  let educationOut = null;
  if (user.user_education) {
    const e = user.user_education;
    educationOut = {
      current_education: e.current_education,
      institution_name: e.institution_name ?? null,
      current_course_branch: e.current_course_branch ?? null,
      current_year_semester: e.current_year_semester ?? null,
    };
  }

  const purposesOut = (user.user_purposes || []).map((p) => p.purpose);

  const orgOut = user.organizations
    ? {
        id: user.organizations.id,
        company_name: user.organizations.company_name,
        industry: user.organizations.industry ?? null,
        website: user.organizations.website ?? null,
        company_size: user.organizations.company_size ?? null,
        description: user.organizations.description ?? null,
        contact_email: user.organizations.contact_email ?? null,
        location: user.organizations.location ?? null,
        is_verified: user.organizations.is_verified,
        verification_status: user.organizations.verification_status,
      }
    : null;

  const instOut = user.institutes
    ? {
        id: user.institutes.id,
        institute_name: user.institutes.institute_name,
        institute_type: user.institutes.institute_type,
        accreditation: user.institutes.accreditation ?? null,
        website: user.institutes.website ?? null,
        city_state: user.institutes.city_state ?? null,
        description: user.institutes.description ?? null,
        is_verified: user.institutes.is_verified,
        verification_status: user.institutes.verification_status,
      }
    : null;

  return {
    id: user.id,
    email: user.email,
    is_verified: user.is_verified,
    is_new_user: user.is_new_user,
    is_onboarded: user.is_onboarded,
    primary_purpose: user.primary_purpose ?? null,
    role: user.role,
    roles: getEffectiveRoles(user),
    profile: profileOut,
    education: educationOut,
    organization: orgOut,
    institute: instOut,
    purposes: purposesOut,
  };
}

export type CareerWithRelations = careers & {
  career_categories?: career_categories | null;
  career_skills?: career_skills[];
  career_qualifications?: career_qualifications[];
  career_exams?: career_exams[];
  career_courses?: career_courses[];
  career_subjects?: career_subjects[];
  career_related_roles?: career_related_roles[];
};

export function buildCareerOut(career: CareerWithRelations) {
  const skills = career.career_skills || [];
  const quals = career.career_qualifications || [];
  const roles = career.career_related_roles || [];
  const reqSkillsJson = Array.isArray(career.required_skills)
    ? (career.required_skills as string[])
    : [];
  const eduQualsJson = Array.isArray(career.educational_qualifications)
    ? (career.educational_qualifications as string[])
    : [];
  const relProfsJson = Array.isArray(career.related_professions)
    ? (career.related_professions as string[])
    : [];

  return {
    id: career.id,
    title: career.title,
    slug: career.slug ?? null,
    description: career.description,
    category_id: career.category_id ?? null,
    category_name: career.career_categories?.name || "General",
    sector: career.sector || "Private",
    work_type: career.work_type || "Technical",
    minimum_education: career.minimum_education || "Bachelor's Degree",
    demand_level: career.demand_level || "High",
    is_government: career.is_government || false,
    official_website: career.official_website ?? null,
    last_verified_at: career.last_verified_at ?? career.updated_at ?? null,
    has_skill_quiz: Boolean(career.has_skill_quiz),
    skill_track: career.skill_track ?? null,
    starting_salary: career.starting_salary || "₹5 - ₹10 LPA",
    experienced_salary: career.experienced_salary || "₹15 - ₹35 LPA",
    average_salary: career.average_salary || "₹8 - ₹18 LPA",
    responsibilities: Array.isArray(career.responsibilities)
      ? career.responsibilities
      : [],
    required_skills:
      reqSkillsJson.length > 0
        ? reqSkillsJson
        : skills.map((s) => s.skill_name),
    educational_qualifications:
      eduQualsJson.length > 0
        ? eduQualsJson
        : quals.map((q) => q.qualification_title),
    eligibility_criteria:
      career.eligibility_criteria && typeof career.eligibility_criteria === "object"
        ? career.eligibility_criteria
        : {},
    advantages: Array.isArray(career.advantages) ? career.advantages : [],
    challenges: Array.isArray(career.challenges) ? career.challenges : [],
    roadmap: Array.isArray(career.roadmap) ? career.roadmap : [],
    future_opportunities: Array.isArray(career.future_opportunities)
      ? career.future_opportunities
      : [],
    related_professions:
      relProfsJson.length > 0
        ? relProfsJson
        : roles.map((r) => r.role_title),
    exams: (career.career_exams || []).map((e) => ({
      id: e.id,
      exam_name: e.exam_name,
      conducting_body: e.conducting_body ?? null,
      exam_level: e.exam_level,
      official_url: e.official_url ?? null,
      last_verified_at: e.last_verified_at ?? null,
    })),
    qualifications: quals.map((q) => ({
      id: q.id,
      qualification_title: q.qualification_title,
      education_level: q.education_level,
      is_mandatory: q.is_mandatory,
    })),
    skills: skills.map((s) => ({
      id: s.id,
      skill_name: s.skill_name,
      skill_type: s.skill_type,
    })),
    subjects: (career.career_subjects || []).map((sub) => ({
      id: sub.id,
      subject_name: sub.subject_name,
      importance: sub.importance,
      weight: sub.weight,
    })),
    courses: (career.career_courses || []).map((c) => ({
      id: c.id,
      course_title: c.course_title,
      provider: c.provider,
      url: c.url ?? null,
    })),
  };
}

export interface SavedCourseStatusInfo {
  status: string;
  started_at: Date | null;
  completed_at: Date | null;
}

export function buildCourseOut(
  course: courses & { course_providers: course_providers },
  savedIdsOrStatus: Set<string> | Map<string, SavedCourseStatusInfo>
) {
  const statusInfo =
    savedIdsOrStatus instanceof Map
      ? savedIdsOrStatus.get(course.id)
      : undefined;
  const isSaved =
    savedIdsOrStatus instanceof Map
      ? savedIdsOrStatus.has(course.id)
      : savedIdsOrStatus.has(course.id);

  return {
    id: course.id,
    title: course.title,
    description: course.description,
    official_url: course.official_url,
    difficulty: course.difficulty,
    duration: course.duration,
    is_free: course.is_free,
    price_info: course.price_info,
    certificate_available: course.certificate_available,
    course_type: course.course_type,
    skills: Array.isArray(course.skills) ? course.skills : [],
    related_careers: Array.isArray(course.related_careers)
      ? course.related_careers
      : [],
    rating: course.rating,
    enrollment_count: course.enrollment_count,
    last_verified_at: course.last_verified_at ?? course.created_at ?? null,
    provider: {
      id: course.course_providers.id,
      name: course.course_providers.name,
      slug: course.course_providers.slug,
      logo_url: course.course_providers.logo_url ?? null,
      website_url: course.course_providers.website_url,
      description: course.course_providers.description ?? null,
    },
    is_saved: isSaved,
    user_status: statusInfo?.status ?? (isSaved ? "saved" : null),
    started_at: statusInfo?.started_at ?? null,
    completed_at: statusInfo?.completed_at ?? null,
  };
}

export function buildCommunityOut(
  c: communities & { community_channels: community_channels[] },
  isMember: boolean
) {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    category: c.category,
    logo_url: c.logo_url ?? null,
    banner_url: c.banner_url ?? null,
    member_count: c.member_count,
    is_official: c.is_official,
    is_member: isMember,
    channels: (c.community_channels || []).map((ch) => ({
      id: ch.id,
      name: ch.name,
      channel_type: ch.channel_type,
      description: ch.description ?? null,
      is_private: ch.is_private,
    })),
  };
}

export function buildHackathonOut(
  h: hackathons & {
    hackathon_teams: Array<
      hackathon_teams & {
        users?: { user_profiles?: { full_name: string } | null } | null;
      }
    >;
  }
) {
  return {
    id: h.id,
    title: h.title,
    organizer: h.organizer,
    description: h.description,
    logo_url: h.logo_url ?? null,
    banner_url: h.banner_url ?? null,
    official_url: h.official_url,
    status: h.status,
    mode: h.mode,
    location: h.location,
    start_date: h.start_date,
    end_date: h.end_date,
    registration_deadline: h.registration_deadline,
    eligibility: h.eligibility,
    prize_pool: h.prize_pool,
    category: h.category,
    tags: Array.isArray(h.tags) ? h.tags : [],
    teams: (h.hackathon_teams || []).map((t) => ({
      id: t.id,
      team_name: t.team_name,
      description: t.description,
      roles_needed: Array.isArray(t.roles_needed) ? t.roles_needed : [],
      contact_info: t.contact_info,
      leader_name: t.users?.user_profiles?.full_name || "Team Lead",
      created_at: t.created_at,
    })),
  };
}

export function serializeDeployment(
  d: deployments & { deployment_logs?: deployment_logs[] }
) {
  const logs = [...(d.deployment_logs || [])].sort(
    (a, b) => a.created_at.getTime() - b.created_at.getTime()
  );
  return {
    id: d.id,
    project_id: d.project_id ?? null,
    project_name: d.project_name,
    repository_name: d.repository_name,
    branch: d.branch,
    framework: d.framework,
    provider: d.provider,
    source_type: d.source_type || "github",
    provider_deployment_id: d.provider_deployment_id ?? null,
    provider_inspector_url: d.provider_inspector_url ?? null,
    status: d.status,
    live_url: d.live_url ?? null,
    error_message: d.error_message ?? null,
    build_settings:
      d.build_settings && typeof d.build_settings === "object"
        ? d.build_settings
        : {},
    created_at: d.created_at,
    updated_at: d.updated_at,
    logs: logs.map((l) => ({
      id: l.id,
      log_text: l.log_text,
      timestamp: l.created_at,
    })),
  };
}
