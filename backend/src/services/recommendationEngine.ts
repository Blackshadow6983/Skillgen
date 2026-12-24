import type {
  academic_subjects,
  assessment_questions,
  career_categories,
  career_courses,
  career_exams,
  career_qualifications,
  career_related_roles,
  career_skills,
  career_subject_mappings,
  career_subjects,
  careers,
} from "@prisma/client";
import { fastCache } from "../utils/cache.js";
import { prisma } from "../config/db.js";

export type RiasecKey =
  | "Realistic"
  | "Investigative"
  | "Artistic"
  | "Social"
  | "Enterprising"
  | "Conventional";

export const RIASEC_KEYS: RiasecKey[] = [
  "Realistic",
  "Investigative",
  "Artistic",
  "Social",
  "Enterprising",
  "Conventional",
];

export type StudentGroup = "after_10th" | "after_12th" | "engineering";

export interface ScoringWeightsConfig {
  group_key: string;
  riasec_weight: number;
  aptitude_weight: number;
  skill_weight: number;
}

const DEFAULT_WEIGHTS: Record<string, ScoringWeightsConfig> = {
  school: {
    group_key: "school",
    riasec_weight: 0.6,
    aptitude_weight: 0.4,
    skill_weight: 0.0,
  },
  engineering: {
    group_key: "engineering",
    riasec_weight: 0.55,
    aptitude_weight: 0.0,
    skill_weight: 0.45,
  },
  default: {
    group_key: "default",
    riasec_weight: 1.0,
    aptitude_weight: 0.0,
    skill_weight: 0.0,
  },
};

export async function getScoringWeightsCached(
  studentGroup?: string | null
): Promise<ScoringWeightsConfig> {
  const key =
    studentGroup === "after_10th" || studentGroup === "after_12th"
      ? "school"
      : studentGroup === "engineering"
      ? "engineering"
      : "default";

  const cacheKey = `engine:weights:${key}`;
  const cached = fastCache.get<ScoringWeightsConfig>(cacheKey);
  if (cached) return cached;

  try {
    if (prisma.guidance_scoring_weights) {
      const row = await prisma.guidance_scoring_weights.findUnique({
        where: { group_key: key },
      });
      if (row) {
        const res: ScoringWeightsConfig = {
          group_key: row.group_key,
          riasec_weight: Number(row.riasec_weight),
          aptitude_weight: Number(row.aptitude_weight),
          skill_weight: Number(row.skill_weight),
        };
        fastCache.set(cacheKey, res, 120);
        return res;
      }
    }
  } catch {
    // fallback safely when table/mock unavailable
  }

  return DEFAULT_WEIGHTS[key] || DEFAULT_WEIGHTS.default;
}

export function computeQuizPlacementLevel(
  scorePercentage: number
): "Beginner" | "Intermediate" {
  return scorePercentage >= 70 ? "Intermediate" : "Beginner";
}

function traitsToRiasecVector(traits: Record<string, number>): Record<RiasecKey, number> {
  return {
    Realistic: Number(traits.technical || 0),
    Investigative: Number(traits.analytical || 0) * 0.65 + Number(traits.research || 0) * 0.75,
    Artistic: Number(traits.creative || 0),
    Social: Number(traits.interpersonal || 0),
    Enterprising: Number(traits.leadership || 0) * 0.65 + Number(traits.entrepreneurial || 0) * 0.75,
    Conventional: Number(traits.analytical || 0) * 0.45 + Number(traits.leadership || 0) * 0.25,
  };
}

