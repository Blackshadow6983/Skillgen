import logging
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from app.core.security import hash_password
from app.models.user import User, UserProfile, UserEducation, UserPurpose
from app.models.career import CareerCategory, Career, AssessmentQuestion
from app.models.subject import EducationStream, AcademicSubject, CareerSubjectMapping
from app.models.course import CourseProvider, Course
from app.models.community import Community, CommunityChannel, MentorshipProfile
from app.models.hackathon import Hackathon
from app.services.career_seeder import seed_all_60_careers

logger = logging.getLogger("skillgen.seed")

def seed_database(db: Session):
    """Populates database with initial rich, verified catalogue data."""
    # Ensure all 60 careers, categories, exams, and skills are seeded
    seed_all_60_careers(db)

    # Check if already seeded
    if db.query(User).filter(User.email == "admin@skillgen.io").first():
        logger.info("Database users and courses already seeded. Skipping core users.")
        return

    logger.info("Starting SkillGen seed process...")

    # 1. Admin User & Test Users
    admin = User(
        email="admin@skillgen.io",
        hashed_password=hash_password("AdminPass123!"),
        is_verified=True,
        is_new_user=False,
        is_onboarded=True,
        primary_purpose="career_guidance",
        role="admin"
    )
    db.add(admin)
    db.flush()

    admin_profile = UserProfile(
        user_id=admin.id,
        full_name="SkillGen Administrator",
        phone_number="+91 9876543210",
        bio="Lead Administrator and Curator at SkillGen Platform.",
        avatar_url="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
        reputation_points=1000,
        reputation_level="Community Leader"
    )
    db.add(admin_profile)

    admin_edu = UserEducation(
        user_id=admin.id,
        current_education="Postgraduate",
        institution_name="SkillGen Innovation Hub",
        current_course_branch="Computer Science & AI"
    )
    db.add(admin_edu)

    # 2. Mentor 1: Rohan Sharma
    mentor1 = User(
        email="rohan.mentor@skillgen.io",
        hashed_password=hash_password("MentorPass123!"),
        is_verified=True,
        is_new_user=False,
        is_onboarded=True,
        primary_purpose="communities",
        role="mentor"
    )
    db.add(mentor1)
    db.flush()

    mentor1_profile = UserProfile(
        user_id=mentor1.id,
        full_name="Rohan Sharma",
        phone_number="+91 9123456789",
        bio="Senior Cloud Architect & AWS Community Builder. Passionate about helping students navigate cloud and distributed systems.",
        avatar_url="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
        reputation_points=450,
        reputation_level="Mentor"
    )
    db.add(mentor1_profile)

    mentor1_spec = MentorshipProfile(
        user_id=mentor1.id,
        headline="Senior Cloud Solutions Architect | AWS & Kubernetes Specialist",
        expertise=["Cloud Architecture", "AWS / Azure", "Kubernetes", "Linux & DevOps"],
        experience_years=5,
        linkedin_url="https://linkedin.com",
        github_url="https://github.com",
        available_slots=4,
        is_verified=True,
        rating="4.95"
    )
    db.add(mentor1_spec)

    # Mentor 2: Priya Patel
    mentor2 = User(
        email="priya.mentor@skillgen.io",
        hashed_password=hash_password("MentorPass123!"),
        is_verified=True,
        is_new_user=False,
        is_onboarded=True,
        primary_purpose="career_guidance",
        role="mentor"
    )
    db.add(mentor2)
    db.flush()

    mentor2_profile = UserProfile(
        user_id=mentor2.id,
        full_name="Priya Patel",
        phone_number="+91 9988776655",
        bio="Machine Learning Engineer & Data Scientist. Guiding students in building production ML pipelines and NLP architectures.",
        avatar_url="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
        reputation_points=380,
        reputation_level="Mentor"
    )
    db.add(mentor2_profile)

    mentor2_spec = MentorshipProfile(
        user_id=mentor2.id,
        headline="Staff ML Engineer | Deep Learning & Applied AI",
        expertise=["Python", "Machine Learning", "PyTorch", "Data Science & MLOps"],
        experience_years=4,
        linkedin_url="https://linkedin.com",
        github_url="https://github.com",
        available_slots=3,
        is_verified=True,
        rating="4.98"
    )
    db.add(mentor2_spec)

    # 3. Assessment Questions (10 Dimensions)
    if not db.query(AssessmentQuestion).first():
        q1 = AssessmentQuestion(
            category="daily_activities",
            question_text="When working on a project or hobby, which activity do you find most engaging?",
            question_type="multiple_choice",
            weight=1.2,
            order_index=1,
            options=[
                {"text": "Connecting systems, configuring networks, or managing technical setups", "traits": {"technical": 1.0, "analytical": 0.5}},
                {"text": "Writing code to build an interactive application or automation tool", "traits": {"technical": 0.9, "creative": 0.6}},
                {"text": "Designing visually appealing visuals, interfaces, or presentation decks", "traits": {"creative": 1.0, "interpersonal": 0.4}},
                {"text": "Investigating complex data patterns, statistics, and solving logical puzzles", "traits": {"analytical": 1.0, "research": 0.7}}
            ]
        )

        q2 = AssessmentQuestion(
            category="academic_interests",
            question_text="Which type of academic subject typically excites you the most?",
            question_type="multiple_choice",
            weight=1.1,
            order_index=2,
            options=[
                {"text": "Computer Networks, Operating Systems, and Distributed Computing", "traits": {"technical": 1.0, "analytical": 0.6}},
                {"text": "Mathematics, Probability, Statistics, and AI Algorithms", "traits": {"analytical": 1.0, "research": 0.8}},
                {"text": "Design, Human-Computer Interaction, and Media Studies", "traits": {"creative": 1.0, "interpersonal": 0.5}},
                {"text": "Finance, Economics, and Market Business Strategies", "traits": {"entrepreneurial": 1.0, "analytical": 0.7}}
            ]
        )

        q3 = AssessmentQuestion(
            category="problem_solving",
            question_text="How do you usually approach an ambiguous, difficult problem?",
            question_type="multiple_choice",
            weight=1.0,
            order_index=3,
            options=[
                {"text": "Break it down methodically into algorithmic steps and logical sub-problems", "traits": {"analytical": 1.0, "technical": 0.7}},
                {"text": "Brainstorm creative non-standard ideas and sketch out user experiences", "traits": {"creative": 1.0, "entrepreneurial": 0.6}},
                {"text": "Audit the system logs, test security boundaries, and trace root causes", "traits": {"technical": 1.0, "analytical": 0.8}},
                {"text": "Gather input from peers, align stakeholders, and organize a collaborative plan", "traits": {"leadership": 1.0, "interpersonal": 0.9}}
            ]
        )

        q4 = AssessmentQuestion(
            category="creative_abilities",
            question_text="How would you rate your preference for visual aesthetics and user empathy?",
            question_type="multiple_choice",
            weight=1.0,
            order_index=4,
            options=[
                {"text": "Very high — I care deeply about how an interface feels, flows, and looks", "traits": {"creative": 1.0, "interpersonal": 0.6}},
                {"text": "Balanced — I appreciate good design, but performance and architecture come first", "traits": {"technical": 0.7, "creative": 0.5}},
                {"text": "Analytical focus — I prefer clean data outputs, terminal screens, and backend logic", "traits": {"analytical": 0.9, "technical": 0.8}}
            ]
        )

        q5 = AssessmentQuestion(
            category="technical_interests",
            question_text="Which technological domain feels most exciting to master?",
            question_type="multiple_choice",
            weight=1.3,
            order_index=5,
            options=[
                {"text": "Cloud Infrastructure, Kubernetes clusters, and Serverless architectures", "traits": {"technical": 1.0, "analytical": 0.6}},
                {"text": "Generative AI, Large Language Models, and Deep Learning Neural Nets", "traits": {"analytical": 0.9, "research": 0.9, "technical": 0.8}},
                {"text": "Defensive security, ethical hacking, and threat mitigation", "traits": {"technical": 0.9, "analytical": 0.8}},
                {"text": "Full-stack web applications with responsive modern frontend frameworks", "traits": {"technical": 0.8, "creative": 0.7}}
            ]
        )

        q6 = AssessmentQuestion(
            category="social_interaction",
            question_text="What is your preferred balance of teamwork versus independent focus?",
            question_type="multiple_choice",
            weight=0.9,
            order_index=6,
            options=[
                {"text": "I thrive on deep independent problem solving and uninterrupted flow states", "traits": {"analytical": 0.8, "research": 0.7}},
                {"text": "I enjoy a 50/50 mix: autonomous technical execution with active team standups", "traits": {"technical": 0.7, "interpersonal": 0.6}},
                {"text": "I love facilitating discussions, leading team brainstorms, and mentoring others", "traits": {"leadership": 1.0, "interpersonal": 1.0}}
            ]
        )

        q7 = AssessmentQuestion(
            category="leadership_preferences",
            question_text="When a group project faces a deadline, what role do you naturally assume?",
            question_type="multiple_choice",
            weight=0.9,
            order_index=7,
            options=[
                {"text": "The Architect / Builder: focus on building the hardest core technical component", "traits": {"technical": 1.0, "analytical": 0.7}},
                {"text": "The Coordinator: organize tasks, keep everyone focused, and deliver on time", "traits": {"leadership": 1.0, "interpersonal": 0.8}},
                {"text": "The Quality & Security Champion: ensure nothing breaks and edge cases are covered", "traits": {"analytical": 0.9, "technical": 0.8}},
                {"text": "The Storyteller / Pitcher: craft the project presentation and user narrative", "traits": {"creative": 0.9, "entrepreneurial": 0.8}}
            ]
        )

        q8 = AssessmentQuestion(
            category="work_environment",
            question_text="Which working environment sounds most appealing to you?",
            question_type="multiple_choice",
            weight=0.8,
            order_index=8,
            options=[
                {"text": "Fast-paced tech startup with rapid iteration and building zero-to-one products", "traits": {"entrepreneurial": 1.0, "technical": 0.7}},
                {"text": "Global cloud / enterprise tech leader with massive scale and robust infrastructure", "traits": {"technical": 0.9, "analytical": 0.8}},
                {"text": "Cutting-edge research lab working on future AI breakthroughs and scientific models", "traits": {"research": 1.0, "analytical": 0.9}},
                {"text": "Creative studio or product-driven organization emphasizing human-centered design", "traits": {"creative": 1.0, "interpersonal": 0.8}}
            ]
        )

        q9 = AssessmentQuestion(
            category="risk_taking",
            question_text="What is your attitude towards technical and career risk?",
            question_type="multiple_choice",
            weight=0.8,
            order_index=9,
            options=[
                {"text": "Calculated explorer: eager to test brand new bleeding-edge frameworks and beta tools", "traits": {"entrepreneurial": 0.9, "creative": 0.7}},
                {"text": "Stability & resilience: I value highly reliable, thoroughly tested, and proven systems", "traits": {"analytical": 0.9, "technical": 0.8}},
                {"text": "Balanced: willing to experiment with new paradigms when the strategic upside is high", "traits": {"leadership": 0.7, "analytical": 0.7}}
            ]
        )

        q10 = AssessmentQuestion(
            category="ambitions",
            question_text="What is your primary long-term career ambition in the next 3 to 5 years?",
            question_type="multiple_choice",
            weight=1.1,
            order_index=10,
            options=[
                {"text": "Become a recognized Cloud or Platform Architect designing systems handling millions of users", "traits": {"technical": 1.0, "analytical": 0.7}},
                {"text": "Pioneer innovative AI applications that automate complex reasoning and creative tasks", "traits": {"analytical": 0.9, "research": 0.9}},
                {"text": "Design world-class digital products that delight millions of global users", "traits": {"creative": 1.0, "interpersonal": 0.7}},
                {"text": "Build a high-growth tech startup or lead a high-performing engineering division", "traits": {"leadership": 1.0, "entrepreneurial": 1.0}}
            ]
        )

        db.add_all([q1, q2, q3, q4, q5, q6, q7, q8, q9, q10])
        db.flush()

    # 4. Course Providers & Certified Courses (Real External Providers)
    p_coursera = CourseProvider(name="Coursera", slug="coursera", website_url="https://www.coursera.org", description="World-class online learning partner with leading universities and tech enterprises.", logo_url="https://upload.wikimedia.org/wikipedia/commons/9/97/Coursera-Logo_600x600.svg")
    p_edx = CourseProvider(name="edX", slug="edx", website_url="https://www.edx.org", description="Global online learning platform founded by Harvard and MIT.", logo_url="https://upload.wikimedia.org/wikipedia/commons/8/8f/EdX.png")
    p_nptel = CourseProvider(name="NPTEL", slug="nptel", website_url="https://nptel.ac.in", description="National Programme on Technology Enhanced Learning by IITs and IISc.", logo_url="https://upload.wikimedia.org/wikipedia/en/5/52/NPTEL_logo.png")
    p_swayam = CourseProvider(name="SWAYAM", slug="swayam", website_url="https://swayam.gov.in", description="Government of India education initiative providing credit courses across disciplines.", logo_url="https://swayam.gov.in/assets/images/swayam_logo.png")
    p_cisco = CourseProvider(name="Cisco Networking Academy", slug="cisco", website_url="https://www.netacad.com", description="Industry gold standard for networking, cyber security, and IoT education.", logo_url="https://upload.wikimedia.org/wikipedia/commons/0/08/Cisco_logo_blue_2016.svg")
    p_aws = CourseProvider(name="AWS Skill Builder", slug="aws", website_url="https://explore.skillbuilder.aws", description="Official Amazon Web Services cloud learning center.", logo_url="https://upload.wikimedia.org/wikipedia/commons/9/93/Amazon_Web_Services_Logo.svg")
    p_msft = CourseProvider(name="Microsoft Learn", slug="microsoft", website_url="https://learn.microsoft.com", description="Free interactive training on Microsoft technologies and Azure certifications.", logo_url="https://upload.wikimedia.org/wikipedia/commons/9/96/Microsoft_logo_%282012%29.svg")
    p_gcp = CourseProvider(name="Google Cloud Skills Boost", slug="google-cloud", website_url="https://www.cloudskillsboost.google", description="Official Google Cloud hands-on training labs and certification paths.", logo_url="https://upload.wikimedia.org/wikipedia/commons/5/51/Google_Cloud_logo.svg")

    db.add_all([p_coursera, p_edx, p_nptel, p_swayam, p_cisco, p_aws, p_msft, p_gcp])
    db.flush()

    # Courses
    course1 = Course(
        provider_id=p_aws.id,
        title="AWS Cloud Practitioner Essentials",
        description="Official foundational course providing an overall understanding of AWS cloud concepts, security, architecture, pricing, and support.",
        official_url="https://explore.skillbuilder.aws/learn/course/external/view/elearning/134/aws-cloud-practitioner-essentials",
        difficulty="Beginner",
        duration="6 Hours",
        is_free=True,
        price_info="Free Digital Course",
        certificate_available=True,
        course_type="Self-Paced",
        skills=["Cloud Computing", "AWS Core Services", "IAM Security", "Cloud Economics"],
        related_careers=["Cloud Engineer", "DevOps Engineer", "Technical Product Manager"],
        rating="4.8",
        enrollment_count="500,000+ Students"
    )

    course2 = Course(
        provider_id=p_cisco.id,
        title="CCNA: Introduction to Networks (ITN)",
        description="Covers networking architecture, protocols, and devices that support the operations of businesses and technology infrastructure.",
        official_url="https://www.netacad.com/courses/networking/ccna-introduction-networks",
        difficulty="Intermediate",
        duration="70 Hours",
        is_free=True,
        price_info="Free via Cisco NetAcad",
        certificate_available=True,
        course_type="Industry Certification",
        skills=["IP Subnetting", "Routing Protocols", "Ethernet Switching", "Cisco Packet Tracer"],
        related_careers=["Cloud Engineer", "Cybersecurity Analyst", "Network Engineer"],
        rating="4.9",
        enrollment_count="250,000+ Students"
    )

    course3 = Course(
        provider_id=p_coursera.id,
        title="Machine Learning Specialization",
        description="Foundational 3-course series by Andrew Ng (DeepLearning.AI & Stanford) teaching modern machine learning, deep learning, and reinforcement learning.",
        official_url="https://www.coursera.org/specializations/machine-learning-introduction",
        difficulty="Intermediate",
        duration="3 Months (9 hrs/week)",
        is_free=False,
        price_info="Free Audit / Financial Aid Available",
        certificate_available=True,
        course_type="University",
        skills=["Supervised Learning", "Linear Regression", "Neural Networks", "Decision Trees", "Unsupervised Learning"],
        related_careers=["Machine Learning Engineer", "Data Scientist"],
        rating="4.9",
        enrollment_count="400,000+ Students"
    )

    course4 = Course(
        provider_id=p_edx.id,
        title="CS50's Introduction to Computer Science",
        description="Harvard University's legendary introduction to the intellectual enterprises of computer science and the art of programming.",
        official_url="https://www.edx.org/learn/computer-science/harvard-university-cs50-s-introduction-to-computer-science",
        difficulty="Beginner",
        duration="12 Weeks",
        is_free=True,
        price_info="Free Audit / Verified Certificate Option",
        certificate_available=True,
        course_type="University",
        skills=["C", "Python", "SQL", "HTML/CSS/JavaScript", "Data Structures & Algorithms"],
        related_careers=["Full Stack Developer", "Software Engineer", "Machine Learning Engineer"],
        rating="4.9",
        enrollment_count="3,000,000+ Students"
    )

    course5 = Course(
        provider_id=p_gcp.id,
        title="Google Cloud Associate Cloud Engineer Track",
        description="Comprehensive learning path covering deploying applications, monitoring operations, and managing enterprise solutions on Google Cloud.",
        official_url="https://www.cloudskillsboost.google/paths/11",
        difficulty="Intermediate",
        duration="40 Hours",
        is_free=False,
        price_info="Monthly Subscription / Free Trial Credits",
        certificate_available=True,
        course_type="Industry Certification",
        skills=["Compute Engine", "Google Kubernetes Engine (GKE)", "Cloud Storage", "VPC Networks"],
        related_careers=["Cloud Engineer", "DevOps Engineer"],
        rating="4.8",
        enrollment_count="180,000+ Students"
    )

    course6 = Course(
        provider_id=p_nptel.id,
        title="The Joy of Computing using Python",
        description="Interactive computational problem-solving and programming course by IIT Madras covering data structures, cryptography, and image processing.",
        official_url="https://onlinecourses.nptel.ac.in/noc24_cs57/preview",
        difficulty="Beginner",
        duration="12 Weeks",
        is_free=True,
        price_info="Free Course / Nominal Exam Fee for IIT Certificate",
        certificate_available=True,
        course_type="University",
        skills=["Python Programming", "Algorithmic Thinking", "Data Analysis", "Recursion"],
        related_careers=["Data Scientist", "Full Stack Developer", "Machine Learning Engineer"],
        rating="4.8",
        enrollment_count="120,000+ Students"
    )

    course7 = Course(
        provider_id=p_msft.id,
        title="Microsoft Azure Fundamentals (AZ-900)",
        description="Official Microsoft certification curriculum covering Azure cloud architectural components, storage, security, compliance, and governance.",
        official_url="https://learn.microsoft.com/en-us/credentials/certifications/azure-fundamentals/",
        difficulty="Beginner",
        duration="10 Hours",
        is_free=True,
        price_info="Free Self-Paced Learning",
        certificate_available=True,
        course_type="Industry Certification",
        skills=["Azure Virtual Machines", "Azure Active Directory", "Cloud Security", "Cost Management"],
        related_careers=["Cloud Engineer", "DevOps Engineer"],
        rating="4.8",
        enrollment_count="450,000+ Students"
    )

    db.add_all([course1, course2, course3, course4, course5, course6, course7])
    db.flush()

    # 7. Communities & Channels
    comms_data = [
        ("Cloud Computing", "cloud-computing", "Discussions, architectures, certifications and real-world infrastructure on AWS, Azure, GCP, and Kubernetes.", "Technology", "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=150&auto=format&fit=crop&q=80"),
        ("Web Development", "web-development", "Modern frontend, backend, APIs, React, Next.js, and full-stack software development workflows.", "Technology", "https://images.unsplash.com/photo-1547658719-da2b51169166?w=150&auto=format&fit=crop&q=80"),
        ("Cybersecurity", "cybersecurity", "Ethical hacking, CTF competitions, security defense, vulnerability research, and network protection.", "Technology", "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=150&auto=format&fit=crop&q=80"),
        ("Artificial Intelligence", "artificial-intelligence", "Machine learning models, neural networks, LLMs, computer vision, and applied data science.", "Technology", "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80"),
        ("Programming & DSA", "programming-dsa", "Mastering algorithms, data structures, LeetCode problem solving, and software engineering interviews.", "Technology", "https://images.unsplash.com/photo-1516116211227-bbc74052f505?w=150&auto=format&fit=crop&q=80"),
        ("Entrepreneurship & Startups", "entrepreneurship", "Pitching student ventures, building MVPs, venture grants, and turning technical projects into startups.", "Business", "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=150&auto=format&fit=crop&q=80"),
        ("Mechanical Engineering", "mechanical-engineering", "CAD 3D modeling, robotics, thermodynamics, mechatronics, and physical product engineering.", "Engineering", "https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=150&auto=format&fit=crop&q=80"),
        ("Music and Rap", "music-and-rap", "Audio production, lyrical composition, beat making, hip-hop culture, and student creators.", "Creative", "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=150&auto=format&fit=crop&q=80"),
        ("Gaming & Game Dev", "gaming-gamedev", "Game engine development with Unity & Unreal, esports, 3D asset modeling, and gameplay mechanics.", "Gaming", "https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=150&auto=format&fit=crop&q=80"),
        ("UI/UX & Product Design", "design", "User experience research, design systems, Figma prototypes, interaction models, and critiques.", "Creative", "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=150&auto=format&fit=crop&q=80"),
    ]

    for name, slug, desc, cat, logo in comms_data:
        comm = Community(
            name=name,
            slug=slug,
            description=desc,
            category=cat,
            logo_url=logo,
            member_count=320,
            is_official=True
        )
        db.add(comm)
        db.flush()

        # Add channels
        channels = [
            ("general", "General discussions and community hangouts"),
            ("announcements", "Official updates, events, and opportunities"),
            ("doubts", "Ask questions and get help from experienced students"),
            ("resources", "Curated roadmaps, cheat sheets, and learning materials"),
            ("project-discussion", "Collaborate on open source and portfolio builds")
        ]
        for ch_name, ch_desc in channels:
            ch = CommunityChannel(
                community_id=comm.id,
                name=ch_name,
                description=ch_desc
            )
            db.add(ch)

    db.flush()

    # 8. Hackathons
    now = datetime.now(timezone.utc)
    hack1 = Hackathon(
        title="Smart India Hackathon 2026",
        organizer="Ministry of Education & AICTE",
        description="India's largest nationwide hackathon initiative where students solve pressing challenges faced by government ministries and top industries.",
        official_url="https://www.sih.gov.in",
        status="upcoming",
        mode="hybrid",
        location="New Delhi & Regional Centers",
        start_date=now + timedelta(days=20),
        end_date=now + timedelta(days=22),
        registration_deadline=now + timedelta(days=12),
        eligibility="Open to all College & University Students",
        prize_pool="₹1,00,00,000+ ($120,000)",
        category="National-level",
        tags=["Smart City", "Clean Energy", "AI", "Healthcare", "Education"],
        logo_url="https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=150&auto=format&fit=crop&q=80"
    )

    hack2 = Hackathon(
        title="Google Cloud GenAI Hackathon 2026",
        organizer="Google Cloud & Vertex AI",
        description="Global innovation sprint to build groundbreaking generative AI applications using Gemini models, Vertex AI, and vector search.",
        official_url="https://cloud.google.com/events",
        status="upcoming",
        mode="online",
        location="Global / Virtual",
        start_date=now + timedelta(days=15),
        end_date=now + timedelta(days=17),
        registration_deadline=now + timedelta(days=10),
        eligibility="Open to developers worldwide",
        prize_pool="$50,000 + Google Cloud Credits",
        category="AI/ML",
        tags=["Generative AI", "Gemini", "Vertex AI", "Full Stack"],
        logo_url="https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80"
    )

    hack3 = Hackathon(
        title="ETHGlobal Worldwide Hackathon 2026",
        organizer="ETHGlobal Community",
        description="The premier Web3 and decentralized systems hackathon bringing together top protocol architects, smart contract engineers, and designers.",
        official_url="https://ethglobal.com",
        status="upcoming",
        mode="online",
        location="Virtual",
        start_date=now + timedelta(days=35),
        end_date=now + timedelta(days=37),
        registration_deadline=now + timedelta(days=25),
        eligibility="Students and Web3 Builders",
        prize_pool="$250,000 in Bounty Prizes",
        category="International",
        tags=["Web3", "Distributed Systems", "Cryptography", "Solidity"],
        logo_url="https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=150&auto=format&fit=crop&q=80"
    )

    db.add_all([hack1, hack2, hack3])
    db.commit()
    from app.services.learning_seeder import seed_learning_data
    seed_learning_data(db)
    logger.info("SkillGen database seeded successfully with realistic data!")
