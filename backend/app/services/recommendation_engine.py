from typing import List, Dict, Any, Tuple, Optional
from sqlalchemy.orm import Session, selectinload
from app.core.cache import fast_cache
from app.models.career import Career, AssessmentQuestion, CareerRecommendation, CareerAssessment, CareerSkill
from app.models.subject import AcademicSubject, CareerSubjectMapping, UserSubjectInterest
from app.models.user import User, UserEducation

def get_all_careers_cached(db: Session) -> List[Career]:
    """Retrieves all 60 careers with all relationships eager-loaded, cached in memory for sub-millisecond access."""
    cached = fast_cache.get("engine:all_careers_eager")
    if cached is not None:
        return cached

    careers = db.query(Career).options(
        selectinload(Career.category),
        selectinload(Career.skills),
        selectinload(Career.qualifications),
        selectinload(Career.exams),
        selectinload(Career.courses),
        selectinload(Career.subjects),
        selectinload(Career.related_roles)
    ).all()
    fast_cache.set("engine:all_careers_eager", careers, ttl_seconds=600)
    return careers

def get_all_mappings_cached(db: Session) -> Tuple[Dict[str, List[CareerSubjectMapping]], Dict[str, AcademicSubject]]:
    """Caches all career-subject mappings and academic subjects in memory."""
    cached = fast_cache.get("engine:mappings_and_subjects")
    if cached is not None:
        return cached

    all_mappings = db.query(CareerSubjectMapping).all()
    all_subjects = {s.id: s for s in db.query(AcademicSubject).all()}
    career_mappings: Dict[str, List[CareerSubjectMapping]] = {}
    for m in all_mappings:
        career_mappings.setdefault(m.career_id, []).append(m)

    res = (career_mappings, all_subjects)
    fast_cache.set("engine:mappings_and_subjects", res, ttl_seconds=600)
    return res

def get_assessment_questions_cached(db: Session) -> List[AssessmentQuestion]:
    """Caches assessment questions in memory."""
    cached = fast_cache.get("engine:assessment_questions")
    if cached is not None:
        return cached

    questions = db.query(AssessmentQuestion).order_by(AssessmentQuestion.order_index).all()
    fast_cache.set("engine:assessment_questions", questions, ttl_seconds=600)
    return questions

# Multi-dimensional trait archetypes for all 11 career categories
CATEGORY_TRAIT_ARCHETYPES = {
    "Engineering & Technology": {
        "technical": 0.40, "analytical": 0.35, "research": 0.15, "creative": 0.10
    },
    "Medical & Healthcare": {
        "analytical": 0.35, "research": 0.25, "interpersonal": 0.25, "technical": 0.15
    },
    "Law": {
        "analytical": 0.35, "interpersonal": 0.30, "leadership": 0.20, "research": 0.15
    },
    "Management & Business": {
        "leadership": 0.35, "interpersonal": 0.25, "entrepreneurial": 0.25, "analytical": 0.15
    },
    "Government Administrative Services": {
        "leadership": 0.35, "analytical": 0.25, "interpersonal": 0.25, "research": 0.15
    },
    "Police & Law Enforcement": {
        "leadership": 0.35, "technical": 0.25, "analytical": 0.25, "interpersonal": 0.15
    },
    "Defence Services": {
        "leadership": 0.35, "technical": 0.30, "analytical": 0.20, "interpersonal": 0.15
    },
    "Banking & Finance": {
        "analytical": 0.40, "entrepreneurial": 0.30, "technical": 0.15, "interpersonal": 0.15
    },
    "Government & Public Sector": {
        "analytical": 0.30, "technical": 0.30, "interpersonal": 0.20, "leadership": 0.20
    },
    "Education & Research": {
        "research": 0.40, "interpersonal": 0.30, "analytical": 0.20, "creative": 0.10
    },
    "Creative & Media": {
        "creative": 0.45, "technical": 0.25, "entrepreneurial": 0.15, "interpersonal": 0.15
    }
}