export function computeRiasecScores(
  questions: assessment_questions[],
  responses: Record<string, unknown>
): Record<RiasecKey, number> {
  const qMap = new Map(questions.map((q) => [q.id, q]));
  const raw: Record<RiasecKey, number> = {
    Realistic: 0,
    Investigative: 0,
    Artistic: 0,
    Social: 0,
    Enterprising: 0,
    Conventional: 0,
  };
  const maxRaw: Record<RiasecKey, number> = {
    Realistic: 0.2,
    Investigative: 0.2,
    Artistic: 0.2,
    Social: 0.2,
    Enterprising: 0.2,
    Conventional: 0.2,
  };

  for (const [qId, answerVal] of Object.entries(responses)) {
    const question = qMap.get(qId);
    const options = Array.isArray(question?.options)
      ? (question.options as Array<{
          id?: string;
          text?: string;
          traits?: Record<string, number>;
          riasec?: Partial<Record<RiasecKey, number>>;
        }>)
      : [];
    if (!question || options.length === 0) continue;

    let chosenOption: (typeof options)[number] | undefined;
    if (
      typeof answerVal === "number" &&
      answerVal >= 0 &&
      answerVal < options.length
    ) {
      chosenOption = options[answerVal];
    } else if (typeof answerVal === "string") {
      chosenOption = options.find(
        (opt) => opt.text === answerVal || opt.id === answerVal
      );
    }
    if (!chosenOption) continue;

    const qWeight = Number(question.weight ?? 1.0);
    const optionVec = chosenOption.riasec
      ? {
          Realistic: Number(chosenOption.riasec.Realistic || 0),
          Investigative: Number(chosenOption.riasec.Investigative || 0),
          Artistic: Number(chosenOption.riasec.Artistic || 0),
          Social: Number(chosenOption.riasec.Social || 0),
          Enterprising: Number(chosenOption.riasec.Enterprising || 0),
          Conventional: Number(chosenOption.riasec.Conventional || 0),
        }
      : traitsToRiasecVector(chosenOption.traits || {});

    const dim = question.riasec_dimension as RiasecKey | null | undefined;
    if (dim && RIASEC_KEYS.includes(dim)) {
      optionVec[dim] = Math.max(optionVec[dim], 0.55);
    }

    for (const k of RIASEC_KEYS) {
      if (optionVec[k] > 0) {
        raw[k] += optionVec[k] * qWeight;
        maxRaw[k] += Math.max(1.0, optionVec[k]) * qWeight;
      }
    }
  }

  const normalized: Record<RiasecKey, number> = {
    Realistic: 0,
    Investigative: 0,
    Artistic: 0,
    Social: 0,
    Enterprising: 0,
    Conventional: 0,
  };
  for (const k of RIASEC_KEYS) {
    const pct = (raw[k] / Math.max(maxRaw[k], 0.5)) * 100;
    normalized[k] = Math.round(Math.min(100, Math.max(15, pct)) * 10) / 10;
  }
  return normalized;
}

export type CareerEager = careers & {
  career_categories: career_categories | null;
  career_skills: career_skills[];
  career_qualifications: career_qualifications[];
  career_exams: career_exams[];
  career_courses: career_courses[];
  career_subjects: career_subjects[];
  career_related_roles: career_related_roles[];
};

export async function getAllCareersCached(): Promise<CareerEager[]> {
  const cached = fastCache.get<CareerEager[]>("engine:all_careers_eager");
  if (cached) return cached;

  const list = await prisma.careers.findMany({
    include: {
      career_categories: true,
      career_skills: true,
      career_qualifications: true,
      career_exams: true,
      career_courses: true,
      career_subjects: true,
      career_related_roles: true,
    },
  });
  fastCache.set("engine:all_careers_eager", list, 600);
  return list;
}

export async function getAllMappingsCached(): Promise<{
  careerMappings: Map<string, career_subject_mappings[]>;
  allSubjects: Map<string, academic_subjects>;
}> {
  const cached = fastCache.get<{
    careerMappings: Map<string, career_subject_mappings[]>;
    allSubjects: Map<string, academic_subjects>;
  }>("engine:mappings_and_subjects");
  if (cached) return cached;

  const [allMappings, subjectsList] = await Promise.all([
    prisma.career_subject_mappings.findMany(),
    prisma.academic_subjects.findMany(),
  ]);
  const allSubjects = new Map<string, academic_subjects>();
  for (const s of subjectsList) allSubjects.set(s.id, s);

  const careerMappings = new Map<string, career_subject_mappings[]>();
  for (const m of allMappings) {
    const arr = careerMappings.get(m.career_id) || [];
    arr.push(m);
    careerMappings.set(m.career_id, arr);
  }

  const res = { careerMappings, allSubjects };
  fastCache.set("engine:mappings_and_subjects", res, 600);
  return res;
}

