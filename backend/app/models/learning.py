import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Boolean, DateTime, Integer, Float, ForeignKey, Text, JSON, UniqueConstraint
)
from sqlalchemy.orm import relationship
from app.core.database import Base


def generate_uuid():
    return str(uuid.uuid4())


def utc_now():
    return datetime.now(timezone.utc)


class CreatorProfile(Base):
    __tablename__ = "creator_profiles"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    display_name = Column(String(150), nullable=False, index=True)
    avatar_url = Column(String(500), nullable=True)
    bio = Column(Text, nullable=True)
    expertise = Column(JSON, default=list, nullable=False)
    skills = Column(JSON, default=list, nullable=False)
    qualifications = Column(String(300), nullable=True)
    social_links = Column(JSON, default=dict, nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    verification_status = Column(String(50), default="pending", nullable=False)  # pending, verified, rejected
    quality_score = Column(Float, default=0.0, nullable=False)
    followers_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", backref="creator_profile")
    courses = relationship("LearningCourse", back_populates="creator", cascade="all, delete-orphan")
    videos = relationship("CreatorVideo", back_populates="creator", cascade="all, delete-orphan")
    followers = relationship("CreatorFollower", back_populates="creator", cascade="all, delete-orphan")


class CreatorFollower(Base):
    __tablename__ = "creator_followers"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    creator_id = Column(String(36), ForeignKey("creator_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    follower_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    creator = relationship("CreatorProfile", back_populates="followers")

    __table_args__ = (
        UniqueConstraint("creator_id", "follower_user_id", name="uix_creator_follower"),
    )


class CreatorVideo(Base):
    __tablename__ = "creator_videos"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    creator_id = Column(String(36), ForeignKey("creator_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    thumbnail_url = Column(String(500), nullable=True)
    youtube_url = Column(String(500), nullable=False)
    category = Column(String(100), default="Technology", nullable=False, index=True)
    related_skills = Column(JSON, default=list, nullable=False)
    difficulty = Column(String(50), default="Beginner", nullable=False)
    materials = Column(JSON, default=list, nullable=False)
    moderation_status = Column(String(50), default="approved", nullable=False)  # draft, pending_review, approved, rejected
    view_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    creator = relationship("CreatorProfile", back_populates="videos")


class LearningCourse(Base):
    __tablename__ = "learning_courses"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    creator_id = Column(String(36), ForeignKey("creator_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False, index=True)
    slug = Column(String(220), index=True, nullable=True)
    thumbnail_url = Column(String(500), nullable=True)
    description = Column(Text, nullable=False)
    category = Column(String(100), default="Engineering & Technology", nullable=False, index=True)
    difficulty = Column(String(50), default="Beginner", nullable=False, index=True)
    skills = Column(JSON, default=list, nullable=False)
    related_careers = Column(JSON, default=list, nullable=False)
    estimated_hours = Column(Float, default=4.0, nullable=False)
    learning_objectives = Column(JSON, default=list, nullable=False)
    prerequisites = Column(JSON, default=list, nullable=False)
    require_sequential_unlock = Column(Boolean, default=False, nullable=False)
    moderation_status = Column(String(50), default="draft", nullable=False)  # draft, pending_review, approved, rejected
    is_published = Column(Boolean, default=False, nullable=False, index=True)
    avg_rating = Column(Float, default=0.0, nullable=False)
    review_count = Column(Integer, default=0, nullable=False)
    enrollment_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    creator = relationship("CreatorProfile", back_populates="courses")
    chapters = relationship("CourseChapter", back_populates="course", cascade="all, delete-orphan", order_by="CourseChapter.order_index")
    materials = relationship("LearningMaterial", back_populates="course", cascade="all, delete-orphan")
    enrollments = relationship("CourseEnrollment", back_populates="course", cascade="all, delete-orphan")
    quizzes = relationship("Quiz", back_populates="course", cascade="all, delete-orphan")
    reviews = relationship("CourseReview", back_populates="course", cascade="all, delete-orphan")


class CourseChapter(Base):
    __tablename__ = "course_chapters"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    course_id = Column(String(36), ForeignKey("learning_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    order_index = Column(Integer, default=0, nullable=False)
    require_quiz_pass = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    course = relationship("LearningCourse", back_populates="chapters")
    lessons = relationship("CourseLesson", back_populates="chapter", cascade="all, delete-orphan", order_by="CourseLesson.order_index")


class CourseLesson(Base):
    __tablename__ = "course_lessons"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    chapter_id = Column(String(36), ForeignKey("course_chapters.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    order_index = Column(Integer, default=0, nullable=False)
    youtube_url = Column(String(500), nullable=True)
    external_video_url = Column(String(500), nullable=True)
    content_markdown = Column(Text, nullable=True)
    code_example = Column(Text, nullable=True)
    code_language = Column(String(50), default="python", nullable=True)
    practice_exercise = Column(Text, nullable=True)
    estimated_minutes = Column(Integer, default=15, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    chapter = relationship("CourseChapter", back_populates="lessons")
    materials = relationship("LearningMaterial", back_populates="lesson", cascade="all, delete-orphan")


class LearningMaterial(Base):
    __tablename__ = "learning_materials"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    course_id = Column(String(36), ForeignKey("learning_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    lesson_id = Column(String(36), ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    material_type = Column(String(50), default="pdf", nullable=False)  # pdf, diagram, image, resource, notes
    file_url = Column(String(500), nullable=False)
    file_size_bytes = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    course = relationship("LearningCourse", back_populates="materials")
    lesson = relationship("CourseLesson", back_populates="materials")


class CourseEnrollment(Base):
    __tablename__ = "course_enrollments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(String(36), ForeignKey("learning_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    last_lesson_id = Column(String(36), nullable=True)
    progress_percentage = Column(Float, default=0.0, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    enrolled_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    course = relationship("LearningCourse", back_populates="enrollments")

    __table_args__ = (
        UniqueConstraint("user_id", "course_id", name="uix_user_learning_enrollment"),
    )


class LessonProgress(Base):
    __tablename__ = "lesson_progress"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    lesson_id = Column(String(36), ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(String(36), ForeignKey("learning_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    is_completed = Column(Boolean, default=False, nullable=False)
    exercise_completed = Column(Boolean, default=False, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    last_accessed_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "lesson_id", name="uix_user_lesson_progress"),
    )


class Quiz(Base):
    __tablename__ = "quizzes"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    course_id = Column(String(36), ForeignKey("learning_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    chapter_id = Column(String(36), ForeignKey("course_chapters.id", ondelete="SET NULL"), nullable=True, index=True)
    creator_id = Column(String(36), ForeignKey("creator_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    quiz_category = Column(String(50), default="chapter", nullable=False)  # chapter, topic, course, final, practice
    is_timed = Column(Boolean, default=False, nullable=False)
    time_limit_minutes = Column(Integer, nullable=True)
    passing_percentage = Column(Float, default=60.0, nullable=False)
    max_attempts = Column(Integer, default=3, nullable=False)
    randomize_questions = Column(Boolean, default=False, nullable=False)
    randomize_options = Column(Boolean, default=False, nullable=False)
    is_published = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    course = relationship("LearningCourse", back_populates="quizzes")
    questions = relationship("QuizQuestion", back_populates="quiz", cascade="all, delete-orphan", order_by="QuizQuestion.order_index")
    attempts = relationship("QuizAttempt", back_populates="quiz", cascade="all, delete-orphan")


class QuizQuestion(Base):
    __tablename__ = "quiz_questions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    quiz_id = Column(String(36), ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False, index=True)
    question_text = Column(Text, nullable=False)
    question_type = Column(String(50), default="mcq", nullable=False)  # mcq, multi_select, true_false, fill_blank, match, short_answer, coding
    options_json = Column(JSON, default=list, nullable=False)
    correct_answer_json = Column(JSON, nullable=False)
    explanation = Column(Text, nullable=True)
    difficulty = Column(String(50), default="Beginner", nullable=False)
    topic = Column(String(120), nullable=True)
    marks = Column(Float, default=1.0, nullable=False)
    ai_generated = Column(Boolean, default=False, nullable=False)
    approval_status = Column(String(50), default="approved", nullable=False)  # approved, pending_review, rejected
    order_index = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    quiz = relationship("Quiz", back_populates="questions")


class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    quiz_id = Column(String(36), ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    score = Column(Float, default=0.0, nullable=False)
    max_score = Column(Float, default=0.0, nullable=False)
    percentage = Column(Float, default=0.0, nullable=False)
    passed = Column(Boolean, default=False, nullable=False)
    time_taken_seconds = Column(Integer, default=0, nullable=False)
    status = Column(String(50), default="completed", nullable=False)  # completed, pending_review
    started_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    submitted_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    quiz = relationship("Quiz", back_populates="attempts")
    responses = relationship("QuizResponse", back_populates="attempt", cascade="all, delete-orphan")


class QuizResponse(Base):
    __tablename__ = "quiz_responses"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    attempt_id = Column(String(36), ForeignKey("quiz_attempts.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(String(36), ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    student_answer_json = Column(JSON, nullable=True)
    is_correct = Column(Boolean, nullable=True)
    marks_awarded = Column(Float, default=0.0, nullable=False)
    feedback = Column(Text, nullable=True)

    attempt = relationship("QuizAttempt", back_populates="responses")


class CourseReview(Base):
    __tablename__ = "course_reviews"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    course_id = Column(String(36), ForeignKey("learning_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    rating = Column(Integer, nullable=False)
    clarity_rating = Column(Integer, default=5, nullable=False)
    usefulness_rating = Column(Integer, default=5, nullable=False)
    accuracy_rating = Column(Integer, default=5, nullable=False)
    comment = Column(Text, nullable=True)
    is_flagged = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    course = relationship("LearningCourse", back_populates="reviews")

    __table_args__ = (
        UniqueConstraint("course_id", "user_id", name="uix_user_course_review"),
    )


class ContentReport(Base):
    __tablename__ = "content_reports"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    reporter_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    target_type = Column(String(50), nullable=False)  # course, video, review, creator
    target_id = Column(String(36), nullable=False, index=True)
    reason = Column(Text, nullable=False)
    status = Column(String(50), default="open", nullable=False)  # open, resolved, dismissed
    admin_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    link_view = Column(String(100), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