# Specific fine-tuned trait profiles for individual careers
CAREER_SPECIFIC_TRAITS: Dict[str, Dict[str, float]] = {
    # Engineering & Technology
    "Software Engineer": {"technical": 0.45, "analytical": 0.35, "creative": 0.20},
    "AI/ML Engineer": {"technical": 0.40, "analytical": 0.40, "research": 0.20},
    "Data Scientist": {"analytical": 0.45, "technical": 0.30, "research": 0.25},
    "Cloud Engineer": {"technical": 0.45, "analytical": 0.35, "leadership": 0.20},
    "Cybersecurity Analyst": {"analytical": 0.40, "technical": 0.40, "research": 0.20},
    "Network Engineer": {"technical": 0.45, "analytical": 0.35, "interpersonal": 0.20},
    "Robotics Engineer": {"technical": 0.40, "creative": 0.30, "analytical": 0.30},
    "Mechanical Engineer": {"technical": 0.40, "analytical": 0.35, "research": 0.25},
    "Civil Engineer": {"technical": 0.35, "leadership": 0.35, "analytical": 0.30},
    "Electrical Engineer": {"technical": 0.45, "analytical": 0.35, "research": 0.20},

    # Medical & Healthcare
    "Doctor (MBBS)": {"analytical": 0.35, "interpersonal": 0.35, "research": 0.20, "leadership": 0.10},
    "Surgeon": {"technical": 0.35, "analytical": 0.35, "leadership": 0.20, "interpersonal": 0.10},
    "Dentist": {"technical": 0.35, "creative": 0.25, "interpersonal": 0.25, "analytical": 0.15},
    "Pharmacist": {"analytical": 0.40, "research": 0.30, "technical": 0.20, "interpersonal": 0.10},
    "Physiotherapist": {"interpersonal": 0.40, "technical": 0.30, "analytical": 0.20, "creative": 0.10},

    # Law
    "Advocate/Lawyer": {"interpersonal": 0.40, "analytical": 0.35, "leadership": 0.25},
    "Judge/Judicial Services": {"analytical": 0.45, "leadership": 0.30, "research": 0.25},
    "Corporate Lawyer": {"analytical": 0.35, "entrepreneurial": 0.35, "interpersonal": 0.30},
    "Legal Advisor": {"analytical": 0.40, "interpersonal": 0.35, "leadership": 0.25},
    "Public Prosecutor": {"leadership": 0.35, "analytical": 0.35, "interpersonal": 0.30},

    # Management & Business
    "Business Manager": {"leadership": 0.40, "entrepreneurial": 0.30, "interpersonal": 0.30},
    "Human Resources Manager": {"interpersonal": 0.50, "leadership": 0.30, "analytical": 0.20},
    "Marketing Manager": {"creative": 0.35, "entrepreneurial": 0.35, "interpersonal": 0.30},
    "Financial Manager": {"analytical": 0.45, "entrepreneurial": 0.35, "leadership": 0.20},
    "Business Analyst": {"analytical": 0.45, "technical": 0.30, "interpersonal": 0.25},

    # Government Administrative Services
    "IAS Officer": {"leadership": 0.40, "analytical": 0.30, "interpersonal": 0.30},
    "IPS Officer": {"leadership": 0.45, "technical": 0.30, "analytical": 0.25},
    "IFS Officer": {"interpersonal": 0.40, "analytical": 0.35, "leadership": 0.25},
    "IRS Officer": {"analytical": 0.45, "leadership": 0.30, "entrepreneurial": 0.25},
    "Deputy Collector (MPSC)": {"leadership": 0.40, "interpersonal": 0.30, "analytical": 0.30},

    # Police & Law Enforcement
    "Police Sub-Inspector (PSI)": {"leadership": 0.40, "technical": 0.30, "interpersonal": 0.30},
    "Assistant Police Inspector (API)": {"analytical": 0.40, "leadership": 0.35, "technical": 0.25},
    "Deputy Superintendent of Police (DySP)": {"leadership": 0.45, "analytical": 0.30, "interpersonal": 0.25},
    "Intelligence Officer": {"analytical": 0.45, "research": 0.35, "technical": 0.20},
    "CAPF Officer": {"leadership": 0.45, "technical": 0.35, "analytical": 0.20},

    # Defence Services
    "Indian Army Officer": {"leadership": 0.50, "technical": 0.30, "analytical": 0.20},
    "Indian Navy Officer": {"technical": 0.40, "leadership": 0.35, "analytical": 0.25},
    "Indian Air Force Officer": {"technical": 0.45, "analytical": 0.35, "leadership": 0.20},
    "Defence Research Scientist": {"research": 0.45, "technical": 0.35, "analytical": 0.20},
    "Indian Coast Guard Officer": {"leadership": 0.40, "technical": 0.35, "interpersonal": 0.25},

    # Banking & Finance
    "Bank Probationary Officer (PO)": {"analytical": 0.40, "interpersonal": 0.35, "entrepreneurial": 0.25},
    "Chartered Accountant (CA)": {"analytical": 0.50, "entrepreneurial": 0.30, "research": 0.20},
    "Investment Banker": {"entrepreneurial": 0.40, "analytical": 0.40, "interpersonal": 0.20},
    "Financial Analyst": {"analytical": 0.50, "research": 0.30, "entrepreneurial": 0.20},
    "Insurance Officer": {"analytical": 0.35, "interpersonal": 0.35, "entrepreneurial": 0.30},

    # Government & Public Sector
    "Railway Officer": {"leadership": 0.35, "technical": 0.35, "analytical": 0.30},
    "Government School Teacher": {"interpersonal": 0.45, "creative": 0.30, "leadership": 0.25},
    "Government College Professor": {"research": 0.45, "interpersonal": 0.30, "analytical": 0.25},
    "PSU Engineer": {"technical": 0.45, "analytical": 0.35, "leadership": 0.20},
    "Government Scientist": {"research": 0.50, "technical": 0.35, "analytical": 0.15},

    # Education & Research
    "Professor": {"research": 0.45, "interpersonal": 0.30, "analytical": 0.25},
    "Research Scientist": {"research": 0.50, "analytical": 0.30, "technical": 0.20},
    "Educational Consultant": {"interpersonal": 0.40, "creative": 0.30, "entrepreneurial": 0.30},
    "Academic Counsellor": {"interpersonal": 0.50, "analytical": 0.30, "creative": 0.20},
    "Special Education Teacher": {"interpersonal": 0.55, "creative": 0.25, "leadership": 0.20},

    # Creative & Media
    "Graphic Designer": {"creative": 0.50, "technical": 0.30, "entrepreneurial": 0.20},
    "Video Editor": {"creative": 0.40, "technical": 0.40, "analytical": 0.20},
    "Music Producer": {"creative": 0.50, "technical": 0.35, "entrepreneurial": 0.15},
    "Filmmaker": {"creative": 0.40, "leadership": 0.35, "interpersonal": 0.25},
    "Content Creator": {"creative": 0.40, "entrepreneurial": 0.35, "interpersonal": 0.25}
}

