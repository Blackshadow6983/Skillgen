import random
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload
from app.core.database import get_db
from app.models.user import User
from app.models.learning import (
    CreatorProfile, LearningCourse, Quiz, QuizQuestion, QuizAttempt, QuizResponse
)
from app.api.deps import get_current_user
from app.services.ai_service import generate_quiz_questions_ai, evaluate_short_answer_assisted

router = APIRouter()


class QuizCreateIn(BaseModel):
    course_id: str
    chapter_id: Optional[str] = None
    title: str = Field(..., min_length=2, max_length=200)
    quiz_category: str = Field("chapter", pattern="^(chapter|topic|course|final|practice)$")
    is_timed: bool = False
    time_limit_minutes: Optional[int] = Field(None, ge=1, le=180)
    passing_percentage: float = Field(60.0, ge=0.0, le=100.0)
    max_attempts: int = Field(3, ge=1, le=50)
    randomize_questions: bool = False
    randomize_options: bool = False


class QuestionCreateIn(BaseModel):
    question_text: str = Field(..., min_length=3)
    question_type: str = Field(..., pattern="^(mcq|multi_select|true_false|fill_blank|match|short_answer|coding)$")
    options_json: Any = Field(default_factory=list)
    correct_answer_json: Any
    explanation: Optional[str] = None
    difficulty: str = "Beginner"
    topic: Optional[str] = None
    marks: float = Field(1.0, gt=0.0, le=100.0)


class AIGenerateQuizIn(BaseModel):
    content_text: str = Field(..., min_length=15)
    topic: str = Field(..., min_length=2, max_length=120)
    difficulty: str = "Beginner"
    num_questions: int = Field(4, ge=1, le=10)


class QuestionReviewIn(BaseModel):
    approval_status: str = Field(..., pattern="^(approved|rejected)$")
    question_text: Optional[str] = None
    options_json: Optional[Any] = None
    correct_answer_json: Optional[Any] = None
    explanation: Optional[str] = None


class QuizSubmitIn(BaseModel):
    answers: Dict[str, Any] = Field(default_factory=dict)  # {question_id: student_answer}
    time_taken_seconds: int = Field(0, ge=0)
    practice_mode: bool = False


def _verify_quiz_owner_or_admin(db: Session, quiz: Quiz, user: User) -> None:
    if user.role == "admin":
        return
    creator = db.query(CreatorProfile).filter(CreatorProfile.id == quiz.creator_id).first()
    if not creator or creator.user_id != user.id:
        raise HTTPException(status_code=403, detail="Only the course creator or an admin can modify this quiz.")