export async function getAssessmentQuestionsCached(): Promise<
  assessment_questions[]
> {
  const cached = fastCache.get<assessment_questions[]>(
    "engine:assessment_questions"
  );
  if (cached) return cached;

  const questions = await prisma.assessment_questions.findMany({
    orderBy: { order_index: "asc" },
  });
  fastCache.set("engine:assessment_questions", questions, 600);
  return questions;
}

const CATEGORY_TRAIT_ARCHETYPES: Record<string, Record<string, number>> = {
  "Engineering & Technology": { technical: 0.4, analytical: 0.35, research: 0.15, creative: 0.1 },
  "Medical & Healthcare": { analytical: 0.35, research: 0.25, interpersonal: 0.25, technical: 0.15 },
  Law: { analytical: 0.35, interpersonal: 0.3, leadership: 0.2, research: 0.15 },
  "Management & Business": { leadership: 0.35, interpersonal: 0.25, entrepreneurial: 0.25, analytical: 0.15 },
  "Government Administrative Services": { leadership: 0.35, analytical: 0.25, interpersonal: 0.25, research: 0.15 },
  "Police & Law Enforcement": { leadership: 0.35, technical: 0.25, analytical: 0.25, interpersonal: 0.15 },
  "Defence Services": { leadership: 0.35, technical: 0.3, analytical: 0.2, interpersonal: 0.15 },
  "Banking & Finance": { analytical: 0.4, entrepreneurial: 0.3, technical: 0.15, interpersonal: 0.15 },
  "Government & Public Sector": { analytical: 0.3, technical: 0.3, interpersonal: 0.2, leadership: 0.2 },
  "Education & Research": { research: 0.4, interpersonal: 0.3, analytical: 0.2, creative: 0.1 },
  "Creative & Media": { creative: 0.45, technical: 0.25, entrepreneurial: 0.15, interpersonal: 0.15 },
  Agriculture: { research: 0.35, technical: 0.35, analytical: 0.2, interpersonal: 0.1 },
};

