import type { employment_opportunities } from "@prisma/client";
import { prisma } from "../config/db.js";

export const DEFAULT_MATCH_WEIGHTS = {
  required_skills: 0.35,
  education: 0.2,
  experience: 0.2,
  preferred_skills: 0.1,
  career_interest: 0.1,
  location: 0.05,
};

const EDUCATION_RANKS: Record<string, number> = {
  any: 0,
  "10th pass": 1,
  "11th / 12th": 2,
  diploma: 3,
  undergraduate: 4,
  graduate: 5,
  postgraduate: 6,
};

function eduRank(level?: string | null): number {
  const val = (level || "any").trim().toLowerCase();
  for (const [k, r] of Object.entries(EDUCATION_RANKS)) {
    if (val.includes(k)) return r;
  }
  return 4;
}

export function computeOpportunityMatch(params: {
  opp: employment_opportunities;
  studentSkills: string[];
  studentEducation: string;
  projectCount: number;
  workExpCount: number;
  careerInterestsText?: string;
  preferredLocation?: string;
  weights?: typeof DEFAULT_MATCH_WEIGHTS;
}) {
  const w = params.weights || DEFAULT_MATCH_WEIGHTS;
  const stuSet = new Set(
    params.studentSkills.map((s) => s.trim().toLowerCase()).filter(Boolean)
  );

  const req = Array.isArray(params.opp.required_skills)
    ? (params.opp.required_skills as string[])
    : [];
  const pref = Array.isArray(params.opp.preferred_skills)
    ? (params.opp.preferred_skills as string[])
    : [];

  const matchingReq = req.filter((s) => stuSet.has(s.toLowerCase()));
  const missingReq = req.filter((s) => !stuSet.has(s.toLowerCase()));
  const matchingPref = pref.filter((s) => stuSet.has(s.toLowerCase()));

  const reqEdu = params.opp.education_requirement || "Any";
  let isEligible = true;
  let eligibilityReason = "Meets stated education criteria";
  if (
    reqEdu.toLowerCase() !== "any" &&
    eduRank(params.studentEducation) < eduRank(reqEdu)
  ) {
    isEligible = false;
    eligibilityReason = `Requires ${reqEdu} (current: ${params.studentEducation || "Not specified"})`;
  }

  const reqScore =
    req.length > 0 ? (matchingReq.length / Math.max(1, req.length)) * 100 : 80;
  const prefScore =
    pref.length > 0
      ? (matchingPref.length / Math.max(1, pref.length)) * 100
      : 60;
  const eduScore = isEligible ? 100 : 20;
  const expScore = Math.min(
    100,
    params.workExpCount * 45 + params.projectCount * 25
  );
  const interestsLower = (params.careerInterestsText || "").toLowerCase();
  const interestScore =
    interestsLower.includes(params.opp.opportunity_type) ||
    req.some((t) => interestsLower.includes(t.toLowerCase()))
      ? 100
      : 50;
  const prefLocLower = (params.preferredLocation || "").toLowerCase();
  const locScore =
    params.opp.is_remote ||
    !prefLocLower ||
    (params.opp.location || "").toLowerCase().includes(prefLocLower)
      ? 100
      : 40;

  const total =
    Math.round(
      (reqScore * w.required_skills +
        eduScore * w.education +
        expScore * w.experience +
        prefScore * w.preferred_skills +
        interestScore * w.career_interest +
        locScore * w.location) *
        10
    ) / 10;

  const why: string[] = [];
  if (matchingReq.length > 0) {
    why.push(
      `Matches ${matchingReq.length}/${req.length} required skills (${matchingReq.join(", ")})`
    );
  }
  if (params.workExpCount > 0 || params.projectCount > 0) {
    why.push(
      `Backed by ${params.projectCount} approved project(s) and ${params.workExpCount} verified experience(s)`
    );
  }
  if (params.opp.is_remote) {
    why.push("Remote-accessible");
  }

  return {
    match_percentage: Math.min(100, total),
    is_eligible: isEligible,
    eligibility_status: isEligible
      ? "Eligible"
      : `Ineligible: ${eligibilityReason}`,
    matching_skills: [...matchingReq, ...matchingPref],
    missing_skills: missingReq,
    recommended_preparation:
      missingReq.length > 0
        ? `Build skills in ${missingReq.join(", ")} via SkillGen courses & projects.`
        : "You satisfy all listed skill requirements; review your CV before applying.",
    why_recommended:
      why.join(" • ") || "Aligned with entry-level readiness criteria",
    scoring_breakdown: {
      required_skills_weight: w.required_skills,
      education_weight: w.education,
      experience_weight: w.experience,
      preferred_skills_weight: w.preferred_skills,
      career_interest_weight: w.career_interest,
      location_weight: w.location,
    },
    advisory_note:
      "Match percentage reflects profile alignment only and is not a guarantee of selection.",
  };
}

export async function seedDemoOpportunities(): Promise<void> {
  const count = await prisma.employment_opportunities.count();
  if (count > 0) return;

  const now = new Date();
  const plusDays = (d: number) =>
    new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  await prisma.employment_opportunities.createMany({
    data: [
      {
        title: "Junior Web Developer Internship (Demo)",
        organization_name: "SkillGen Partner Demo Lab",
        description:
          "Assist with responsive React components, REST API integration, and UI accessibility checks.",
        opportunity_type: "internship",
        required_skills: ["HTML", "CSS", "JavaScript", "React"],
        preferred_skills: ["TypeScript", "REST APIs"],
        education_requirement: "Undergraduate",
        experience_requirement: "0-1 years / 1+ project",
        location: "Remote",
        is_remote: true,
        compensation_text: "INR 12,000/month stipend (Demo)",
        application_deadline: plusDays(30),
        external_apply_url: "https://example.org/careers/web-intern-demo",
        source_name: "SkillGen Demonstration Portal",
        is_demonstration: true,
        last_verified_at: now,
        is_active: true,
      },
      {
        title: "Associate Python & API Engineer (Demo)",
        organization_name: "CloudScale Demo Systems",
        description:
          "Build and test API microservices, write unit tests, and maintain SQL schemas.",
        opportunity_type: "entry_level",
        required_skills: ["Python", "SQL", "REST APIs"],
        preferred_skills: ["Node.js", "Docker"],
        education_requirement: "Undergraduate",
        experience_requirement: "Fresher",
        location: "Bengaluru / Hybrid",
        is_remote: false,
        compensation_text: "INR 5.5 LPA (Demo)",
        application_deadline: plusDays(25),
        external_apply_url: "https://example.org/careers/python-entry-demo",
        source_name: "SkillGen Demonstration Portal",
        is_demonstration: true,
        last_verified_at: now,
        is_active: true,
      },
      {
        title: "National Digital Skills Apprenticeship (Demo)",
        organization_name: "Public Digital Mission Portal",
        description:
          "Structured 6-month apprenticeship supporting public data cleaning, documentation, and citizen web portals.",
        opportunity_type: "government",
        required_skills: ["Python", "SQL", "Documentation"],
        preferred_skills: ["Excel"],
        education_requirement: "Diploma",
        experience_requirement: "Fresher",
        location: "New Delhi / Remote",
        is_remote: true,
        compensation_text: "Government Apprenticeship Stipend (Demo)",
        application_deadline: plusDays(45),
        external_apply_url: "https://example.gov/apprenticeship-demo",
        source_name: "Public Government Portal (Demo)",
        is_demonstration: true,
        last_verified_at: now,
        is_active: true,
      },
    ],
  });
}
