import type { Prisma, skill_evidence, student_skills } from "@prisma/client";
import { prisma } from "../config/db.js";

export const PROFICIENCY_LEVELS = [
  "Beginner",
  "Basic",
  "Intermediate",
  "Advanced",
  "Expert",
];

const ASSESSED_SOURCE_TYPES = new Set([
  "quiz_attempt",
  "institute_assessment",
  "certificate",
  "trainer_evaluation",
  "project",
  "organization_assignment",
]);

export function computeProficiency(
  evidences: skill_evidence[]
): [number, string, string] {
  if (!evidences || evidences.length === 0) {
    return [0.0, "Beginner", "unverified"];
  }

  let totalWeight = 0.0;
  let weightedSum = 0.0;
  let hasAssessed = false;
  let assessedHigh = 0;
  let hasTrainerVerified = false;

  for (const ev of evidences) {
    const w = Math.max(0.1, Number(ev.weight || 1.0));
    let raw =
      ev.score_awarded !== null && ev.score_awarded !== undefined
        ? Number(ev.score_awarded)
        : ev.source_type === "course_completion"
          ? 40.0
          : 65.0;
    raw = Math.max(0.0, Math.min(100.0, raw));
    weightedSum += raw * w;
    totalWeight += w;

    if (ASSESSED_SOURCE_TYPES.has(ev.source_type)) {
      hasAssessed = true;
      if (raw >= 75.0) assessedHigh += 1;
    }
    if (ev.is_verified && ev.verified_by_user_id) {
      hasTrainerVerified = true;
    }
  }

  let score =
    totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 10) / 10 : 0.0;
  if (!hasAssessed) {
    score = Math.min(score, 49.0);
  }

  let level = "Beginner";
  if (score >= 90.0 && assessedHigh >= 2) level = "Expert";
  else if (score >= 75.0 && assessedHigh >= 1) level = "Advanced";
  else if (score >= 55.0 && hasAssessed) level = "Intermediate";
  else if (score >= 30.0) level = "Basic";

  let verStatus = "unverified";
  if (hasTrainerVerified) verStatus = "trainer_verified";
  else if (hasAssessed || evidences.length > 0) verStatus = "evidence_backed";

  return [score, level, verStatus];
}

export async function recordSkillEvidence(
  params: {
    studentUserId: string;
    skillNames: string[];
    sourceType: string;
    sourceId: string;
    sourceTitle: string;
    scoreAwarded?: number | null;
    weight?: number;
    isVerified?: boolean;
    verifiedByUserId?: string | null;
    category?: string;
    notes?: string | null;
  },
  tx?: Prisma.TransactionClient
): Promise<student_skills[]> {
  const db = tx || prisma;
  const cleanedNames: string[] = [];
  const seen = new Set<string>();
  for (const name of params.skillNames || []) {
    const s = (name || "").trim();
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      cleanedNames.push(s.slice(0, 120));
    }
  }
  if (cleanedNames.length === 0) return [];

  const now = new Date();
  const updatedSkills: student_skills[] = [];

  for (const skillName of cleanedNames) {
    let skill = await db.student_skills.findFirst({
      where: {
        student_user_id: params.studentUserId,
        skill_name: { equals: skillName, mode: "insensitive" },
      },
    });

    if (!skill) {
      skill = await db.student_skills.create({
        data: {
          student_user_id: params.studentUserId,
          skill_name: skillName,
          category: params.category || "Technical",
          proficiency_level: "Beginner",
          score: 0.0,
          verification_status: "evidence_backed",
          evidence_count: 0,
          last_assessed_at: now,
        },
      });
    }

    const existingEv = await db.skill_evidence.findFirst({
      where: {
        student_skill_id: skill.id,
        source_type: params.sourceType,
        source_id: String(params.sourceId),
      },
    });

    if (existingEv) {
      const updateData: Prisma.skill_evidenceUncheckedUpdateInput = {};
      if (
        params.scoreAwarded !== undefined &&
        params.scoreAwarded !== null &&
        (existingEv.score_awarded === null ||
          params.scoreAwarded > existingEv.score_awarded)
      ) {
        updateData.score_awarded = params.scoreAwarded;
      }
      if (params.isVerified && !existingEv.is_verified) {
        updateData.is_verified = true;
        updateData.verified_by_user_id = params.verifiedByUserId || null;
      }
      if (Object.keys(updateData).length > 0) {
        await db.skill_evidence.update({
          where: { id: existingEv.id },
          data: updateData,
        });
      }
    } else {
      await db.skill_evidence.create({
        data: {
          student_skill_id: skill.id,
          student_user_id: params.studentUserId,
          source_type: params.sourceType,
          source_id: String(params.sourceId),
          source_title: params.sourceTitle.slice(0, 255),
          score_awarded:
            params.scoreAwarded !== undefined ? params.scoreAwarded : null,
          weight: params.weight ?? 1.0,
          is_verified: Boolean(params.isVerified),
          verified_by_user_id: params.verifiedByUserId || null,
          notes: params.notes || null,
        },
      });
    }

    const evidences = await db.skill_evidence.findMany({
      where: { student_skill_id: skill.id },
    });

    const prevLevel = skill.proficiency_level;
    const prevScore = skill.score;
    const [newScore, newLevel, newVerStatus] = computeProficiency(evidences);

    const updatedSkill = await db.student_skills.update({
      where: { id: skill.id },
      data: {
        score: newScore,
        proficiency_level: newLevel,
        verification_status:
          skill.verification_status !== "institute_verified"
            ? newVerStatus
            : skill.verification_status,
        verified_by_user_id:
          params.isVerified && params.verifiedByUserId
            ? params.verifiedByUserId
            : skill.verified_by_user_id,
        verified_at:
          params.isVerified && params.verifiedByUserId
            ? now
            : skill.verified_at,
        evidence_count: evidences.length,
        last_assessed_at: now,
      },
    });

    if (
      prevLevel !== newLevel ||
      Math.abs((prevScore || 0) - newScore) >= 0.1 ||
      evidences.length === 1
    ) {
      await db.skill_assessment_history.create({
        data: {
          student_skill_id: skill.id,
          student_user_id: params.studentUserId,
          previous_level: evidences.length > 1 ? prevLevel : null,
          new_level: newLevel,
          previous_score: evidences.length > 1 ? prevScore : null,
          new_score: newScore,
          trigger_source: `${params.sourceType}: ${params.sourceTitle.slice(0, 80)}`,
          notes: params.notes || null,
        },
      });
    }

    updatedSkills.push(updatedSkill);
  }

  return updatedSkills;
}