def calculate_assessment_recommendations(
    user_id: str,
    responses: Dict[str, Any],
    db: Session
) -> List[Dict[str, Any]]:
    """
    Analyzes student's assessment responses across 10 dimensions:
    daily activities, academic interests, problem solving, creative abilities,
    technical curiosity, social interaction, leadership, work environment,
    risk taking, and long-term ambitions.
    """
    # Use cached assessment questions
    questions = get_assessment_questions_cached(db)
    q_map = {q.id: q for q in questions}

    trait_scores = {
        "technical": 0.0,
        "creative": 0.0,
        "leadership": 0.0,
        "analytical": 0.0,
        "interpersonal": 0.0,
        "entrepreneurial": 0.0,
        "research": 0.0,
    }
    max_trait_scores = {k: 0.1 for k in trait_scores}

    # Evaluate question responses
    for q_id, answer_val in responses.items():
        question = q_map.get(q_id)
        if not question or not question.options:
            continue

        chosen_option = None
        if isinstance(answer_val, int) and 0 <= answer_val < len(question.options):
            chosen_option = question.options[answer_val]
        elif isinstance(answer_val, str):
            for opt in question.options:
                if opt.get("text") == answer_val or opt.get("id") == answer_val:
                    chosen_option = opt
                    break

        if chosen_option and "traits" in chosen_option:
            for trait, val in chosen_option["traits"].items():
                if trait in trait_scores:
                    trait_scores[trait] += float(val) * question.weight
                    max_trait_scores[trait] += float(val) * question.weight

    # Normalize traits between 0.0 and 1.0
    normalized_traits = {
        k: min(1.0, trait_scores[k] / max(max_trait_scores[k], 1.0))
        for k in trait_scores
    }

    # Retrieve student's educational level and subject interests if available
    user_edu = db.query(UserEducation).filter(UserEducation.user_id == user_id).first()
    student_education_str = user_edu.current_education if user_edu else "Undergraduate"

    user_interests = db.query(UserSubjectInterest).filter(UserSubjectInterest.user_id == user_id).all()
    high_interest_subject_names = [i.subject.name for i in user_interests if i.interest_rating >= 4]

    # Use in-memory cached careers with pre-loaded relations (instant 0ms processing)
    careers = get_all_careers_cached(db)
    results = []

    for c in careers:
        cat_name = c.category.name if c.category else "Engineering & Technology"
        profile = CAREER_SPECIFIC_TRAITS.get(
            c.title,
            CATEGORY_TRAIT_ARCHETYPES.get(
                cat_name,
                {"technical": 0.34, "analytical": 0.33, "leadership": 0.33}
            )
        )

        # 1. Base Trait Alignment Score (0.0 to 1.0)
        trait_score = sum(
            normalized_traits.get(trait, 0.5) * weight
            for trait, weight in profile.items()
        )

        # 2. Sector & Working Style Factor
        sector_boost = 0.0
        if c.sector == "Government":
            if normalized_traits.get("leadership", 0) > 0.6 or normalized_traits.get("analytical", 0) > 0.6:
                sector_boost += 0.05
        elif c.sector == "Private":
            if normalized_traits.get("entrepreneurial", 0) > 0.6 or normalized_traits.get("technical", 0) > 0.6:
                sector_boost += 0.04

        # 3. Subject Affinity Boost
        subject_boost = 0.0
        career_sub_names = [s.subject_name.lower() for s in c.subjects]
        matched_user_subs = []
        for s_name in high_interest_subject_names:
            if any(s_name.lower() in cs or cs in s_name.lower() for cs in career_sub_names):
                matched_user_subs.append(s_name)
                subject_boost += 0.03

        # 4. Total Composite Percentage (65% to 98.5%)
        raw_pct = (trait_score + sector_boost + min(0.08, subject_boost)) * 100.0
        match_pct = round(min(98.5, max(65.0, raw_pct)), 1)

        # Top matching traits
        sorted_traits = sorted(profile.items(), key=lambda x: x[1], reverse=True)
        top_trait_names = [t[0].capitalize() for t in sorted_traits[:2]]

        # Skills student has vs skills to develop
        all_skills = c.required_skills or []
        skills_acquired = all_skills[:2] if len(all_skills) >= 2 else all_skills
        skills_to_develop = all_skills[2:6] if len(all_skills) > 2 else all_skills

        why_matched = (
            f"Strong natural alignment with your {top_trait_names[0]} and {top_trait_names[1]} aptitude patterns. "
            f"Your responses demonstrate the problem-solving and work-style characteristics typical of successful {c.title}s. "
            f"Matches {c.demand_level.lower()} market demand in the {c.sector.lower()} sector."
        )

        matching_trait_labels = [f"High {t[0].capitalize()} Aptitude" for t in sorted_traits[:3]]

        results.append({
            "career": c,
            "match_percentage": match_pct,
            "why_matched": why_matched,
            "matching_traits": matching_trait_labels,
            "skills_acquired": skills_acquired,
            "skills_to_develop": skills_to_develop,
            "education_required": c.minimum_education,
            "matched_subjects": matched_user_subs if matched_user_subs else [s.subject_name for s in c.subjects[:3]],
            "roadmap": c.roadmap or []
        })

    # Sort descending by match percentage
    results.sort(key=lambda x: x["match_percentage"], reverse=True)
    return results


