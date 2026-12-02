import logging
import re
from sqlalchemy.orm import Session
from app.models.career import (
    CareerCategory, Career, CareerSkill, CareerSubject, CareerQualification,
    CareerExam, CareerCourse, CareerRelatedRole
)
from app.models.subject import EducationStream, AcademicSubject, CareerSubjectMapping
from app.services.career_data import CAREER_CATEGORIES, CAREERS_60

logger = logging.getLogger("skillgen.career_seeder")

def slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r'[^\w\s-]', '', text)
    return re.sub(r'[-\s]+', '-', text)

# Expanded Streams and Subjects for Subject-to-Career Discovery
EXTENDED_STREAMS = [
    {
        "name": "Diploma Computer Engineering",
        "code": "DIPLOMA_CS",
        "description": "Technical diploma curriculum covering networks, databases, programming, and system hardware.",
        "subjects": [
            ("Data Communication & Computer Networks", "DCN", "Networking"),
            ("Database Management Systems", "DBMS", "Databases"),
            ("Cloud Computing", "CLC", "Infrastructure"),
            ("Java Programming", "JAVA", "Programming"),
            ("Python Programming", "PYTHON", "Programming"),
            ("Data Structures & Algorithms", "DSA", "Computer Science"),
            ("Operating Systems & Linux", "OS", "Systems"),
            ("Computer Graphics", "CG", "Visual"),
        ]
    },
    {
        "name": "11th & 12th Science (PCM / PCMB)",
        "code": "HSC_SCIENCE",
        "description": "Higher secondary foundations in mathematics, physical sciences, biology, and computing fundamentals.",
        "subjects": [
            ("Advanced Mathematics & Calculus", "MATH_HSC", "Mathematics"),
            ("Physics & Electronics", "PHYS_HSC", "Science"),
            ("Computer Science & C++", "CS_HSC", "Programming"),
            ("Chemistry & Chemical Sciences", "CHEM_HSC", "Science"),
            ("Biology & Life Sciences", "BIO_HSC", "Science"),
        ]
    },
    {
        "name": "Commerce & Business Studies",
        "code": "COMMERCE",
        "description": "Curriculum covering financial accounting, economics, quantitative mathematics, and business law.",
        "subjects": [
            ("Accountancy & Financial Statements", "ACCT", "Finance"),
            ("Economics & Market Analysis", "ECON", "Economics"),
            ("Business Studies & Management", "BST", "Management"),
            ("Commercial Mathematics & Statistics", "COMM_MATH", "Quantitative"),
            ("Banking & Insurance Principles", "BANK_INS", "Finance"),
        ]
    },
    {
        "name": "Humanities & Social Sciences (Arts)",
        "code": "ARTS_HUMANITIES",
        "description": "Liberal arts foundations in political science, history, sociology, and language communications.",
        "subjects": [
            ("Political Science & Indian Polity", "POL_SCI", "Social Sciences"),
            ("Indian & World History", "HISTORY", "Humanities"),
            ("Economics & Public Policy", "ECON_PUB", "Social Sciences"),
            ("English & Public Communication", "ENG_COMM", "Languages"),
            ("Sociology & Social Justice", "SOCIOLOGY", "Social Sciences"),
            ("Psychology & Human Behavior", "PSYCH", "Behavioral Sciences"),
        ]
    },
    {
        "name": "Law & Legal Studies",
        "code": "LAW_LEGAL",
        "description": "Foundational curriculum covering constitutional jurisprudence, criminal law, and commercial statutes.",
        "subjects": [
            ("Constitutional Law & Jurisprudence", "CONST_LAW", "Law"),
            ("Criminal Law & Justice System", "CRIM_LAW", "Law"),
            ("Corporate & Contract Law", "CORP_LAW", "Law"),
            ("Legal Reasoning & Aptitude", "LEGAL_APT", "Law"),
        ]
    },
    {
        "name": "Medical & Life Sciences",
        "code": "MEDICAL_HEALTH",
        "description": "Foundations in human anatomy, physiology, pharmacology, and clinical diagnostics.",
        "subjects": [
            ("Human Anatomy & Physiology", "ANAT_PHYS", "Medical"),
            ("Pharmacology & Therapeutics", "PHARMACOL", "Medical"),
            ("Biochemistry & Pathology", "BIOCHEM", "Medical"),
            ("Community Health & Preventive Medicine", "COMM_HEALTH", "Medical"),
        ]
    },
    {
        "name": "Undergraduate Computer Science & IT",
        "code": "BTECH_CS",
        "description": "Undergraduate curriculum focusing on algorithms, networks, software architecture, and AI.",
        "subjects": [
            ("Artificial Intelligence & Machine Learning", "AI_ML", "Computer Science"),
            ("Cybersecurity & Cryptography", "CYBER_SEC", "Security"),
            ("Software Engineering & System Design", "SYS_DESIGN", "Software"),
            ("Robotics & Embedded Systems", "ROBOTICS", "Hardware"),
        ]
    }
]

