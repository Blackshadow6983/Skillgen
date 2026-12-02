from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, selectinload
from app.core.database import get_db
from app.core.cache import fast_cache
from app.models.user import User
from app.models.career import (
    Career, CareerCategory, AssessmentQuestion, CareerAssessment, CareerRecommendation,
    UserSavedCareer, CareerExam, CareerSkill, CareerSubject, CareerQualification, CareerCourse
)
from app.schemas.career import (
    CareerOut, CareerCategoryOut, AssessmentQuestionOut, AssessmentSubmission,
    CareerRecommendationOut, CareerCompareRequest, CareerExamOut, CareerSkillOut,
    CareerSubjectOut, CareerQualificationOut, CareerCourseOut
)
from app.api.deps import get_current_user, get_current_user_optional
from app.services.recommendation_engine import (
    calculate_assessment_recommendations, get_all_careers_cached, get_assessment_questions_cached
)

router = APIRouter()

def build_career_out(career: Career) -> CareerOut:
    return CareerOut(
        id=career.id,
        title=career.title,
        slug=career.slug,
        description=career.description,
        category_id=career.category_id,
        category_name=career.category.name if career.category else "General",
        sector=career.sector or "Private",
        work_type=career.work_type or "Technical",
        minimum_education=career.minimum_education or "Bachelor's Degree",
        demand_level=career.demand_level or "High",
        is_government=career.is_government or False,
        official_website=career.official_website,
        starting_salary=career.starting_salary or "₹5 - ₹10 LPA",
        experienced_salary=career.experienced_salary or "₹15 - ₹35 LPA",
        average_salary=career.average_salary or "₹8 - ₹18 LPA",
        responsibilities=career.responsibilities or [],
        required_skills=career.required_skills or [s.skill_name for s in career.skills] if career.skills else [],
        educational_qualifications=career.educational_qualifications or [q.qualification_title for q in career.qualifications] if career.qualifications else [],
        eligibility_criteria=career.eligibility_criteria or {},
        advantages=career.advantages or [],
        challenges=career.challenges or [],
        roadmap=career.roadmap or [],
        future_opportunities=career.future_opportunities or [],
        related_professions=career.related_professions or [r.role_title for r in career.related_roles] if career.related_roles else [],
        exams=[
            CareerExamOut(
                id=e.id,
                exam_name=e.exam_name,
                conducting_body=e.conducting_body,
                exam_level=e.exam_level,
                official_url=e.official_url
            )
            for e in (career.exams or [])
        ],
        qualifications=[
            CareerQualificationOut(
                id=q.id,
                qualification_title=q.qualification_title,
                education_level=q.education_level,
                is_mandatory=q.is_mandatory
            )
            for q in (career.qualifications or [])
        ],
        skills=[
            CareerSkillOut(
                id=s.id,
                skill_name=s.skill_name,
                skill_type=s.skill_type
            )
            for s in (career.skills or [])
        ],
        subjects=[
            CareerSubjectOut(
                id=sub.id,
                subject_name=sub.subject_name,
                importance=sub.importance,
                weight=sub.weight
            )
            for sub in (career.subjects or [])
        ],
        courses=[
            CareerCourseOut(
                id=c.id,
                course_title=c.course_title,
                provider=c.provider,
                url=c.url
            )
            for c in (career.courses or [])
        ]
    )

@router.get("/categories", response_model=List[CareerCategoryOut])
def get_categories(db: Session = Depends(get_db)):
    """List all 11 career categories with icon, description, and career counts (cached for high concurrency)."""
    cached = fast_cache.get("categories:all")
    if cached is not None:
        return cached

    categories = db.query(CareerCategory).options(selectinload(CareerCategory.careers)).order_by(CareerCategory.name).all()
    result = [
        CareerCategoryOut(
            id=c.id,
            name=c.name,
            description=c.description,
            icon=c.icon or "Briefcase",
            career_count=len(c.careers)
        )
        for c in categories
    ]
    fast_cache.set("categories:all", result, ttl_seconds=120)
    return result