const CAREER_SPECIFIC_TRAITS: Record<string, Record<string, number>> = {
  "Software Engineer": { technical: 0.45, analytical: 0.35, creative: 0.2 },
  "AI/ML Engineer": { technical: 0.4, analytical: 0.4, research: 0.2 },
  "Data Scientist": { analytical: 0.45, technical: 0.3, research: 0.25 },
  "Cloud Engineer": { technical: 0.45, analytical: 0.35, leadership: 0.2 },
  "Cybersecurity Analyst": { analytical: 0.4, technical: 0.4, research: 0.2 },
  "Network Engineer": { technical: 0.45, analytical: 0.35, interpersonal: 0.2 },
  "Robotics Engineer": { technical: 0.4, creative: 0.3, analytical: 0.3 },
  "Mechanical Engineer": { technical: 0.4, analytical: 0.35, research: 0.25 },
  "Civil Engineer": { technical: 0.35, leadership: 0.35, analytical: 0.3 },
  "Electrical Engineer": { technical: 0.45, analytical: 0.35, research: 0.2 },
  "Doctor (MBBS)": { analytical: 0.35, interpersonal: 0.35, research: 0.2, leadership: 0.1 },
  Surgeon: { technical: 0.35, analytical: 0.35, leadership: 0.2, interpersonal: 0.1 },
  Dentist: { technical: 0.35, creative: 0.25, interpersonal: 0.25, analytical: 0.15 },
  Pharmacist: { analytical: 0.4, research: 0.3, technical: 0.2, interpersonal: 0.1 },
  Physiotherapist: { interpersonal: 0.4, technical: 0.3, analytical: 0.2, creative: 0.1 },
  "Advocate/Lawyer": { interpersonal: 0.4, analytical: 0.35, leadership: 0.25 },
  "Judge/Judicial Services": { analytical: 0.45, leadership: 0.3, research: 0.25 },
  "Corporate Lawyer": { analytical: 0.35, entrepreneurial: 0.35, interpersonal: 0.3 },
  "Legal Advisor": { analytical: 0.4, interpersonal: 0.35, leadership: 0.25 },
  "Public Prosecutor": { leadership: 0.35, analytical: 0.35, interpersonal: 0.3 },
  "Business Manager": { leadership: 0.4, entrepreneurial: 0.3, interpersonal: 0.3 },
  "Human Resources Manager": { interpersonal: 0.5, leadership: 0.3, analytical: 0.2 },
  "Marketing Manager": { creative: 0.35, entrepreneurial: 0.35, interpersonal: 0.3 },
  "Financial Manager": { analytical: 0.45, entrepreneurial: 0.35, leadership: 0.2 },
  "Business Analyst": { analytical: 0.45, technical: 0.3, interpersonal: 0.25 },
  "IAS Officer": { leadership: 0.4, analytical: 0.3, interpersonal: 0.3 },
  "IPS Officer": { leadership: 0.45, technical: 0.3, analytical: 0.25 },
  "IFS Officer": { interpersonal: 0.4, analytical: 0.35, leadership: 0.25 },
  "IRS Officer": { analytical: 0.45, leadership: 0.3, entrepreneurial: 0.25 },
  "Deputy Collector (MPSC)": { leadership: 0.4, interpersonal: 0.3, analytical: 0.3 },
  "Police Sub-Inspector (PSI)": { leadership: 0.4, technical: 0.3, interpersonal: 0.3 },
  "Assistant Police Inspector (API)": { analytical: 0.4, leadership: 0.35, technical: 0.25 },
  "Deputy Superintendent of Police (DySP)": { leadership: 0.45, analytical: 0.3, interpersonal: 0.25 },
  "Intelligence Officer": { analytical: 0.45, research: 0.35, technical: 0.2 },
  "CAPF Officer": { leadership: 0.45, technical: 0.35, analytical: 0.2 },
  "Indian Army Officer": { leadership: 0.5, technical: 0.3, analytical: 0.2 },
  "Indian Navy Officer": { technical: 0.4, leadership: 0.35, analytical: 0.25 },
  "Indian Air Force Officer": { technical: 0.45, analytical: 0.35, leadership: 0.2 },
  "Defence Research Scientist": { research: 0.45, technical: 0.35, analytical: 0.2 },
  "Indian Coast Guard Officer": { leadership: 0.4, technical: 0.35, interpersonal: 0.25 },
  "Bank Probationary Officer (PO)": { analytical: 0.4, interpersonal: 0.35, entrepreneurial: 0.25 },
  "Chartered Accountant (CA)": { analytical: 0.5, entrepreneurial: 0.3, research: 0.2 },
  "Investment Banker": { entrepreneurial: 0.4, analytical: 0.4, interpersonal: 0.2 },
  "Financial Analyst": { analytical: 0.5, research: 0.3, entrepreneurial: 0.2 },
  "Insurance Officer": { analytical: 0.35, interpersonal: 0.35, entrepreneurial: 0.3 },
  "Railway Officer": { leadership: 0.35, technical: 0.35, analytical: 0.3 },
  "Government School Teacher": { interpersonal: 0.45, creative: 0.3, leadership: 0.25 },
  "Government College Professor": { research: 0.45, interpersonal: 0.3, analytical: 0.25 },
  "PSU Engineer": { technical: 0.45, analytical: 0.35, leadership: 0.2 },
  "Government Scientist": { research: 0.5, technical: 0.35, analytical: 0.15 },
  Professor: { research: 0.45, interpersonal: 0.3, analytical: 0.25 },
  "Research Scientist": { research: 0.5, analytical: 0.3, technical: 0.2 },
  "Educational Consultant": { interpersonal: 0.4, creative: 0.3, entrepreneurial: 0.3 },
  "Academic Counsellor": { interpersonal: 0.5, analytical: 0.3, creative: 0.2 },
  "Special Education Teacher": { interpersonal: 0.55, creative: 0.25, leadership: 0.2 },
  "Graphic Designer": { creative: 0.5, technical: 0.3, entrepreneurial: 0.2 },
  "Video Editor": { creative: 0.4, technical: 0.4, analytical: 0.2 },
  "Music Producer": { creative: 0.5, technical: 0.35, entrepreneurial: 0.15 },
  Filmmaker: { creative: 0.4, leadership: 0.35, interpersonal: 0.25 },
  "Content Creator": { creative: 0.4, entrepreneurial: 0.35, interpersonal: 0.25 },
};

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export interface AssessmentEngineOptions {
  studentGroup?: string | null;
  streamOrBranch?: string | null;
  yearOfStudy?: string | null;
  aptitudeScore?: number | null;
  skillTrack?: string | null;
  skillQuizScore?: number | null;
  skillLevel?: string | null;
}