def ensure_database_schema(db: Session):
    """Adds missing columns dynamically so existing SQLite databases are seamlessly upgraded."""
    if db.bind.dialect.name != "sqlite":
        # PostgreSQL tables are created with the latest schema directly via SQLAlchemy metadata
        return
    conn = db.connection()
    try:
        # Check careers columns
        careers_cols_needed = {
            "slug": "VARCHAR(150)",
            "sector": "VARCHAR(50) DEFAULT 'Private'",
            "work_type": "VARCHAR(50) DEFAULT 'Technical'",
            "minimum_education": "VARCHAR(100) DEFAULT 'Bachelor''s Degree'",
            "is_government": "BOOLEAN DEFAULT 0",
            "official_website": "VARCHAR(255)",
            "starting_salary": "VARCHAR(100) DEFAULT '₹5 - ₹10 LPA'",
            "experienced_salary": "VARCHAR(100) DEFAULT '₹15 - ₹35 LPA'",
            "responsibilities": "JSON DEFAULT '[]'",
            "eligibility_criteria": "JSON DEFAULT '{}'",
            "advantages": "JSON DEFAULT '[]'",
            "challenges": "JSON DEFAULT '[]'",
            "updated_at": "TIMESTAMP"
        }
        res = conn.exec_driver_sql("PRAGMA table_info(careers)")
        existing_careers_cols = {row[1] for row in res.fetchall()}
        for col, col_def in careers_cols_needed.items():
            if col not in existing_careers_cols:
                conn.exec_driver_sql(f"ALTER TABLE careers ADD COLUMN {col} {col_def}")

        # Check career_recommendations columns
        rec_cols_needed = {
            "matching_traits": "JSON DEFAULT '[]'",
            "skills_acquired": "JSON DEFAULT '[]'",
            "skills_to_develop": "JSON DEFAULT '[]'",
            "matched_subjects": "JSON DEFAULT '[]'"
        }
        res = conn.exec_driver_sql("PRAGMA table_info(career_recommendations)")
        existing_rec_cols = {row[1] for row in res.fetchall()}
        for col, col_def in rec_cols_needed.items():
            if col not in existing_rec_cols:
                conn.exec_driver_sql(f"ALTER TABLE career_recommendations ADD COLUMN {col} {col_def}")

        db.commit()
    except Exception as e:
        db.rollback()
        logger.warning(f"Schema upgrade note (table may be fresh or postgres): {e}")

def seed_categories(db: Session):
    """Seed or update all 11 Career Categories."""
    for cat_data in CAREER_CATEGORIES:
        existing = db.query(CareerCategory).filter(CareerCategory.name == cat_data["name"]).first()
        if not existing:
            cat = CareerCategory(
                name=cat_data["name"],
                description=cat_data["description"],
                icon=cat_data["icon"]
            )
            db.add(cat)
        else:
            existing.description = cat_data["description"]
            existing.icon = cat_data["icon"]
    db.commit()

def seed_streams_and_subjects(db: Session):
    """Seed educational streams and academic subjects."""
    for s_data in EXTENDED_STREAMS:
        stream = db.query(EducationStream).filter(EducationStream.code == s_data["code"]).first()
        if not stream:
            stream = EducationStream(
                name=s_data["name"],
                code=s_data["code"],
                description=s_data["description"]
            )
            db.add(stream)
            db.flush()

        for sub_name, sub_code, sub_cat in s_data["subjects"]:
            sub = db.query(AcademicSubject).filter(
                AcademicSubject.stream_id == stream.id,
                AcademicSubject.code == sub_code
            ).first()
            if not sub:
                sub = AcademicSubject(
                    stream_id=stream.id,
                    name=sub_name,
                    code=sub_code,
                    category=sub_cat,
                    description=f"Core subject for {stream.name}: {sub_name}."
                )
                db.add(sub)
    db.commit()