@router.get("/list", response_model=List[CareerOut])
def list_careers(
    search: Optional[str] = Query(None),
    category_id: Optional[str] = Query(None),
    sector: Optional[str] = Query(None),  # Government, Private, Both
    work_type: Optional[str] = Query(None),  # Technical, Non-Technical, Hybrid
    education_level: Optional[str] = Query(None),  # 10th/12th, Diploma, Bachelor's, Master's, Doctorate
    sort_by: Optional[str] = Query(None),  # title, salary, demand
    db: Session = Depends(get_db)
):
    """List careers with in-memory filtering from cached catalog for sub-millisecond responses."""
    cache_key = f"careers:list:{search}:{category_id}:{sector}:{work_type}:{education_level}:{sort_by}"
    cached = fast_cache.get(cache_key)
    if cached is not None:
        return cached

    # Retrieve all careers with eager-loaded relations from in-memory cache
    careers = list(get_all_careers_cached(db))

    if category_id and category_id.lower() != "all":
        careers = [c for c in careers if c.category_id == category_id]

    if sector and sector.lower() != "all":
        careers = [c for c in careers if c.sector and c.sector.lower() == sector.lower()]

    if work_type and work_type.lower() != "all":
        careers = [c for c in careers if c.work_type and c.work_type.lower() == work_type.lower()]

    if education_level and education_level.lower() != "all":
        el_lower = education_level.lower()
        careers = [c for c in careers if c.minimum_education and el_lower in c.minimum_education.lower()]

    if search:
        s_lower = search.lower().strip()
        careers = [
            c for c in careers
            if (s_lower in c.title.lower()) or
               (c.description and s_lower in c.description.lower()) or
               (c.sector and s_lower in c.sector.lower()) or
               any(s_lower in sk.skill_name.lower() for sk in (c.skills or []))
        ]

    # Sorting in memory
    if sort_by == "title":
        careers.sort(key=lambda c: c.title.lower())
    elif sort_by == "demand":
        demand_weights = {"very high": 3, "high": 2, "moderate": 1, "steady": 0}
        careers.sort(key=lambda c: demand_weights.get((c.demand_level or "").lower(), 0), reverse=True)
    elif sort_by == "salary":
        careers.sort(key=lambda c: c.average_salary or "", reverse=True)
    else:
        careers.sort(key=lambda c: c.title.lower())

    result = [build_career_out(c) for c in careers]
    fast_cache.set(cache_key, result, ttl_seconds=300)
    return result

@router.get("/questions/assessment", response_model=List[AssessmentQuestionOut])
def get_assessment_questions(db: Session = Depends(get_db)):
    """Retrieve the 10 modular career assessment questions (cached)."""
    return get_assessment_questions_cached(db)