export async function calculateAssessmentRecommendations(
  userId: string,
  responses: Record<string, unknown>,
  options: AssessmentEngineOptions = {}
) {
  const [questions, weightsUsed] = await Promise.all([
    getAssessmentQuestionsCached(),
    getScoringWeightsCached(options.studentGroup),
  ]);
  const qMap = new Map(questions.map((q) => [q.id, q]));
  const riasecScores = computeRiasecScores(questions, responses);

  const traitScores: Record<string, number> = {
    technical: 0,
    creative: 0,
    leadership: 0,
    analytical: 0,
    interpersonal: 0,
    entrepreneurial: 0,
    research: 0,
  };
  const maxTraitScores: Record<string, number> = {
    technical: 0.1,
    creative: 0.1,
    leadership: 0.1,
    analytical: 0.1,
    interpersonal: 0.1,
    entrepreneurial: 0.1,
    research: 0.1,
  };

  for (const [qId, answerVal] of Object.entries(responses)) {
    const question = qMap.get(qId);
    const options = Array.isArray(question?.options)
      ? (question.options as Array<{
          id?: string;
          text?: string;
          traits?: Record<string, number>;
        }>)
      : [];
    if (!question || options.length === 0) continue;

    let chosenOption: (typeof options)[number] | undefined;
    if (
      typeof answerVal === "number" &&
      answerVal >= 0 &&
      answerVal < options.length
    ) {
      chosenOption = options[answerVal];
    } else if (typeof answerVal === "string") {
      chosenOption = options.find(
        (opt) => opt.text === answerVal || opt.id === answerVal
      );
    }

    if (chosenOption?.traits) {
      const qWeight = Number(question.weight ?? 1.0);
      for (const [trait, val] of Object.entries(chosenOption.traits)) {
        if (trait in traitScores) {
          traitScores[trait] += Number(val) * qWeight;
          maxTraitScores[trait] += Number(val) * qWeight;
        }
      }
    }
  }

  const normalizedTraits: Record<string, number> = {};
  for (const k of Object.keys(traitScores)) {
    normalizedTraits[k] = Math.min(
      1.0,
      traitScores[k] / Math.max(maxTraitScores[k], 1.0)
    );
  }

  let highInterestSubjectNames: string[] = [];
  if (userId && userId !== "guest" && !userId.startsWith("guest-")) {
    const interests = await prisma.user_subject_interests.findMany({
      where: { user_id: userId, interest_rating: { gte: 4 } },
      include: { academic_subjects: true },
    });
    highInterestSubjectNames = interests.map((i) => i.academic_subjects.name);
  }

  const allCareers = await getAllCareersCached();
  const results = allCareers.map((c) => {
    const catName = c.career_categories?.name || "Engineering & Technology";
    const profile =
      CAREER_SPECIFIC_TRAITS[c.title] ||
      CATEGORY_TRAIT_ARCHETYPES[catName] || {
        technical: 0.34,
        analytical: 0.33,
        leadership: 0.33,
      };

    let traitScore = 0;
    for (const [trait, weight] of Object.entries(profile)) {
      traitScore += (normalizedTraits[trait] ?? 0.5) * weight;
    }

    let sectorBoost = 0;
    if (c.sector === "Government") {
      if (
        (normalizedTraits.leadership || 0) > 0.6 ||
        (normalizedTraits.analytical || 0) > 0.6
      ) {
        sectorBoost += 0.05;
      }
    } else if (c.sector === "Private") {
      if (
        (normalizedTraits.entrepreneurial || 0) > 0.6 ||
        (normalizedTraits.technical || 0) > 0.6
      ) {
        sectorBoost += 0.04;
      }
    }

    let subjectBoost = 0;
    const careerSubNames = c.career_subjects.map((s) =>
      s.subject_name.toLowerCase()
    );
    const matchedUserSubs: string[] = [];
    for (const sName of highInterestSubjectNames) {
      const lower = sName.toLowerCase();
      if (careerSubNames.some((cs) => cs.includes(lower) || lower.includes(cs))) {
        matchedUserSubs.push(sName);
        subjectBoost += 0.03;
      }
    }

    const interestScorePct =
      (traitScore + sectorBoost + Math.min(0.08, subjectBoost)) * 100.0;

    const hasAptitude =
      (options.studentGroup === "after_10th" ||
        options.studentGroup === "after_12th") &&
      typeof options.aptitudeScore === "number";

    const matchesQuizTrack =
      Boolean(c.has_skill_quiz) &&
      typeof options.skillQuizScore === "number" &&
      (!options.skillTrack || !c.skill_track || options.skillTrack === c.skill_track);

    let combinedPct = interestScorePct;
    let scoringBasis: "interest+skill" | "interest+aptitude" | "interest-based" =
      "interest-based";

    if (options.studentGroup === "engineering" && matchesQuizTrack) {
      const rw = weightsUsed.riasec_weight;
      const sw = weightsUsed.skill_weight;
      const denom = rw + sw > 0 ? rw + sw : 1;
      combinedPct =
        (interestScorePct * rw + Number(options.skillQuizScore) * sw) / denom;
      scoringBasis = "interest+skill";
    } else if (hasAptitude) {
      const rw = weightsUsed.riasec_weight;
      const aw = weightsUsed.aptitude_weight;
      const denom = rw + aw > 0 ? rw + aw : 1;
      combinedPct =
        (interestScorePct * rw + Number(options.aptitudeScore) * aw) / denom;
      scoringBasis = "interest+aptitude";
    }

    const matchPct =
      Math.round(Math.min(98.5, Math.max(55.0, combinedPct)) * 10) / 10;

    const isInterestBased = !c.has_skill_quiz || scoringBasis !== "interest+skill";
    const recommendedCourseLevel =
      c.has_skill_quiz && typeof options.skillQuizScore === "number"
        ? computeQuizPlacementLevel(options.skillQuizScore)
        : options.skillLevel || null;

    const sortedTraits = Object.entries(profile).sort((a, b) => b[1] - a[1]);
    const topTraitNames = sortedTraits.slice(0, 2).map(([t]) => cap(t));

    const allSkills = Array.isArray(c.required_skills)
      ? (c.required_skills as string[])
      : [];
    const skillsAcquired =
      allSkills.length >= 2 ? allSkills.slice(0, 2) : allSkills;
    const skillsToDevelop =
      allSkills.length > 2 ? allSkills.slice(2, 6) : allSkills;

    const topRiasec = Object.entries(riasecScores)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([dim, val]) => `${dim} (${val}%)`)
      .join(" & ");

    const basisExplain =
      scoringBasis === "interest+skill"
        ? `Combined ${Math.round(weightsUsed.riasec_weight * 100)}% RIASEC interest (${topRiasec}) + ${Math.round(weightsUsed.skill_weight * 100)}% skill quiz (${Math.round(Number(options.skillQuizScore))}%, placed at ${recommendedCourseLevel} level).`
        : scoringBasis === "interest+aptitude"
        ? `Combined ${Math.round(weightsUsed.riasec_weight * 100)}% RIASEC interest (${topRiasec}) + ${Math.round(weightsUsed.aptitude_weight * 100)}% aptitude check (${Math.round(Number(options.aptitudeScore))}%).`
        : `Interest-based ranking from your Holland RIASEC profile (${topRiasec}) and ${topTraitNames[0]}/${topTraitNames[1] || topTraitNames[0]} alignment (no field skill quiz).`;

    const whyMatched = `${basisExplain} Aligns with ${c.demand_level.toLowerCase()} market demand in the ${c.sector.toLowerCase()} sector.`;

    const matchingTraitLabels = sortedTraits
      .slice(0, 3)
      .map(([t]) => `High ${cap(t)} Aptitude`);

    return {
      career: c,
      match_percentage: matchPct,
      why_matched: whyMatched,
      matching_traits: matchingTraitLabels,
      skills_acquired: skillsAcquired,
      skills_to_develop: skillsToDevelop,
      education_required: c.minimum_education,
      matched_subjects:
        matchedUserSubs.length > 0
          ? matchedUserSubs
          : c.career_subjects.slice(0, 3).map((s) => s.subject_name),
      roadmap: Array.isArray(c.roadmap) ? c.roadmap : [],
      scoring_basis: scoringBasis,
      is_interest_based: isInterestBased,
      has_skill_quiz: Boolean(c.has_skill_quiz),
      skill_track: c.skill_track ?? null,
      recommended_course_level: recommendedCourseLevel,
    };
  });

  results.sort((a, b) => b.match_percentage - a.match_percentage);
  return {
    recommendations: results,
    riasec_scores: riasecScores,
    weights_used: weightsUsed,
  };
}