def seed_all_60_careers(db: Session, force: bool = False):
    """Seed or update all 60 careers with full relational child tables."""
    ensure_database_schema(db)
    seed_categories(db)
    seed_streams_and_subjects(db)

    # Check if already seeded to avoid slow redundant deletions/insertions on every startup
    existing_count = db.query(Career).count()
    if not force and existing_count >= len(CAREERS_60):
        logger.info(f"Database already has {existing_count} careers seeded. Skipping duplicate seeding.")
        return

    # Cache categories by name
    categories = {c.name: c for c in db.query(CareerCategory).all()}
    # Cache all subjects by name (case-insensitive)
    all_subjects = {s.name.lower(): s for s in db.query(AcademicSubject).all()}

    logger.info(f"Starting seed of {len(CAREERS_60)} careers...")

    for c_data in CAREERS_60:
        cat_name = c_data["category"]
        category = categories.get(cat_name)
        cat_id = category.id if category else None

        career = db.query(Career).filter(Career.title == c_data["title"]).first()
        if not career:
            career = Career(
                title=c_data["title"],
                slug=slugify(c_data["title"]),
                category_id=cat_id,
                description=c_data["description"],
                sector=c_data.get("sector", "Private"),
                work_type=c_data.get("work_type", "Technical"),
                minimum_education=c_data.get("minimum_education", "Bachelor's Degree"),
                demand_level=c_data.get("demand_level", "High"),
                is_government=c_data.get("is_government", False),
                official_website=c_data.get("official_website"),
                starting_salary=c_data.get("starting_salary", "₹5 - ₹10 LPA"),
                experienced_salary=c_data.get("experienced_salary", "₹15 - ₹35 LPA"),
                average_salary=c_data.get("average_salary", "₹8 - ₹18 LPA"),
                responsibilities=c_data.get("responsibilities", []),
                required_skills=c_data.get("required_skills", []),
                educational_qualifications=c_data.get("educational_qualifications", []),
                eligibility_criteria=c_data.get("eligibility_criteria", {}),
                advantages=c_data.get("advantages", []),
                challenges=c_data.get("challenges", []),
                roadmap=c_data.get("roadmap", []),
                future_opportunities=c_data.get("future_opportunities", []),
                related_professions=c_data.get("related_professions", [])
            )
            db.add(career)
            db.flush()
        else:
            # Update fields
            career.category_id = cat_id
            career.description = c_data["description"]
            career.sector = c_data.get("sector", "Private")
            career.work_type = c_data.get("work_type", "Technical")
            career.minimum_education = c_data.get("minimum_education", "Bachelor's Degree")
            career.demand_level = c_data.get("demand_level", "High")
            career.is_government = c_data.get("is_government", False)
            career.official_website = c_data.get("official_website")
            career.starting_salary = c_data.get("starting_salary", "₹5 - ₹10 LPA")
            career.experienced_salary = c_data.get("experienced_salary", "₹15 - ₹35 LPA")
            career.average_salary = c_data.get("average_salary", "₹8 - ₹18 LPA")
            career.responsibilities = c_data.get("responsibilities", [])
            career.required_skills = c_data.get("required_skills", [])
            career.educational_qualifications = c_data.get("educational_qualifications", [])
            career.eligibility_criteria = c_data.get("eligibility_criteria", {})
            career.advantages = c_data.get("advantages", [])
            career.challenges = c_data.get("challenges", [])
            career.roadmap = c_data.get("roadmap", [])
            career.future_opportunities = c_data.get("future_opportunities", [])
            career.related_professions = c_data.get("related_professions", [])
            db.flush()

        # Seed child tables (clean existing child records for idempotency)
        # 1. Skills
        db.query(CareerSkill).filter(CareerSkill.career_id == career.id).delete()
        for sk in c_data.get("required_skills", []):
            db.add(CareerSkill(
                career_id=career.id,
                skill_name=sk,
                skill_type="Technical" if c_data.get("work_type") == "Technical" else "Core"
            ))

        # 2. Qualifications
        db.query(CareerQualification).filter(CareerQualification.career_id == career.id).delete()
        for qual in c_data.get("educational_qualifications", []):
            db.add(CareerQualification(
                career_id=career.id,
                qualification_title=qual,
                education_level=c_data.get("minimum_education", "Bachelor's Degree"),
                is_mandatory=True
            ))

        # 3. Exams
        db.query(CareerExam).filter(CareerExam.career_id == career.id).delete()
        for exam in c_data.get("exams", []):
            db.add(CareerExam(
                career_id=career.id,
                exam_name=exam.get("name", "Entrance Exam"),
                conducting_body=exam.get("conducting_body"),
                exam_level=exam.get("level", "National"),
                official_url=exam.get("official_url")
            ))

        # 4. Courses
        db.query(CareerCourse).filter(CareerCourse.career_id == career.id).delete()
        for crs in c_data.get("courses", []):
            db.add(CareerCourse(
                career_id=career.id,
                course_title=crs.get("course_title", "Certified Course"),
                provider=crs.get("provider", "NPTEL"),
                url=crs.get("url")
            ))

        # 5. Related Roles
        db.query(CareerRelatedRole).filter(CareerRelatedRole.career_id == career.id).delete()
        for role in c_data.get("related_professions", []):
            db.add(CareerRelatedRole(
                career_id=career.id,
                role_title=role
            ))

        # 6. Subjects & CareerSubjectMapping
        db.query(CareerSubject).filter(CareerSubject.career_id == career.id).delete()
        db.query(CareerSubjectMapping).filter(CareerSubjectMapping.career_id == career.id).delete()
        mapped_subject_ids = set()

        for sub_name in c_data.get("relevant_subjects", []):
            db.add(CareerSubject(
                career_id=career.id,
                subject_name=sub_name,
                importance="High",
                weight=1.0
            ))

            # Also create CareerSubjectMapping if an AcademicSubject matches
            matched_academic = None
            sub_lower = sub_name.lower()
            for name_k, acad_sub in all_subjects.items():
                if sub_lower in name_k or name_k in sub_lower:
                    matched_academic = acad_sub
                    break

            if matched_academic and matched_academic.id not in mapped_subject_ids:
                mapped_subject_ids.add(matched_academic.id)
                db.add(CareerSubjectMapping(
                    career_id=career.id,
                    subject_id=matched_academic.id,
                    weight=5.0,
                    importance="High"
                ))

    db.commit()
    logger.info("Successfully seeded all 60 careers with full relational structures!")