@router.post("/assessment/submit", response_model=List[CareerRecommendationOut])
def submit_career_assessment(
    data: AssessmentSubmission,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """
    Submits user responses to the career assessment, runs the recommendation engine,
    persists recommendations in database if authenticated, and returns ranked matching careers.
    Supports both guest explorers and authenticated students.
    """
    assessment_id = "guest-assessment"
    if current_user:
        # Create assessment record
        assessment = CareerAssessment(
            user_id=current_user.id,
            responses=data.responses
        )
        db.add(assessment)
        db.flush()
        assessment_id = assessment.id

    # Calculate recommendations
    recommendations_data = calculate_assessment_recommendations(
        user_id=current_user.id if current_user else "guest",
        responses=data.responses,
        db=db
    )

    out_list = []
    if current_user:
        # Invalidate previous recommendations for fresh ones
        db.query(CareerRecommendation).filter(
            CareerRecommendation.user_id == current_user.id
        ).delete()

    rec_to_add = []
    for item in recommendations_data:
        c = item["career"]
        rec_id = f"guest-{c.id}"
        rec_saved = False
        rec_traits = item.get("matching_traits", [])
        rec_skills_acq = item.get("skills_acquired", [])
        rec_skills_dev = item.get("skills_to_develop", [])
        rec_matched_subs = item.get("matched_subjects", [])

        if current_user:
            rec = CareerRecommendation(
                assessment_id=assessment_id,
                user_id=current_user.id,
                career_id=c.id,
                match_percentage=item["match_percentage"],
                why_matched=item["why_matched"],
                saved=False,
                matching_traits=rec_traits,
                skills_acquired=rec_skills_acq,
                skills_to_develop=rec_skills_dev,
                matched_subjects=rec_matched_subs
            )
            rec_to_add.append(rec)
            rec_id = rec.id

        out_list.append(CareerRecommendationOut(
            id=rec_id,
            career=build_career_out(c),
            match_percentage=item["match_percentage"],
            why_matched=item["why_matched"],
            saved=rec_saved,
            matching_traits=rec_traits,
            skills_acquired=rec_skills_acq,
            skills_to_develop=rec_skills_dev,
            matched_subjects=rec_matched_subs,
            education_required=item.get("education_required")
        ))

    if current_user and rec_to_add:
        db.add_all(rec_to_add)
        db.commit()

    return out_list

@router.get("/recommendations/me", response_model=List[CareerRecommendationOut])
def get_my_recommendations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve saved or latest career recommendations for the logged-in student."""
    recs = db.query(CareerRecommendation).filter(
        CareerRecommendation.user_id == current_user.id
    ).order_by(CareerRecommendation.match_percentage.desc()).limit(15).all()

    # If user has no assessment recommendations yet, generate a default top 10 list
    if not recs:
        all_careers = db.query(Career).limit(10).all()
        return [
            CareerRecommendationOut(
                id=c.id,
                career=build_career_out(c),
                match_percentage=88.0,
                why_matched="High demand career aligning with foundational learning tracks.",
                saved=False,
                matching_traits=["Foundational Track", "High Industry Demand"],
                skills_acquired=c.required_skills[:2] if c.required_skills else [],
                skills_to_develop=c.required_skills[2:5] if len(c.required_skills) > 2 else c.required_skills,
                matched_subjects=[s.subject_name for s in c.subjects[:3]],
                education_required=c.minimum_education
            )
            for c in all_careers
        ]

    return [
        CareerRecommendationOut(
            id=r.id,
            career=build_career_out(r.career),
            match_percentage=r.match_percentage,
            why_matched=r.why_matched,
            saved=r.saved,
            matching_traits=r.matching_traits or [],
            skills_acquired=r.skills_acquired or [],
            skills_to_develop=r.skills_to_develop or [],
            matched_subjects=r.matched_subjects or [],
            education_required=r.career.minimum_education if r.career else None
        )
        for r in recs
    ]

@router.post("/compare")
def compare_careers(data: CareerCompareRequest, db: Session = Depends(get_db)):
    """Compare 2 to 4 careers across skills, roadmaps, salaries, exams, and qualifications."""
    careers = db.query(Career).filter(Career.id.in_(data.career_ids)).all()
    if not careers:
        raise HTTPException(status_code=404, detail="No careers found matching provided IDs.")
    return [build_career_out(c) for c in careers]

@router.post("/save/{career_id}")
def toggle_save_career(
    career_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Toggle bookmark / save status for a career in user_saved_careers."""
    career = db.query(Career).filter(Career.id == career_id).first()
    if not career:
        raise HTTPException(status_code=404, detail="Career not found.")

    saved_entry = db.query(UserSavedCareer).filter(
        UserSavedCareer.user_id == current_user.id,
        UserSavedCareer.career_id == career_id
    ).first()

    rec = db.query(CareerRecommendation).filter(
        CareerRecommendation.user_id == current_user.id,
        CareerRecommendation.career_id == career_id
    ).first()

    if saved_entry:
        db.delete(saved_entry)
        if rec:
            rec.saved = False
        db.commit()
        return {"saved": False, "message": "Career removed from saved list"}
    else:
        new_saved = UserSavedCareer(
            user_id=current_user.id,
            career_id=career.id
        )
        db.add(new_saved)
        if rec:
            rec.saved = True
        else:
            new_rec = CareerRecommendation(
                user_id=current_user.id,
                career_id=career.id,
                match_percentage=85.0,
                why_matched="Saved by student for personal career planning.",
                saved=True
            )
            db.add(new_rec)
        db.commit()
        return {"saved": True, "message": "Career saved successfully"}

@router.get("/saved/list", response_model=List[CareerOut])
def get_my_saved_careers(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve all careers bookmarked by the logged-in student."""
    saved_items = db.query(UserSavedCareer).filter(
        UserSavedCareer.user_id == current_user.id
    ).all()
    return [build_career_out(item.career) for item in saved_items if item.career]

@router.get("/{career_id}", response_model=CareerOut)
def get_career_details(career_id: str, db: Session = Depends(get_db)):
    """Get full details of a specific career including exams, qualifications, and roadmap (cached)."""
    cache_key = f"career:single:{career_id}"
    cached = fast_cache.get(cache_key)
    if cached is not None:
        return cached

    career = db.query(Career).options(
        selectinload(Career.category),
        selectinload(Career.skills),
        selectinload(Career.qualifications),
        selectinload(Career.exams),
        selectinload(Career.courses),
        selectinload(Career.subjects),
        selectinload(Career.related_roles)
    ).filter(
        (Career.id == career_id) | (Career.slug == career_id)
    ).first()
    if not career:
        raise HTTPException(status_code=404, detail="Career not found.")
    result = build_career_out(career)
    fast_cache.set(cache_key, result, ttl_seconds=120)
    return result