export async function calculateSubjectRecommendations(
  ratings: Array<[string, number]>
) {
  const ratingMap = new Map(ratings);
  const [{ careerMappings, allSubjects }, allCareers] = await Promise.all([
    getAllMappingsCached(),
    getAllCareersCached(),
  ]);

  const results: Array<Record<string, unknown>> = [];

  for (const c of allCareers) {
    const mappings = careerMappings.get(c.id) || [];
    if (mappings.length === 0) continue;

    const matchedSubjectNames: string[] = [];
    let totalPossibleWeight = 0;
    let earnedWeight = 0;

    for (const m of mappings) {
      const sub = allSubjects.get(m.subject_id);
      if (!sub) continue;

      const weight = Number(m.weight || 1);
      totalPossibleWeight += weight * 5.0;
      const rating = ratingMap.get(m.subject_id) ?? 3;
      earnedWeight += weight * rating;
      if (rating >= 3) matchedSubjectNames.push(sub.name);
    }

    if (totalPossibleWeight === 0) continue;

    const rawRatio = earnedWeight / totalPossibleWeight;
    const subjectComponent = rawRatio * 35.0;
    const matchCount = matchedSubjectNames.length;
    const practicalComponent = Math.min(
      25.0,
      (matchCount / Math.max(mappings.length, 1)) * 25.0
    );
    const aptitudeComponent = 16.0 + rawRatio * 4.0;
    const personalityComponent = 8.5;
    const demandBonus = c.demand_level === "Very High" ? 9.5 : 8.5;

    const totalMatch =
      subjectComponent +
      practicalComponent +
      aptitudeComponent +
      personalityComponent +
      demandBonus;
    const finalPercentage =
      Math.round(Math.min(99.0, Math.max(55.0, totalMatch)) * 10) / 10;

    const whyMatched =
      `Based on your high interest in ${matchedSubjectNames.slice(0, 3).join(", ") || "core subjects"}, ` +
      `this role heavily builds upon these academic foundations. ` +
      `Matches ${matchCount} of ${mappings.length} mapped subjects with a weighted affinity of ${finalPercentage}%.`;

    results.push({
      career_id: c.id,
      title: c.title,
      description: c.description,
      category: c.career_categories?.name || "Technology",
      sector: c.sector,
      work_type: c.work_type,
      minimum_education: c.minimum_education,
      match_percentage: finalPercentage,
      matched_subjects: matchedSubjectNames,
      why_matched: whyMatched,
      demand_level: c.demand_level,
      average_salary: c.average_salary,
      required_skills: c.required_skills,
    });
  }

  results.sort(
    (a, b) => Number(b.match_percentage) - Number(a.match_percentage)
  );
  return results;
}