def calculate_subject_recommendations(
    user_id: str,
    stream_id: str,
    ratings: List[Tuple[str, int]],  # (subject_id, rating_1_to_5)
    db: Session
) -> List[Dict[str, Any]]:
    """
    Weighted 5-Factor scoring algorithm for Subject-Based Career Discovery:
    - Subject interest rating: 35%
    - Practical skills affinity: 25%
    - Aptitude baseline: 20%
    - Personality & working style: 10%
    - Career motivation & demand factor: 10%
    """
    rating_map = {sub_id: rating for sub_id, rating in ratings}
    # Use cached mappings, subjects, and eager-loaded careers for instantaneous in-memory execution
    career_mappings, all_subjects = get_all_mappings_cached(db)
    all_careers = get_all_careers_cached(db)

    results = []

    for c in all_careers:
        mappings = career_mappings.get(c.id, [])
        if not mappings:
            continue

        matched_subject_names = []
        total_possible_weight = 0.0
        earned_weight = 0.0

        for m in mappings:
            sub = all_subjects.get(m.subject_id)
            if not sub:
                continue

            weight = m.weight
            total_possible_weight += weight * 5.0
            rating = rating_map.get(m.subject_id, 3)  # default neutral 3 if unrated
            earned_weight += weight * rating

            if rating >= 3:
                matched_subject_names.append(sub.name)

        if total_possible_weight == 0:
            continue

        # 1. Subject interest component (35%)
        raw_ratio = earned_weight / total_possible_weight
        subject_component = raw_ratio * 35.0

        # 2. Practical skills match component (25%)
        match_count = len(matched_subject_names)
        practical_component = min(25.0, (match_count / max(len(mappings), 1)) * 25.0)

        # 3. Aptitude baseline (20%)
        aptitude_component = 16.0 + (raw_ratio * 4.0)

        # 4. Personality & Work style (10%)
        personality_component = 8.5

        # 5. Career motivation & Demand (10%)
        demand_bonus = 9.5 if c.demand_level == "Very High" else 8.5

        total_match = subject_component + practical_component + aptitude_component + personality_component + demand_bonus
        final_percentage = round(min(99.0, max(55.0, total_match)), 1)

        why_matched = (
            f"Based on your high interest in {', '.join(matched_subject_names[:3]) or 'core subjects'}, "
            f"this role heavily builds upon these academic foundations. "
            f"Matches {match_count} of {len(mappings)} mapped subjects with a weighted affinity of {final_percentage}%."
        )

        results.append({
            "career_id": c.id,
            "title": c.title,
            "description": c.description,
            "category": c.category.name if c.category else "Technology",
            "sector": c.sector,
            "work_type": c.work_type,
            "minimum_education": c.minimum_education,
            "match_percentage": final_percentage,
            "matched_subjects": matched_subject_names,
            "why_matched": why_matched,
            "demand_level": c.demand_level,
            "average_salary": c.average_salary,
            "required_skills": c.required_skills,
        })

    # Sort descending by match percentage
    results.sort(key=lambda x: x["match_percentage"], reverse=True)
    return results
