from sqlalchemy.orm import Session
from app.models.user import User
from app.models.learning import (
    CreatorProfile,
    CreatorVideo,
    LearningCourse,
    CourseChapter,
    CourseLesson,
    Quiz,
    QuizQuestion,
)


def seed_learning_data(db: Session) -> None:
    """Idempotently seed initial interactive courses, chapters, lessons, videos, and multi-type quizzes."""
    if db.query(LearningCourse).count() > 0:
        return

    # Attach initial verified creator profile to admin/mentor user if present
    owner = db.query(User).filter(User.role.in_(["mentor", "admin"])).first()
    if not owner:
        return

    creator = db.query(CreatorProfile).filter(CreatorProfile.user_id == owner.id).first()
    if not creator:
        creator = CreatorProfile(
            user_id=owner.id,
            display_name="SkillGen Curriculum Lab",
            avatar_url="https://api.dicebear.com/7.x/bottts/svg?seed=curriculum",
            bio="Structured, hands-on engineering, cloud, and career-readiness courses inspired by interactive mobile learning.",
            expertise=["Python", "Cloud Architecture", "Data Structures", "SQL"],
            skills=["Python", "Linux", "AWS", "SQL", "Algorithms"],
            qualifications="Curriculum Engineering & Industry Mentorship Team",
            social_links={"youtube": "https://youtube.com", "github": "https://github.com"},
            is_verified=True,
            verification_status="verified",
            quality_score=4.8,
            followers_count=0,
        )
        db.add(creator)
        db.flush()

    courses_spec = [
        {
            "title": "Python Programming Foundations",
            "slug": "python-programming-foundations",
            "thumbnail_url": "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=600",
            "description": "Master Python syntax, control flow, functions, and data structures through bite-sized chapters, YouTube lessons, code examples, and interactive quizzes.",
            "category": "Engineering & Technology",
            "difficulty": "Beginner",
            "skills": ["Python", "Programming", "Algorithms", "Problem Solving"],
            "related_careers": ["Software Engineer", "AI/ML Engineer", "Data Scientist", "Cloud Engineer"],
            "estimated_hours": 6.0,
            "learning_objectives": [
                "Write clean Python functions and loops",
                "Use lists, dictionaries, and sets effectively",
                "Debug common runtime and logic errors",
            ],
            "prerequisites": ["Basic computer literacy"],
            "chapters": [
                {
                    "title": "Chapter 1: Variables, Types & Control Flow",
                    "description": "Understand Python data types, conditionals, and loops.",
                    "lessons": [
                        {
                            "title": "1.1 Variables & Dynamic Typing",
                            "youtube_url": "https://www.youtube.com/watch?v=_uQrJ0TkZlc",
                            "content_markdown": "Python binds names to objects dynamically. Common built-in types include `int`, `float`, `str`, and `bool`.\n\nUse `type(value)` to inspect any object's type at runtime.",
                            "code_example": "name = 'SkillGen'\nscore = 95\nis_ready = True\nprint(f'{name}: {score} ({type(score).__name__})')",
                            "code_language": "python",
                            "practice_exercise": "Create variables for your target career title and weekly study hours, then print a formatted summary.",
                            "estimated_minutes": 15,
                        },
                        {
                            "title": "1.2 Conditionals & Loops",
                            "youtube_url": "https://www.youtube.com/watch?v=DZwmZ8Usvnk",
                            "content_markdown": "Use `if / elif / else` for branching and `for` / `while` loops for iteration. Python uses 4-space indentation to define blocks.",
                            "code_example": "for step in range(1, 4):\n    print('Milestone', step)",
                            "code_language": "python",
                            "practice_exercise": "Write a loop that prints all even numbers from 2 to 10.",
                            "estimated_minutes": 20,
                        },
                    ],
                    "quiz": {
                        "title": "Chapter 1 Quiz: Python Basics",
                        "quiz_category": "chapter",
                        "questions": [
                            {
                                "question_text": "Which function returns the data type of a Python variable?",
                                "question_type": "mcq",
                                "options_json": ["typeof()", "type()", "kind()", "var_type()"],
                                "correct_answer_json": 1,
                                "explanation": "`type(x)` is the built-in Python function that returns the class/type of `x`.",
                                "difficulty": "Beginner",
                                "topic": "Variables",
                                "marks": 1.0,
                            },
                            {
                                "question_text": "Select all valid built-in Python collection types:",
                                "question_type": "multi_select",
                                "options_json": ["list", "dict", "tuple", "arraylist"],
                                "correct_answer_json": [0, 1, 2],
                                "explanation": "`list`, `dict`, and `tuple` are built-in Python types; `arraylist` is from Java.",
                                "difficulty": "Beginner",
                                "topic": "Data Types",
                                "marks": 2.0,
                            },
                            {
                                "question_text": "True or False: Python uses indentation rather than curly braces `{}` to define code blocks.",
                                "question_type": "true_false",
                                "options_json": ["True", "False"],
                                "correct_answer_json": True,
                                "explanation": "Indentation is syntactically required in Python to delimit blocks.",
                                "difficulty": "Beginner",
                                "topic": "Syntax",
                                "marks": 1.0,
                            },
                            {
                                "question_text": "Fill in the blank: Use the ______ keyword to define a function in Python.",
                                "question_type": "fill_blank",
                                "options_json": [],
                                "correct_answer_json": "def",
                                "explanation": "Functions in Python are declared with `def function_name():`.",
                                "difficulty": "Beginner",
                                "topic": "Functions",
                                "marks": 1.0,
                            },
                            {
                                "question_text": "Match each Python literal to its type:",
                                "question_type": "match",
                                "options_json": {
                                    "left": ["[1, 2, 3]", "{'a': 1}", "(1, 2)"],
                                    "right": ["dict", "tuple", "list"],
                                },
                                "correct_answer_json": {"[1, 2, 3]": "list", "{'a': 1}": "dict", "(1, 2)": "tuple"},
                                "explanation": "Square brackets create a list, curly key-value pairs create a dict, parentheses create a tuple.",
                                "difficulty": "Beginner",
                                "topic": "Collections",
                                "marks": 3.0,
                            },
                            {
                                "question_text": "Write a Python function `square(n)` that returns `n * n`.",
                                "question_type": "coding",
                                "options_json": {"language": "python", "starter_code": "def square(n):\n    # return n squared\n    pass"},
                                "correct_answer_json": "return n * n",
                                "explanation": "A valid implementation returns `n * n` or `n ** 2`.",
                                "difficulty": "Beginner",
                                "topic": "Functions",
                                "marks": 2.0,
                            },
                        ],
                    },
                },
            ],
        },
        {
            "title": "Cloud Computing & Linux Essentials",
            "slug": "cloud-computing-linux-essentials",
            "thumbnail_url": "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=600",
            "description": "Learn Linux CLI navigation, networking fundamentals, VPCs, and cloud compute models tailored for aspiring Cloud and DevOps Engineers.",
            "category": "Engineering & Technology",
            "difficulty": "Intermediate",
            "skills": ["Linux", "Cloud Computing", "Networking", "AWS"],
            "related_careers": ["Cloud Engineer", "Network Engineer", "Cybersecurity Analyst", "Software Engineer"],
            "estimated_hours": 5.0,
            "learning_objectives": [
                "Navigate Linux filesystems and permissions",
                "Explain IaaS, PaaS, and SaaS models",
                "Understand CIDR blocks and cloud security groups",
            ],
            "prerequisites": ["Basic OS familiarity"],
            "chapters": [
                {
                    "title": "Chapter 1: Linux CLI & Cloud Models",
                    "description": "Essential shell commands and cloud service tiers.",
                    "lessons": [
                        {
                            "title": "1.1 Linux Filesystem & Permissions",
                            "youtube_url": "https://www.youtube.com/watch?v=ROjZy1WbCIA",
                            "content_markdown": "Linux organizes files under `/` (root). Use `ls -la`, `chmod`, and `ps aux` to inspect permissions and running processes.",
                            "code_example": "chmod 600 secret.pem\nls -la secret.pem",
                            "code_language": "bash",
                            "practice_exercise": "Explain why SSH private keys require `chmod 600` permissions.",
                            "estimated_minutes": 18,
                        }
                    ],
                    "quiz": {
                        "title": "Chapter 1 Quiz: Linux & Cloud",
                        "quiz_category": "chapter",
                        "questions": [
                            {
                                "question_text": "Which command changes file permissions in Linux?",
                                "question_type": "mcq",
                                "options_json": ["chown", "chmod", "chgrp", "lsmod"],
                                "correct_answer_json": 1,
                                "explanation": "`chmod` (change mode) modifies read, write, and execute permissions.",
                                "difficulty": "Intermediate",
                                "topic": "Linux",
                                "marks": 1.0,
                            },
                            {
                                "question_text": "Explain one difference between IaaS and PaaS.",
                                "question_type": "short_answer",
                                "options_json": [],
                                "correct_answer_json": "IaaS provides virtualized infrastructure while PaaS manages the runtime and OS",
                                "explanation": "IaaS gives control over VMs and OS; PaaS lets developers deploy code without managing OS patches.",
                                "difficulty": "Intermediate",
                                "topic": "Cloud Models",
                                "marks": 2.0,
                            },
                        ],
                    },
                }
            ],
        },
        {
            "title": "SQL & Data Analytics Fundamentals",
            "slug": "sql-data-analytics-fundamentals",
            "thumbnail_url": "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=600",
            "description": "Query relational databases using SELECT, JOIN, GROUP BY, and aggregate functions for Data Science and Business Analysis.",
            "category": "Management & Business",
            "difficulty": "Beginner",
            "skills": ["SQL", "Data Analysis", "PostgreSQL", "Business Intelligence"],
            "related_careers": ["Data Scientist", "Business Analyst", "Financial Analyst", "Software Engineer"],
            "estimated_hours": 4.5,
            "learning_objectives": [
                "Write filtered SELECT queries with WHERE and ORDER BY",
                "Combine tables using INNER and LEFT JOINs",
                "Summarize datasets using GROUP BY and HAVING",
            ],
            "prerequisites": ["Spreadsheet basics"],
            "chapters": [
                {
                    "title": "Chapter 1: Relational Queries & Joins",
                    "description": "Core SQL syntax for querying structured tables.",
                    "lessons": [
                        {
                            "title": "1.1 SELECT, WHERE & Aggregations",
                            "youtube_url": "https://www.youtube.com/watch?v=HXV3zeQKqGY",
                            "content_markdown": "SQL retrieves structured rows using `SELECT ... FROM ... WHERE ... GROUP BY ...`.",
                            "code_example": "SELECT category, COUNT(*) AS total\nFROM careers\nGROUP BY category\nORDER BY total DESC;",
                            "code_language": "sql",
                            "practice_exercise": "Write a query to count all courses grouped by difficulty.",
                            "estimated_minutes": 15,
                        }
                    ],
                    "quiz": {
                        "title": "Chapter 1 Quiz: SQL Queries",
                        "quiz_category": "chapter",
                        "questions": [
                            {
                                "question_text": "Which SQL clause filters grouped aggregate results?",
                                "question_type": "mcq",
                                "options_json": ["WHERE", "HAVING", "ORDER BY", "DISTINCT"],
                                "correct_answer_json": 1,
                                "explanation": "`WHERE` filters rows before grouping; `HAVING` filters groups after `GROUP BY`.",
                                "difficulty": "Beginner",
                                "topic": "SQL",
                                "marks": 1.0,
                            }
                        ],
                    },
                }
            ],
        },
    ]

    for c_spec in courses_spec:
        course = LearningCourse(
            creator_id=creator.id,
            title=c_spec["title"],
            slug=c_spec["slug"],
            thumbnail_url=c_spec["thumbnail_url"],
            description=c_spec["description"],
            category=c_spec["category"],
            difficulty=c_spec["difficulty"],
            skills=c_spec["skills"],
            related_careers=c_spec["related_careers"],
            estimated_hours=c_spec["estimated_hours"],
            learning_objectives=c_spec["learning_objectives"],
            prerequisites=c_spec["prerequisites"],
            moderation_status="approved",
            is_published=True,
            avg_rating=4.8,
            review_count=1,
        )
        db.add(course)
        db.flush()

        for ch_idx, ch_spec in enumerate(c_spec["chapters"]):
            chapter = CourseChapter(
                course_id=course.id,
                title=ch_spec["title"],
                description=ch_spec["description"],
                order_index=ch_idx,
                require_quiz_pass=False,
            )
            db.add(chapter)
            db.flush()

            for l_idx, l_spec in enumerate(ch_spec["lessons"]):
                lesson = CourseLesson(
                    chapter_id=chapter.id,
                    title=l_spec["title"],
                    order_index=l_idx,
                    youtube_url=l_spec.get("youtube_url"),
                    content_markdown=l_spec.get("content_markdown"),
                    code_example=l_spec.get("code_example"),
                    code_language=l_spec.get("code_language", "python"),
                    practice_exercise=l_spec.get("practice_exercise"),
                    estimated_minutes=l_spec.get("estimated_minutes", 15),
                )
                db.add(lesson)

            q_spec = ch_spec.get("quiz")
            if q_spec:
                quiz = Quiz(
                    course_id=course.id,
                    chapter_id=chapter.id,
                    creator_id=creator.id,
                    title=q_spec["title"],
                    quiz_category=q_spec.get("quiz_category", "chapter"),
                    passing_percentage=60.0,
                    max_attempts=5,
                    is_published=True,
                )
                db.add(quiz)
                db.flush()
                for q_idx, qq in enumerate(q_spec["questions"]):
                    db.add(
                        QuizQuestion(
                            quiz_id=quiz.id,
                            question_text=qq["question_text"],
                            question_type=qq["question_type"],
                            options_json=qq.get("options_json", []),
                            correct_answer_json=qq["correct_answer_json"],
                            explanation=qq.get("explanation"),
                            difficulty=qq.get("difficulty", "Beginner"),
                            topic=qq.get("topic"),
                            marks=qq.get("marks", 1.0),
                            ai_generated=False,
                            approval_status="approved",
                            order_index=q_idx,
                        )
                    )

    # Seed 1 sample standalone video
    db.add(
        CreatorVideo(
            creator_id=creator.id,
            title="How to Transition into Cloud Engineering in 2026",
            description="Step-by-step breakdown of Linux, Python, networking, and AWS certifications.",
            thumbnail_url="https://images.unsplash.com/photo-1518770660439-4636190af475?w=600",
            youtube_url="https://www.youtube.com/watch?v=3hLmDS179YE",
            category="Engineering & Technology",
            related_skills=["Cloud Computing", "Linux", "AWS", "Python"],
            difficulty="Beginner",
            moderation_status="approved",
        )
    )
    db.commit()
