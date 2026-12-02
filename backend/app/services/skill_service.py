from datetime import datetime, timezone
from typing import Iterable, Optional
from sqlalchemy.orm import Session

from app.models.institute_mgmt import (
    SkillAssessmentHistory,
    SkillEvidence,
    StudentSkill,
)


PROFICIENCY_LEVELS = ["Beginner", "Basic", "Intermediate", "Advanced", "Expert"]

# Evidence types that demonstrate practical or assessed mastery beyond passive completion
ASSESSED_SOURCE_TYPES = {
    "quiz_attempt",
    "institute_assessment",
    "certificate",
    "trainer_evaluation",
    "project",
    "organization_assignment",
}


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _compute_proficiency(evidences: list[SkillEvidence]) -> tuple[float, str, str]:
    """
    Compute (score, proficiency_level, verification_status) deterministically
    from all SkillEvidence records for a skill.

    - Course completions alone never grant Intermediate/Advanced/Expert; they cap at Basic (<= 49).
    - Advanced requires >= 75 score AND at least one assessed/verified evidence.
    - Expert requires >= 90 score AND >= 2 assessed/verified evidences.
    """
    if not evidences:
        return 0.0, "Beginner", "unverified"

    total_weight = 0.0
    weighted_sum = 0.0
    has_assessed = False
    assessed_high = 0
    has_trainer_verified = False

    for ev in evidences:
        w = max(0.1, float(ev.weight or 1.0))
        raw = float(ev.score_awarded) if ev.score_awarded is not None else (40.0 if ev.source_type == "course_completion" else 65.0)
        raw = max(0.0, min(100.0, raw))
        weighted_sum += raw * w
        total_weight += w
        if ev.source_type in ASSESSED_SOURCE_TYPES:
            has_assessed = True
            if raw >= 75.0:
                assessed_high += 1
        if ev.is_verified and ev.verified_by_user_id:
            has_trainer_verified = True

    score = round(weighted_sum / total_weight, 1) if total_weight > 0 else 0.0

    # Strict rule: passive course completion alone cannot push skill to Intermediate/Advanced
    if not has_assessed:
        score = min(score, 49.0)

    if score >= 90.0 and assessed_high >= 2:
        level = "Expert"
    elif score >= 75.0 and assessed_high >= 1:
        level = "Advanced"
    elif score >= 55.0 and has_assessed:
        level = "Intermediate"
    elif score >= 30.0:
        level = "Basic"
    else:
        level = "Beginner"

    if has_trainer_verified:
        ver_status = "trainer_verified"
    elif has_assessed or len(evidences) > 0:
        ver_status = "evidence_backed"
    else:
        ver_status = "unverified"

    return score, level, ver_status


def record_skill_evidence(
    db: Session,
    student_user_id: str,
    skill_names: Iterable[str],
    source_type: str,
    source_id: str,
    source_title: str,
    score_awarded: Optional[float] = None,
    weight: float = 1.0,
    is_verified: bool = False,
    verified_by_user_id: Optional[str] = None,
    category: str = "Technical",
    notes: Optional[str] = None,
) -> list[StudentSkill]:
    """
    Record evidence for one or more skills for a student, avoiding duplicate
    (student_skill_id, source_type, source_id) entries and logging assessment history.
    Does not commit the transaction so callers can batch atomically.
    """
    updated_skills: list[StudentSkill] = []
    cleaned_names = []
    seen = set()
    for name in skill_names or []:
        s = (name or "").strip()
        if s and s.lower() not in seen:
            seen.add(s.lower())
            cleaned_names.append(s[:120])

    if not cleaned_names:
        return updated_skills

    now = utc_now()
    for skill_name in cleaned_names:
        skill = (
            db.query(StudentSkill)
            .filter(
                StudentSkill.student_user_id == student_user_id,
                StudentSkill.skill_name.ilike(skill_name),
            )
            .first()
        )
        if not skill:
            skill = StudentSkill(
                student_user_id=student_user_id,
                skill_name=skill_name,
                category=category,
                proficiency_level="Beginner",
                score=0.0,
                verification_status="evidence_backed",
                evidence_count=0,
                last_assessed_at=now,
            )
            db.add(skill)
            db.flush()

        existing_ev = (
            db.query(SkillEvidence)
            .filter(
                SkillEvidence.student_skill_id == skill.id,
                SkillEvidence.source_type == source_type,
                SkillEvidence.source_id == str(source_id),
            )
            .first()
        )

        if existing_ev:
            # Update score only if higher or newly verified; keep best evidence without blindly overwriting
            if score_awarded is not None and (existing_ev.score_awarded is None or score_awarded > existing_ev.score_awarded):
                existing_ev.score_awarded = score_awarded
            if is_verified and not existing_ev.is_verified:
                existing_ev.is_verified = True
                existing_ev.verified_by_user_id = verified_by_user_id
        else:
            ev = SkillEvidence(
                student_skill_id=skill.id,
                student_user_id=student_user_id,
                source_type=source_type,
                source_id=str(source_id),
                source_title=source_title[:255],
                score_awarded=score_awarded,
                weight=weight,
                is_verified=is_verified,
                verified_by_user_id=verified_by_user_id,
                notes=notes,
            )
            db.add(ev)
            db.flush()

        evidences = (
            db.query(SkillEvidence)
            .filter(SkillEvidence.student_skill_id == skill.id)
            .all()
        )

        prev_level = skill.proficiency_level
        prev_score = skill.score
        new_score, new_level, new_ver_status = _compute_proficiency(evidences)

        skill.score = new_score
        skill.proficiency_level = new_level
        if skill.verification_status != "institute_verified":
            skill.verification_status = new_ver_status
        if is_verified and verified_by_user_id:
            skill.verified_by_user_id = verified_by_user_id
            skill.verified_at = now
        skill.evidence_count = len(evidences)
        skill.last_assessed_at = now

        if prev_level != new_level or abs((prev_score or 0.0) - new_score) >= 0.1 or skill.evidence_count == 1:
            hist = SkillAssessmentHistory(
                student_skill_id=skill.id,
                student_user_id=student_user_id,
                previous_level=prev_level if skill.evidence_count > 1 else None,
                new_level=new_level,
                previous_score=prev_score if skill.evidence_count > 1 else None,
                new_score=new_score,
                trigger_source=f"{source_type}: {source_title[:80]}",
                notes=notes,
            )
            db.add(hist)

        updated_skills.append(skill)

    return updated_skills