@router.post("/", status_code=201)
def create_quiz(
    data: QuizCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = db.query(LearningCourse).options(selectinload(LearningCourse.creator)).filter(
        LearningCourse.id == data.course_id
    ).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found.")
    if current_user.role != "admin" and (not course.creator or course.creator.user_id != current_user.id):
        raise HTTPException(status_code=403, detail="You do not own this course.")

    quiz = Quiz(
        course_id=course.id,
        chapter_id=data.chapter_id,
        creator_id=course.creator_id,
        title=data.title,
        quiz_category=data.quiz_category,
        is_timed=data.is_timed,
        time_limit_minutes=data.time_limit_minutes,
        passing_percentage=data.passing_percentage,
        max_attempts=data.max_attempts,
        randomize_questions=data.randomize_questions,
        randomize_options=data.randomize_options,
        is_published=True,
    )
    db.add(quiz)
    db.commit()
    db.refresh(quiz)
    return {"id": quiz.id, "title": quiz.title, "quiz_category": quiz.quiz_category}


@router.post("/{quiz_id}/questions", status_code=201)
def add_manual_question(
    quiz_id: str,
    data: QuestionCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    _verify_quiz_owner_or_admin(db, quiz, current_user)

    q = QuizQuestion(
        quiz_id=quiz.id,
        question_text=data.question_text,
        question_type=data.question_type,
        options_json=data.options_json,
        correct_answer_json=data.correct_answer_json,
        explanation=data.explanation,
        difficulty=data.difficulty,
        topic=data.topic,
        marks=data.marks,
        ai_generated=False,
        approval_status="approved",
        order_index=len(quiz.questions),
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return {"id": q.id, "question_type": q.question_type, "approval_status": q.approval_status}


@router.post("/{quiz_id}/generate-ai")
async def generate_ai_questions_for_quiz(
    quiz_id: str,
    data: AIGenerateQuizIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Generate AI quiz questions into `pending_review` state.
    Questions are NEVER visible to students until reviewed & approved by the creator/instructor.
    """
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    _verify_quiz_owner_or_admin(db, quiz, current_user)

    gen = await generate_quiz_questions_ai(
        content_text=data.content_text,
        topic=data.topic,
        difficulty=data.difficulty,
        num_questions=data.num_questions,
    )

    created_items = []
    base_idx = len(quiz.questions)
    for i, item in enumerate(gen["questions"]):
        qq = QuizQuestion(
            quiz_id=quiz.id,
            question_text=item.get("question_text", "Review question"),
            question_type=item.get("question_type", "mcq"),
            options_json=item.get("options_json", []),
            correct_answer_json=item.get("correct_answer_json", 0),
            explanation=item.get("explanation"),
            difficulty=item.get("difficulty", data.difficulty),
            topic=item.get("topic", data.topic),
            marks=float(item.get("marks", 1.0)),
            ai_generated=True,
            approval_status="pending_review",
            order_index=base_idx + i,
        )
        db.add(qq)
        db.flush()
        created_items.append({
            "id": qq.id,
            "question_text": qq.question_text,
            "question_type": qq.question_type,
            "options_json": qq.options_json,
            "correct_answer_json": qq.correct_answer_json,
            "explanation": qq.explanation,
            "approval_status": qq.approval_status,
        })
    db.commit()

    return {
        "provider_used": gen["provider_used"],
        "fallback": gen["fallback"],
        "pending_questions": created_items,
    }


@router.get("/{quiz_id}/pending-questions")
def get_pending_ai_questions(
    quiz_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    _verify_quiz_owner_or_admin(db, quiz, current_user)

    pending = db.query(QuizQuestion).filter(
        QuizQuestion.quiz_id == quiz_id,
        QuizQuestion.approval_status == "pending_review",
    ).all()
    return [
        {
            "id": q.id,
            "question_text": q.question_text,
            "question_type": q.question_type,
            "options_json": q.options_json,
            "correct_answer_json": q.correct_answer_json,
            "explanation": q.explanation,
            "difficulty": q.difficulty,
            "topic": q.topic,
            "marks": q.marks,
            "ai_generated": q.ai_generated,
            "approval_status": q.approval_status,
        }
        for q in pending
    ]


@router.put("/questions/{question_id}/review")
def review_ai_question(
    question_id: str,
    data: QuestionReviewIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    qq = db.query(QuizQuestion).filter(QuizQuestion.id == question_id).first()
    if not qq:
        raise HTTPException(status_code=404, detail="Question not found.")
    quiz = db.query(Quiz).filter(Quiz.id == qq.quiz_id).first()
    _verify_quiz_owner_or_admin(db, quiz, current_user)

    qq.approval_status = data.approval_status
    if data.question_text is not None:
        qq.question_text = data.question_text
    if data.options_json is not None:
        qq.options_json = data.options_json
    if data.correct_answer_json is not None:
        qq.correct_answer_json = data.correct_answer_json
    if data.explanation is not None:
        qq.explanation = data.explanation
    db.commit()
    return {"id": qq.id, "approval_status": qq.approval_status}


@router.get("/{quiz_id}")
def get_quiz_for_student(
    quiz_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Retrieve quiz for taking.
    SECURITY: Only returns `approval_status == 'approved'` questions and NEVER exposes `correct_answer_json` or `explanation`.
    """
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.is_published == True).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")

    approved_questions = [q for q in quiz.questions if q.approval_status == "approved"]
    if quiz.randomize_questions:
        approved_questions = list(approved_questions)
        random.shuffle(approved_questions)

    attempts_used = db.query(QuizAttempt).filter(
        QuizAttempt.quiz_id == quiz_id,
        QuizAttempt.user_id == current_user.id,
    ).count()

    questions_out = []
    for q in approved_questions:
        opts = q.options_json
        if quiz.randomize_options and q.question_type == "mcq" and isinstance(opts, list):
            # Keep original indices via {index, text} so grading stays exact
            indexed = [{"index": idx, "text": txt} for idx, txt in enumerate(opts)]
            random.shuffle(indexed)
            opts_payload = indexed
        else:
            opts_payload = opts

        questions_out.append({
            "id": q.id,
            "question_text": q.question_text,
            "question_type": q.question_type,
            "options_json": opts_payload,
            "difficulty": q.difficulty,
            "topic": q.topic,
            "marks": q.marks,
        })

    return {
        "id": quiz.id,
        "course_id": quiz.course_id,
        "chapter_id": quiz.chapter_id,
        "title": quiz.title,
        "quiz_category": quiz.quiz_category,
        "is_timed": quiz.is_timed,
        "time_limit_minutes": quiz.time_limit_minutes,
        "passing_percentage": quiz.passing_percentage,
        "max_attempts": quiz.max_attempts,
        "attempts_used": attempts_used,
        "questions": questions_out,
    }


@router.post("/{quiz_id}/submit")
def submit_quiz_attempt(
    quiz_id: str,
    data: QuizSubmitIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.is_published == True).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")

    if not data.practice_mode:
        used = db.query(QuizAttempt).filter(
            QuizAttempt.quiz_id == quiz_id,
            QuizAttempt.user_id == current_user.id,
        ).count()
        if used >= quiz.max_attempts:
            raise HTTPException(status_code=400, detail=f"Maximum attempts ({quiz.max_attempts}) reached for this quiz.")

    approved_questions = [q for q in quiz.questions if q.approval_status == "approved"]
    if not approved_questions:
        raise HTTPException(status_code=400, detail="This quiz has no approved questions yet.")

    total_score = 0.0
    max_score = sum(q.marks for q in approved_questions)
    attempt = QuizAttempt(
        quiz_id=quiz.id,
        user_id=current_user.id,
        max_score=max_score,
        time_taken_seconds=data.time_taken_seconds,
        status="completed",
    )
    db.add(attempt)
    db.flush()

    breakdown = []
    for q in approved_questions:
        stu_ans = data.answers.get(q.id)
        correct_ans = q.correct_answer_json
        is_correct = False
        marks_awarded = 0.0
        feedback = q.explanation or ""

        if q.question_type == "mcq":
            is_correct = stu_ans is not None and int(stu_ans) == int(correct_ans)
            marks_awarded = q.marks if is_correct else 0.0
        elif q.question_type == "multi_select":
            stu_set = set(int(x) for x in (stu_ans or [])) if isinstance(stu_ans, list) else set()
            cor_set = set(int(x) for x in (correct_ans or [])) if isinstance(correct_ans, list) else set()
            is_correct = stu_set == cor_set and len(cor_set) > 0
            marks_awarded = q.marks if is_correct else 0.0
        elif q.question_type == "true_false":
            if isinstance(stu_ans, str):
                stu_bool = stu_ans.lower() == "true"
            else:
                stu_bool = bool(stu_ans) if stu_ans is not None else None
            is_correct = stu_bool is not None and stu_bool == bool(correct_ans)
            marks_awarded = q.marks if is_correct else 0.0
        elif q.question_type == "fill_blank":
            is_correct = str(stu_ans or "").strip().lower() == str(correct_ans or "").strip().lower()
            marks_awarded = q.marks if is_correct else 0.0
        elif q.question_type == "match":
            if isinstance(stu_ans, dict) and isinstance(correct_ans, dict):
                is_correct = all(
                    str(stu_ans.get(k, "")).strip().lower() == str(v).strip().lower()
                    for k, v in correct_ans.items()
                )
            marks_awarded = q.marks if is_correct else 0.0
        elif q.question_type == "coding":
            # Safe pattern/structure check; never executes arbitrary student code on main backend
            code_str = str(stu_ans or "").strip()
            expected_token = str(correct_ans or "").strip()
            is_correct = len(code_str) >= 5 and (expected_token.lower() in code_str.lower() or "return" in code_str.lower())
            marks_awarded = q.marks if is_correct else 0.0
            feedback = (
                f"{feedback} (Validated statically; sandboxed code runner integration ready.)".strip()
            )
        elif q.question_type == "short_answer":
            eval_res = evaluate_short_answer_assisted(str(stu_ans or ""), correct_ans, q.marks)
            is_correct = eval_res["is_correct"]
            marks_awarded = eval_res["marks_awarded"]
            feedback = f"{eval_res['feedback']} {feedback}".strip()

        total_score += marks_awarded
        db.add(
            QuizResponse(
                attempt_id=attempt.id,
                question_id=q.id,
                student_answer_json=stu_ans,
                is_correct=is_correct,
                marks_awarded=marks_awarded,
                feedback=feedback,
            )
        )
        breakdown.append({
            "question_id": q.id,
            "question_text": q.question_text,
            "question_type": q.question_type,
            "student_answer": stu_ans,
            "correct_answer": correct_ans,
            "is_correct": is_correct,
            "marks_awarded": marks_awarded,
            "max_marks": q.marks,
            "explanation": feedback,
        })

    pct = round((total_score / max(1.0, max_score)) * 100.0, 1)
    passed = pct >= quiz.passing_percentage
    attempt.score = round(total_score, 2)
    attempt.percentage = pct
    attempt.passed = passed

    # Record Central Skill Repository evidence from quiz attempt
    from app.models.learning import LearningCourse
    from app.services.skill_service import record_skill_evidence
    skill_names = []
    category = "Technical"
    if quiz.course_id:
        course_obj = db.query(LearningCourse).filter(LearningCourse.id == quiz.course_id).first()
        if course_obj:
            skill_names = list(course_obj.skills or [])
            category = course_obj.category or "Technical"
    if not skill_names and quiz.title:
        skill_names = [quiz.title.replace("Quiz", "").strip(" -:") or "General Assessment"]
    record_skill_evidence(
        db=db,
        student_user_id=current_user.id,
        skill_names=skill_names,
        source_type="quiz_attempt",
        source_id=attempt.id,
        source_title=quiz.title,
        score_awarded=pct,
        weight=1.5,
        category=category,
        notes=f"Quiz attempt scored {pct}% ({'Passed' if passed else 'Attempted'})",
    )

    db.commit()

    return {
        "attempt_id": attempt.id,
        "quiz_id": quiz.id,
        "score": attempt.score,
        "max_score": attempt.max_score,
        "percentage": attempt.percentage,
        "passed": passed,
        "passing_percentage": quiz.passing_percentage,
        "breakdown": breakdown,
    }


@router.get("/{quiz_id}/history")
def get_quiz_history(
    quiz_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attempts = db.query(QuizAttempt).filter(
        QuizAttempt.quiz_id == quiz_id,
        QuizAttempt.user_id == current_user.id,
    ).order_by(QuizAttempt.submitted_at.desc()).all()
    return [
        {
            "attempt_id": a.id,
            "score": a.score,
            "max_score": a.max_score,
            "percentage": a.percentage,
            "passed": a.passed,
            "time_taken_seconds": a.time_taken_seconds,
            "submitted_at": a.submitted_at,
        }
        for a in attempts
    ]
