"""
SkillGen Comprehensive 60-Career Verified Dataset
Covers 11 Categories with authentic Indian examinations, official recruitment portals,
realistic salary ranges (in LPA), eligibility criteria, age relaxations, physical standards,
and academic subject mappings.
"""

CAREER_CATEGORIES = [
    {
        "name": "Engineering & Technology",
        "description": "Designing, building, and deploying software, intelligent algorithms, hardware, infrastructure, and physical systems.",
        "icon": "Cpu"
    },
    {
        "name": "Medical & Healthcare",
        "description": "Clinical diagnosis, surgery, dental health, pharmaceutical sciences, and physical rehabilitation.",
        "icon": "HeartPulse"
    },
    {
        "name": "Law",
        "description": "Legal advocacy, judicial administration, corporate compliance, and constitutional justice.",
        "icon": "Scale"
    },
    {
        "name": "Management & Business",
        "description": "Organizational strategy, human capital, marketing, enterprise finance, and business systems.",
        "icon": "Briefcase"
    },
    {
        "name": "Government Administrative Services",
        "description": "Public policy implementation, district governance, diplomacy, revenue administration, and state governance.",
        "icon": "Landmark"
    },
    {
        "name": "Police & Law Enforcement",
        "description": "Law and order maintenance, crime investigation, strategic intelligence, and homeland security.",
        "icon": "Shield"
    },
    {
        "name": "Defence Services",
        "description": "National defence across land, sea, aerospace, military research, and maritime boundary protection.",
        "icon": "Award"
    },
    {
        "name": "Banking & Finance",
        "description": "Commercial banking, chartered accountancy, investment banking, market analysis, and risk underwriting.",
        "icon": "TrendingUp"
    },
    {
        "name": "Government & Public Sector",
        "description": "Public utilities, railway transit, government education, PSU engineering, and scientific labs.",
        "icon": "Building2"
    },
    {
        "name": "Education & Research",
        "description": "Higher education teaching, scientific discovery, academic counseling, and inclusive special education.",
        "icon": "GraduationCap"
    },
    {
        "name": "Creative & Media",
        "description": "Visual communication, digital post-production, sound engineering, cinematic storytelling, and digital content creation.",
        "icon": "Palette"
    }
]

from app.services.career_data_part2 import CAREERS_21_TO_40
from app.services.career_data_part3 import CAREERS_41_TO_60

CAREERS_1_TO_20 = [
    # -------------------------------------------------------------
    # A. Engineering & Technology (1 - 10)
    # -------------------------------------------------------------
    {
        "title": "Software Engineer",
        "category": "Engineering & Technology",
        "sector": "Private",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "Very High",
        "is_government": False,
        "official_website": "https://nasscom.in",
        "starting_salary": "₹5 - ₹12 LPA",
        "experienced_salary": "₹18 - ₹45 LPA",
        "average_salary": "₹10 - ₹24 LPA",
        "description": "Designs, writes, tests, and maintains robust software systems, enterprise applications, and scalable backend platforms using modern programming languages and frameworks.",
        "responsibilities": [
            "Write clean, maintainable, and efficient code in Python, Java, C++, or Go",
            "Design database schemas, microservice APIs, and system architectures",
            "Conduct automated unit, integration, and load testing",
            "Collaborate with product managers and UI designers to ship end-user features",
            "Troubleshoot, debug, and optimize performance bottlenecks in production"
        ],
        "educational_qualifications": [
            "B.Tech / B.E. in Computer Science / IT / Electronics",
            "BCA followed by MCA",
            "Diploma in Computer Engineering / IT (Lateral Entry to B.Tech)"
        ],
        "required_skills": ["Data Structures & Algorithms", "System Design", "Java / Python / C++", "SQL & DBMS", "Git & CI/CD", "RESTful APIs"],
        "relevant_subjects": ["Computer Science", "Mathematics", "Data Structures", "Database Management Systems", "Operating Systems"],
        "exams": [
            {"name": "JEE Main & Advanced", "conducting_body": "NTA / IITs", "level": "National", "official_url": "https://jeemain.nta.nic.in"},
            {"name": "MHT CET / State CETs", "conducting_body": "State Examination Cell", "level": "State", "official_url": "https://cetcell.mahacet.org"},
            {"name": "GATE (Computer Science)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "10+2 with Physics, Mathematics and Chemistry/CS (min 50-60%) for B.Tech admission; or Diploma in Engineering with 50% for direct 2nd-year lateral entry.",
            "age_limit": "Generally no upper age limit for industry jobs; 17-25 years for standard entrance examinations.",
            "relaxations": "Standard reservation category percentage relaxations in entrance examinations.",
            "physical_standards": "Standard fitness; no specific height or physical endurance requirements.",
            "nationality": "Indian national or international applicants eligible as per university criteria.",
            "official_note": "Industry hiring is based on technical interview performance, problem-solving, and portfolio projects."
        },
        "advantages": [
            "Exceptional global career mobility and remote working options",
            "Steep compensation growth and lucrative equity / stock grants",
            "Continuous innovation and learning curve in cutting-edge tech"
        ],
        "challenges": [
            "Rapid tech stack obsolescence requires non-stop reskilling",
            "High screen time and pressure during production releases",
            "Competitive entry-level job market for fresh graduates"
        ],
        "roadmap": [
            {"stage": "Stage 1: Core Fundamentals", "title": "Programming & CS Basics", "duration": "3-6 Months", "description": "Master C++/Java/Python, OOP principles, and basic algorithmic problem solving.", "key_skills": ["C++/Java", "Logic Building", "Git"]},
            {"stage": "Stage 2: DSA & Databases", "title": "Data Structures & SQL", "duration": "3-6 Months", "description": "Solve LeetCode/HackerRank problems on Trees, Graphs, DP; master SQL and indexing.", "key_skills": ["DSA", "PostgreSQL", "Data Modeling"]},
            {"stage": "Stage 3: Full Systems", "title": "APIs & Web Frameworks", "duration": "4-6 Months", "description": "Build production-ready microservices with Spring Boot, FastAPI, or Node.js.", "key_skills": ["FastAPI/Spring", "Docker", "REST APIs"]},
            {"stage": "Stage 4: Scale & Architecture", "title": "System Design & Cloud", "duration": "Continuous", "description": "Understand distributed caching, message queues (Kafka), and cloud deployment.", "key_skills": ["System Design", "AWS/GCP", "Kubernetes"]}
        ],
        "future_opportunities": ["Staff Software Engineer", "Engineering Manager", "Chief Technology Officer (CTO)", "Software Architect"],
        "related_professions": ["Full Stack Developer", "Backend Developer", "DevOps Engineer", "Cloud Architect"],
        "courses": [
            {"course_title": "CS50: Introduction to Computer Science", "provider": "Harvard / edX", "url": "https://pll.harvard.edu/course/cs50-introduction-computer-science"},
            {"course_title": "Programming, Data Structures And Algorithms Using Python", "provider": "NPTEL / IIT Madras", "url": "https://nptel.ac.in"}
        ]
    },
    {
        "title": "AI/ML Engineer",
        "category": "Engineering & Technology",
        "sector": "Private",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "Very High",
        "is_government": False,
        "official_website": "https://nasscom.in",
        "starting_salary": "₹7 - ₹16 LPA",
        "experienced_salary": "₹25 - ₹60 LPA",
        "average_salary": "₹14 - ₹30 LPA",
        "description": "Develops and deploys machine learning models, deep neural networks, and generative AI systems to automate complex cognitive tasks and data predictions.",
        "responsibilities": [
            "Architect and train deep learning models using PyTorch and TensorFlow",
            "Build automated data preprocessing and feature engineering pipelines",
            "Fine-tune Large Language Models (LLMs) and vision transformers",
            "Optimize model inference latency for production deployment using TensorRT / ONNX",
            "Monitor model drift and performance metrics in live environments"
        ],
        "educational_qualifications": [
            "B.Tech / M.Tech in CS, Artificial Intelligence, Data Science, or Mathematics",
            "B.Sc / M.Sc in Statistics, Mathematics, or Data Science"
        ],
        "required_skills": ["Python", "PyTorch / TensorFlow", "Linear Algebra & Calculus", "MLOps & Docker", "Transformers / NLP", "Scikit-Learn"],
        "relevant_subjects": ["Mathematics", "Linear Algebra", "Probability & Statistics", "Computer Science", "Artificial Intelligence"],
        "exams": [
            {"name": "JEE Main & Advanced", "conducting_body": "NTA / IITs", "level": "National", "official_url": "https://jeemain.nta.nic.in"},
            {"name": "GATE (Data Science & AI)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "B.Tech in CS/IT/Data Science or Master's in CS/Statistics with strong mathematical aptitude.",
            "age_limit": "No formal age ceiling in corporate sectors.",
            "relaxations": "Not applicable in private sector; merit and problem-solving benchmarks apply.",
            "physical_standards": "Standard office physical capability.",
            "nationality": "Open to all nationalities.",
            "official_note": "Research roles frequently require published papers at NeurIPS, ICML, CVPR or verifiable open-source implementations."
        },
        "advantages": [
            "At the forefront of technology revolution with unprecedented global demand",
            "Top-tier compensation packages and research fellowship opportunities",
            "Intellectually stimulating work bridging advanced mathematics and software"
        ],
        "challenges": [
            "Steep learning curve requiring rigorous mathematics and linear algebra",
            "Expensive compute requirements (GPUs/TPUs) for complex training",
            "Rapid evolution of foundation models requires constant adaptation"
        ],
        "roadmap": [
            {"stage": "Stage 1: Mathematical Foundations", "title": "Linear Algebra & Calculus", "duration": "2-3 Months", "description": "Master vectors, matrices, eigenvalues, gradients, probability, and NumPy.", "key_skills": ["Linear Algebra", "NumPy", "Calculus"]},
            {"stage": "Stage 2: Classical Machine Learning", "title": "Supervised & Unsupervised ML", "duration": "3-4 Months", "description": "Implement regression, decision trees, random forests, clustering, and SVMs.", "key_skills": ["Scikit-Learn", "Feature Engineering", "Pandas"]},
            {"stage": "Stage 3: Deep Learning & Generative AI", "title": "Neural Networks & LLMs", "duration": "4-6 Months", "description": "Build CNNs, RNNs, Transformers, and fine-tune open-source models with PyTorch.", "key_skills": ["PyTorch", "HuggingFace", "Transformers"]},
            {"stage": "Stage 4: MLOps & Production", "title": "Model Serving & Monitoring", "duration": "Ongoing", "description": "Serve models using FastAPI/Triton, Docker, MLflow, and Kubernetes.", "key_skills": ["MLOps", "Docker", "Model Quantization"]}
        ],
        "future_opportunities": ["Head of AI / CAIO", "Principal Research Scientist", "AI Architect", "Autonomous Systems Lead"],
        "related_professions": ["Data Scientist", "NLP Specialist", "Computer Vision Engineer", "Robotics Engineer"],
        "courses": [
            {"course_title": "Deep Learning Specialization", "provider": "DeepLearning.AI / Coursera", "url": "https://www.coursera.org/specializations/deep-learning"},
            {"course_title": "Applied Machine Learning", "provider": "NPTEL / IIT Madras", "url": "https://nptel.ac.in"}
        ]
    },
    {
        "title": "Data Scientist",
        "category": "Engineering & Technology",
        "sector": "Private",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": False,
        "official_website": "https://nasscom.in",
        "starting_salary": "₹6 - ₹14 LPA",
        "experienced_salary": "₹20 - ₹50 LPA",
        "average_salary": "₹12 - ₹25 LPA",
        "description": "Extracts actionable strategic insights, predictive patterns, and statistical models from massive structured and unstructured datasets to drive enterprise decisions.",
        "responsibilities": [
            "Formulate business hypotheses and test them using statistical inference and A/B testing",
            "Clean, transform, and aggregate complex data from relational and NoSQL databases",
            "Build predictive classification, regression, and customer churn models",
            "Communicate data stories and findings to C-suite executives via dashboards",
            "Partner with software engineers to integrate analytics models into production products"
        ],
        "educational_qualifications": [
            "B.Tech / B.E. in CS / IT / Data Science / Electronics",
            "B.Sc / M.Sc in Statistics, Mathematics, Economics, or Data Analytics",
            "Master in Business Analytics (MBA / MS)"
        ],
        "required_skills": ["Python / R", "SQL & Data Warehousing", "Statistical Modeling", "Data Visualization (Tableau/PowerBI)", "Machine Learning", "A/B Testing"],
        "relevant_subjects": ["Mathematics", "Statistics", "Computer Science", "Database Systems", "Economics"],
        "exams": [
            {"name": "GATE (Data Science & AI)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"},
            {"name": "JAM (Mathematical Statistics)", "conducting_body": "IITs", "level": "National", "official_url": "https://jam2025.iitd.ac.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "Bachelor's degree in quantitative field (Computer Science, Statistics, Mathematics, Engineering, Economics).",
            "age_limit": "No maximum age restriction.",
            "relaxations": "Standard institutional entrance exam concessions.",
            "physical_standards": "Standard workplace fitness.",
            "nationality": "Open to all nationalities.",
            "official_note": "A strong Kaggle profile, GitHub repository, and business problem-solving case studies significantly enhance hiring."
        },
        "advantages": [
            "Direct impact on multi-million dollar business strategies and product roadmaps",
            "Versatile domain mobility across finance, healthcare, e-commerce, and tech",
            "High intellectual variety combining statistics, coding, and storytelling"
        ],
        "challenges": [
            "Data wrangling and dealing with messy, incomplete data consumes 70% of time",
            "Bridging the communication gap between technical math and business stakeholders",
            "Fast-changing analytics tools and distributed data frameworks (Spark/Databricks)"
        ],
        "roadmap": [
            {"stage": "Stage 1: Data Wrangling & SQL", "title": "SQL & Exploratory Analysis", "duration": "2-3 Months", "description": "Master SQL window functions, joins, indexing, and Pandas data wrangling.", "key_skills": ["SQL", "Pandas", "EDA"]},
            {"stage": "Stage 2: Statistics & Experimentation", "title": "Inference & A/B Testing", "duration": "2-3 Months", "description": "Understand hypothesis testing, p-values, regression analysis, and sample sizing.", "key_skills": ["Hypothesis Testing", "A/B Testing", "SciPy"]},
            {"stage": "Stage 3: Predictive Modeling", "title": "Machine Learning Algorithms", "duration": "3-4 Months", "description": "Build decision trees, XGBoost, clustering, and evaluation metrics (AUC-ROC, F1).", "key_skills": ["XGBoost", "Scikit-Learn", "Feature Selection"]},
            {"stage": "Stage 4: Big Data & Dashboards", "title": "Spark & Business Intelligence", "duration": "Continuous", "description": "Scale pipelines with PySpark and build executive dashboards on Tableau/PowerBI.", "key_skills": ["PySpark", "Tableau", "Storytelling"]}
        ],
        "future_opportunities": ["Chief Data Officer (CDO)", "Head of Analytics", "Lead Data Scientist", "Quantitative Strategist"],
        "related_professions": ["Business Analyst", "Data Engineer", "Machine Learning Engineer", "Financial Analyst"],
        "courses": [
            {"course_title": "IBM Data Science Professional Certificate", "provider": "IBM / Coursera", "url": "https://www.coursera.org/professional-certificates/ibm-data-science"},
            {"course_title": "Data Science for Engineers", "provider": "NPTEL / IIT Madras", "url": "https://nptel.ac.in"}
        ]
    },
    {
        "title": "Cloud Engineer",
        "category": "Engineering & Technology",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "Very High",
        "is_government": False,
        "official_website": "https://nasscom.in",
        "starting_salary": "₹5 - ₹11 LPA",
        "experienced_salary": "₹16 - ₹40 LPA",
        "average_salary": "₹10 - ₹22 LPA",
        "description": "Architects, provisions, and maintains resilient cloud networking, container orchestration, and serverless compute environments across AWS, Azure, and GCP.",
        "responsibilities": [
            "Provision and configure Virtual Private Clouds (VPCs), subnets, and route tables",
            "Implement automated Infrastructure as Code (IaC) using Terraform and Ansible",
            "Deploy and manage Kubernetes clusters for containerized microservices",
            "Enforce cloud security postures, identity management (IAM), and compliance",
            "Optimize cloud infrastructure costs, failover redundancy, and disaster recovery"
        ],
        "educational_qualifications": [
            "B.Tech / B.E. in CS / IT / Electronics / Telecommunication",
            "Diploma in Computer / Network Engineering",
            "BCA / B.Sc Computer Science with cloud certifications"
        ],
        "required_skills": ["AWS / Azure / GCP", "Terraform & IaC", "Docker & Kubernetes", "Linux Administration", "Networking & TCP/IP", "CI/CD Pipelines"],
        "relevant_subjects": ["Computer Networks", "Cloud Computing", "Operating Systems", "Linux Administration", "Distributed Systems"],
        "exams": [
            {"name": "AWS Certified Solutions Architect", "conducting_body": "Amazon Web Services", "level": "Global", "official_url": "https://aws.amazon.com/certification"},
            {"name": "Microsoft Certified: Azure Administrator (AZ-104)", "conducting_body": "Microsoft", "level": "Global", "official_url": "https://learn.microsoft.com"},
            {"name": "GATE (Computer Science)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "Degree or 3-year Diploma in Computer Science/IT/Electronics or equivalent industry certification.",
            "age_limit": "No formal age limit.",
            "relaxations": "Standard policies for PSU recruitment (e.g. NIC, ISRO, ONGC cloud roles).",
            "physical_standards": "Standard IT workspace capability.",
            "nationality": "Open to all nationalities.",
            "official_note": "Industry certifications (AWS SAA, CKA, Azure Administrator) are heavily weighted by enterprise employers."
        },
        "advantages": [
            "Ubiquitous enterprise adoption ensures unmatched job security and openings",
            "Lucrative cloud consulting and contract architectural engagements",
            "Direct hands-on involvement with world-scale distributed systems"
        ],
        "challenges": [
            "Demanding on-call shifts for production cloud outages and disaster recovery",
            "Complex cost management risks (unexpected cloud billing spikes)",
            "Rapid evolution of cloud native services across competing platforms"
        ],
        "roadmap": [
            {"stage": "Stage 1: Networking & Linux", "title": "System Foundations", "duration": "2-3 Months", "description": "Master TCP/IP, OSI model, DNS, SSH, Linux command line, and Bash automation.", "key_skills": ["Linux Bash", "Networking", "Security Groups"]},
            {"stage": "Stage 2: Public Cloud Mastery", "title": "Core AWS / Azure Services", "duration": "3-4 Months", "description": "Hands-on with EC2, S3, VPC, RDS, IAM, load balancers, and CloudWatch.", "key_skills": ["AWS SAA", "VPC Design", "IAM Policies"]},
            {"stage": "Stage 3: Containers & Kubernetes", "title": "Microservice Orchestration", "duration": "3-4 Months", "description": "Write Dockerfiles, manage Helm charts, and administer Kubernetes clusters.", "key_skills": ["Docker", "Kubernetes", "Helm"]},
            {"stage": "Stage 4: IaC & Automation", "title": "Terraform & CI/CD", "duration": "Ongoing", "description": "Automate complete cloud stacks using Terraform, GitOps, and GitHub Actions.", "key_skills": ["Terraform", "GitOps", "Cost Optimization"]}
        ],
        "future_opportunities": ["Cloud Solutions Architect", "Director of Cloud Infrastructure", "Site Reliability Engineer (SRE)", "DevSecOps Lead"],
        "related_professions": ["DevOps Engineer", "Network Engineer", "Systems Administrator", "Cybersecurity Analyst"],
        "courses": [
            {"course_title": "Cloud Computing", "provider": "NPTEL / IIT Kharagpur", "url": "https://nptel.ac.in"},
            {"course_title": "AWS Cloud Solutions Architect Track", "provider": "AWS Skill Builder", "url": "https://explore.skillbuilder.aws"}
        ]
    },
    {
        "title": "Cybersecurity Analyst",
        "category": "Engineering & Technology",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "Very High",
        "is_government": True,
        "official_website": "https://cert-in.org.in",
        "starting_salary": "₹5 - ₹12 LPA",
        "experienced_salary": "₹18 - ₹42 LPA",
        "average_salary": "₹9 - ₹22 LPA",
        "description": "Protects organizational networks, cloud systems, and confidential databases from security breaches, malware, ransomware, and state-sponsored cyber attacks.",
        "responsibilities": [
            "Monitor enterprise SIEM security alerts and investigate suspicious network intrusions",
            "Conduct vulnerability assessment and penetration testing (VAPT) on web and mobile apps",
            "Formulate and simulate cybersecurity incident response protocols and forensic analysis",
            "Perform security code audits to identify OWASP Top 10 vulnerabilities",
            "Ensure corporate compliance with ISO 27001, GDPR, and Indian Digital Personal Data Protection Act"
        ],
        "educational_qualifications": [
            "B.Tech / B.E. in Cybersecurity, Computer Science, or Information Technology",
            "BCA / MCA / B.Sc in Cyber Forensics or Information Security",
            "Diploma in Computer / Cyber Security with industry certifications (CEH/CompTIA)"
        ],
        "required_skills": ["Network Security & Wireshark", "VAPT (Metasploit, Burp Suite)", "SIEM & SOC Tools (Splunk)", "Linux Hardening", "Cryptography", "Incident Response"],
        "relevant_subjects": ["Computer Networks", "Information Security", "Operating Systems", "Cryptography", "Linux Administration"],
        "exams": [
            {"name": "CompTIA Security+ / CEH (Certified Ethical Hacker)", "conducting_body": "CompTIA / EC-Council", "level": "Global", "official_url": "https://www.comptia.org"},
            {"name": "GATE (Computer Science)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"},
            {"name": "DRDO / CERT-In Scientist Recruitment", "conducting_body": "DRDO / MeitY", "level": "National", "official_url": "https://rac.gov.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "B.Tech/B.E. in CS/IT/Electronics or BCA/MCA with security certifications.",
            "age_limit": "21-30 years for government PSU/defence cyber wings; no limit in private sector.",
            "relaxations": "Standard government age relaxations for defence/police cyber units.",
            "physical_standards": "Standard desk fitness; police cyber wings may require state uniform medical norms.",
            "nationality": "Indian nationality mandatory for CERT-In, NTRO, IB, and defence cyber command roles.",
            "official_note": "A clean criminal record and rigorous background verification is mandatory for all cybersecurity clearances."
        },
        "advantages": [
            "Crucial national and corporate security mission with near zero layoff vulnerability",
            "Lucrative bug bounty rewards and specialized ethical hacking compensations",
            "Direct opportunities to serve national cyber agencies (CERT-In, NTRO, Defence Cyber Agency)"
        ],
        "challenges": [
            "High-stress environment during live zero-day exploits and ransomware attacks",
            "Cat-and-mouse dynamic requiring non-stop tracking of emerging threat vectors",
            "Heavy legal and regulatory accountability for any security oversight"
        ],
        "roadmap": [
            {"stage": "Stage 1: Network & OS Basics", "title": "Protocols & Packet Analysis", "duration": "2-3 Months", "description": "Master TCP/IP headers, Wireshark packet capture, Linux commands, and firewalls.", "key_skills": ["Wireshark", "Linux", "Nmap"]},
            {"stage": "Stage 2: Ethical Hacking & VAPT", "title": "Web Security & Exploits", "duration": "3-4 Months", "description": "Practice OWASP Top 10 vulnerabilities, Burp Suite, SQLi, and XSS exploits.", "key_skills": ["Burp Suite", "Metasploit", "OWASP"]},
            {"stage": "Stage 3: SOC & Threat Hunting", "title": "SIEM & Defensive Monitoring", "duration": "3-4 Months", "description": "Analyze security logs in Splunk, manage honeypots, and execute triage.", "key_skills": ["Splunk", "Incident Triage", "Forensics"]},
            {"stage": "Stage 4: Cloud Security & Governance", "title": "DevSecOps & CISO Path", "duration": "Ongoing", "description": "Automate security in CI/CD pipelines, IAM auditing, and ISO 27001 policies.", "key_skills": ["DevSecOps", "Cloud Security", "CISSP"]}
        ],
        "future_opportunities": ["Chief Information Security Officer (CISO)", "Lead Penetration Tester", "Cyber Defence Architect", "Digital Forensics Lead"],
        "related_professions": ["Cloud Security Architect", "Network Engineer", "Systems Administrator", "Forensic Analyst"],
        "courses": [
            {"course_title": "Information Security and Cyber Forensics", "provider": "NPTEL / IIT Madras", "url": "https://nptel.ac.in"},
            {"course_title": "Google Cybersecurity Professional Certificate", "provider": "Google / Coursera", "url": "https://www.coursera.org/professional-certificates/google-cybersecurity"}
        ]
    },
    {
        "title": "Network Engineer",
        "category": "Engineering & Technology",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": True,
        "official_website": "https://www.cisco.com",
        "starting_salary": "₹4 - ₹8 LPA",
        "experienced_salary": "₹14 - ₹30 LPA",
        "average_salary": "₹7 - ₹16 LPA",
        "description": "Designs, implements, and troubleshoots enterprise local area networks (LAN), wide area networks (WAN), telecom backbones, and routing protocols.",
        "responsibilities": [
            "Configure routers, managed switches, firewalls, and wireless controllers",
            "Design subnetting architectures and routing protocols (BGP, OSPF, EIGRP)",
            "Troubleshoot packet drops, latency, and hardware bottlenecks",
            "Implement network access control (NAC) and VPN tunnels for remote offices",
            "Maintain high availability telecom links and optical fiber backbones"
        ],
        "educational_qualifications": [
            "B.Tech / B.E. in Electronics & Telecommunication, CS, or IT",
            "Diploma in Electronics / Computer Engineering",
            "B.Sc in Computer Science / IT with CCNA certification"
        ],
        "required_skills": ["Routing & Switching (BGP/OSPF)", "Cisco IOS / Juniper JunOS", "Subnetting & IPv4/IPv6", "Firewalls & VPNs", "Network Monitoring", "Python for Network Automation"],
        "relevant_subjects": ["Data Communication & Networks (DCN)", "Telecommunication", "Operating Systems", "Electronics", "Physics"],
        "exams": [
            {"name": "Cisco Certified Network Associate (CCNA)", "conducting_body": "Cisco Systems", "level": "Global", "official_url": "https://www.cisco.com/c/en/us/training-events/career-certifications.html"},
            {"name": "GATE (ECE / CSE)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"},
            {"name": "BSNL / MTNL JTO & DGM Recruitment", "conducting_body": "BSNL", "level": "National", "official_url": "https://bsnl.co.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "B.Tech/Diploma in Electronics/Telecommunication or Computer Science.",
            "age_limit": "21-30 years for telecom PSUs (BSNL/RailTel); no age limit for private sector.",
            "relaxations": "Standard OBC/SC/ST relaxations in PSU telecom recruitments.",
            "physical_standards": "Physical capability for rack mounting, server room maintenance, and field cabling.",
            "nationality": "Indian nationality for telecom regulatory and PSU openings.",
            "official_note": "Cisco CCNA and CCNP certifications are international benchmark credentials for hiring."
        },
        "advantages": [
            "Essential backbone infrastructure for telecom, fintech, internet providers, and banks",
            "Clear certification progression pathway (CCNA -> CCNP -> CCIE)",
            "Opportunities in global telecom giants (Airtel, Jio, Cisco, Ericsson, Nokia)"
        ],
        "challenges": [
            "Physical maintenance in data centers and cabling racks often required",
            "Late night maintenance windows to avoid enterprise downtime",
            "Transition toward Software-Defined Networking (SDN) demands Python coding"
        ],
        "roadmap": [
            {"stage": "Stage 1: Network Fundamentals", "title": "OSI Model & IP Addressing", "duration": "2-3 Months", "description": "Master IPv4/IPv6 subnetting, ARP, ICMP, DNS, DHCP, and cable types.", "key_skills": ["Subnetting", "Packet Tracer", "OSI Model"]},
            {"stage": "Stage 2: Enterprise Routing", "title": "Cisco CCNA Prep", "duration": "3-4 Months", "description": "Configure VLANs, trunking, spanning tree protocol, OSPF, and static routing.", "key_skills": ["CCNA", "Cisco IOS", "VLANs"]},
            {"stage": "Stage 3: Advanced Protocols & Security", "title": "BGP, MPLS & Firewalls", "duration": "3-4 Months", "description": "Configure BGP peering, IPsec site-to-site VPNs, and Next-Gen firewalls.", "key_skills": ["BGP", "IPsec VPN", "Fortinet/Palo Alto"]},
            {"stage": "Stage 4: Network Automation", "title": "SDN & Network as Code", "duration": "Ongoing", "description": "Automate configurations using Netmiko, Paramiko, Ansible, and Python scripts.", "key_skills": ["Python Netmiko", "Ansible", "SDN"]}
        ],
        "future_opportunities": ["Principal Network Architect", "Head of Telecom Infrastructure", "CCIE Consultant", "Datacenter Operations Director"],
        "related_professions": ["Cloud Engineer", "Cybersecurity Analyst", "Systems Administrator", "Telecom Engineer"],
        "courses": [
            {"course_title": "Cisco Networking Academy CCNA Track", "provider": "Cisco Networking Academy", "url": "https://www.netacad.com"},
            {"course_title": "Computer Networks and Internet Protocol", "provider": "NPTEL / IIT Kharagpur", "url": "https://nptel.ac.in"}
        ]
    },
    {
        "title": "Robotics Engineer",
        "category": "Engineering & Technology",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "Growing",
        "is_government": True,
        "official_website": "https://www.drdo.gov.in",
        "starting_salary": "₹5 - ₹13 LPA",
        "experienced_salary": "₹18 - ₹45 LPA",
        "average_salary": "₹9 - ₹20 LPA",
        "description": "Integrates mechanical systems, sensor electronics, microcontrollers, and computer vision algorithms to engineer autonomous robots and industrial manipulators.",
        "responsibilities": [
            "Design mechanical kinematics, chassis, and gripper mechanisms in CAD (SolidWorks)",
            "Develop embedded firmware in C/C++ on STM32, Arduino, and Raspberry Pi platforms",
            "Implement SLAM (Simultaneous Localization and Mapping) and ROS2 navigation stacks",
            "Integrate LIDAR, depth cameras, and IMU sensors for obstacle avoidance",
            "Test and calibrate industrial robotic arms and automated guided vehicles (AGVs)"
        ],
        "educational_qualifications": [
            "B.Tech / M.Tech in Robotics, Mechatronics, Mechanical, Electronics, or CS",
            "Diploma in Mechatronics / Mechanical Engineering"
        ],
        "required_skills": ["Robot Operating System (ROS / ROS2)", "C / C++ & Python", "Kinematics & Dynamics", "Embedded Systems & Microcontrollers", "Computer Vision (OpenCV)", "CAD & 3D Modeling"],
        "relevant_subjects": ["Physics & Mechanics", "Mathematics", "Electronics", "Microprocessors", "Control Systems"],
        "exams": [
            {"name": "JEE Main & Advanced", "conducting_body": "NTA / IITs", "level": "National", "official_url": "https://jeemain.nta.nic.in"},
            {"name": "GATE (Mechanical / Electronics / Instrumentation)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"},
            {"name": "ISRO / DRDO Scientist Entry Test", "conducting_body": "ICRB / RAC", "level": "National", "official_url": "https://isro.gov.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "B.Tech in Mechatronics, Mechanical, Electronics, or CS with 60% minimum aggregate.",
            "age_limit": "28-30 years for government defence research labs (DRDO, ISRO); open in industry.",
            "relaxations": "Standard government reservation age concessions.",
            "physical_standards": "Standard laboratory and shopfloor physical fitness.",
            "nationality": "Indian nationality mandatory for DRDO, ISRO, and defence robotics units.",
            "official_note": "Participation in national robotics competitions (Robocon, Smart India Hackathon) is highly valued."
        },
        "advantages": [
            "Fascinating multidisciplinary field merging code with tangible moving machines",
            "High growth in warehouse automation, defence rovers, medical surgery, and drones",
            "Direct opportunities to build lunar rovers, missile guidance, and industrial automation"
        ],
        "challenges": [
            "Hardware iteration cycles require physical lab components and machining",
            "Complex debugging across mechanical wear, electrical noise, and software code",
            "Initial capital requirement for specialized sensors (LIDAR, high-torque servos)"
        ],
        "roadmap": [
            {"stage": "Stage 1: Embedded & Mechanics", "title": "Microcontrollers & CAD", "duration": "3-4 Months", "description": "Master Arduino/STM32 in C++, PWM motor drivers, sensor interfacing, and CAD.", "key_skills": ["C++", "Arduino/STM32", "SolidWorks"]},
            {"stage": "Stage 2: Robotics Middleware", "title": "ROS2 & Linux", "duration": "4-5 Months", "description": "Learn Robot Operating System (ROS2) nodes, topics, services, and URDF models.", "key_skills": ["ROS2", "Linux", "Gazebo Simulation"]},
            {"stage": "Stage 3: Autonomy & Vision", "title": "SLAM & Computer Vision", "duration": "4-6 Months", "description": "Implement OpenCV object tracking, depth camera point clouds, and 2D/3D SLAM.", "key_skills": ["OpenCV", "SLAM", "Navigation2"]},
            {"stage": "Stage 4: Industrial Systems", "title": "Motion Planning & Control", "duration": "Ongoing", "description": "Implement PID controllers, forward/inverse kinematics, and industrial PLC logic.", "key_skills": ["Inverse Kinematics", "Motion Planning", "PLCs"]}
        ],
        "future_opportunities": ["Chief Robotics Architect", "Autonomous Vehicle Lead", "Robotics Research Director", "Automation Entrepreneur"],
        "related_professions": ["AI/ML Engineer", "Embedded Systems Engineer", "Mechanical Engineer", "Electrical Engineer"],
        "courses": [
            {"course_title": "Introduction to Robotics", "provider": "NPTEL / IIT Madras", "url": "https://nptel.ac.in"},
            {"course_title": "Modern Robotics Specialization", "provider": "Northwestern / Coursera", "url": "https://www.coursera.org/specializations/modernrobotics"}
        ]
    },
    {
        "title": "Mechanical Engineer",
        "category": "Engineering & Technology",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": True,
        "official_website": "https://www.drdo.gov.in",
        "starting_salary": "₹4.5 - ₹9 LPA",
        "experienced_salary": "₹14 - ₹32 LPA",
        "average_salary": "₹7 - ₹16 LPA",
        "description": "Designs, analyzes, and manufactures physical machinery, thermal power systems, automotive powertrains, aerospace structures, and HVAC equipment.",
        "responsibilities": [
            "Create precision 3D CAD assemblies and 2D engineering fabrication drawings",
            "Conduct Finite Element Analysis (FEA) and Computational Fluid Dynamics (CFD)",
            "Select materials, calculate thermal stress tolerances, and optimize manufacturing tolerances",
            "Supervise CNC machining, welding, casting, and assembly operations on shopfloors",
            "Perform root cause analysis on mechanical component wear, vibration, and fatigue failure"
        ],
        "educational_qualifications": [
            "B.Tech / B.E. in Mechanical Engineering",
            "Diploma in Mechanical Engineering (Lateral entry to B.Tech)",
            "M.Tech in Thermal / Machine Design / Manufacturing"
        ],
        "required_skills": ["CAD (SolidWorks/CATIA/AutoCAD)", "FEA & CFD (ANSYS)", "Thermodynamics & Fluid Mechanics", "Strength of Materials", "Manufacturing Processes & CNC", "GD&T"],
        "relevant_subjects": ["Physics", "Mathematics", "Engineering Mechanics", "Thermodynamics", "Material Science"],
        "exams": [
            {"name": "GATE (Mechanical Engineering)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"},
            {"name": "UPSC Engineering Services Examination (ESE)", "conducting_body": "UPSC", "level": "National", "official_url": "https://upsc.gov.in"},
            {"name": "PSU Recruitments (BHEL, IOCL, ONGC, NTPC)", "conducting_body": "Respective PSUs via GATE", "level": "National", "official_url": "https://gate2025.iitr.ac.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "B.E./B.Tech in Mechanical Engineering with minimum 60% marks (55% for reserved categories).",
            "age_limit": "21-30 years for UPSC ESE and major PSUs; open in private manufacturing.",
            "relaxations": "OBC +3 years, SC/ST +5 years in UPSC ESE and central PSU notifications.",
            "physical_standards": "Standard factory shopfloor fitness; vision standard 6/6 or corrected.",
            "nationality": "Citizen of India for central government engineering services and PSUs.",
            "official_note": "PSU recruitment is based strictly on annual GATE Mechanical percentile scores followed by GD/PI."
        },
        "advantages": [
            "Timeless foundational engineering discipline powering automotive, aerospace, and energy",
            "Abundant prestigious government PSU and railway engineering appointments",
            "Tangible physical satisfaction of seeing real machinery operate in the physical world"
        ],
        "challenges": [
            "Lower initial starting campus packages compared to software roles in tier-2/3 colleges",
            "Plant locations often situated in industrial belts or remote thermal power zones",
            "Demands rigorous continuous application of physics, calculus, and safety norms"
        ],
        "roadmap": [
            {"stage": "Stage 1: Core Mechanics", "title": "Strength of Materials & CAD", "duration": "4-6 Months", "description": "Master free body diagrams, stress-strain curves, beam deflection, and SolidWorks CAD.", "key_skills": ["SolidWorks", "Engineering Mechanics", "GD&T"]},
            {"stage": "Stage 2: Thermal & Fluids", "title": "Thermodynamics & Fluid Flow", "duration": "4-6 Months", "description": "Understand Otto/Diesel cycles, heat exchangers, Bernoulli's equation, and pumps.", "key_skills": ["Thermodynamics", "Fluid Mechanics", "Heat Transfer"]},
            {"stage": "Stage 3: CAE Simulation", "title": "ANSYS FEA & CFD", "duration": "4-6 Months", "description": "Perform structural stress analysis, modal vibration, and aerodynamic simulations.", "key_skills": ["ANSYS", "FEA Analysis", "Meshing"]},
            {"stage": "Stage 4: Manufacturing & EV Tech", "title": "Modern Production & Electric Vehicles", "duration": "Ongoing", "description": "Learn CNC programming, DFM, EV battery pack thermal management, and 3D printing.", "key_skills": ["CNC/CAM", "EV Powertrain", "DFMA"]}
        ],
        "future_opportunities": ["Chief Mechanical Engineer", "Plant General Manager", "VP of Manufacturing", "Automotive R&D Director"],
        "related_professions": ["Civil Engineer", "Robotics Engineer", "Electrical Engineer", "Automotive Engineer"],
        "courses": [
            {"course_title": "Engineering Mechanics", "provider": "NPTEL / IIT Delhi", "url": "https://nptel.ac.in"},
            {"course_title": "CAD and Digital Manufacturing Specialization", "provider": "Autodesk / Coursera", "url": "https://www.coursera.org"}
        ]
    },
    {
        "title": "Civil Engineer",
        "category": "Engineering & Technology",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": True,
        "official_website": "https://cpwd.gov.in",
        "starting_salary": "₹4 - ₹8.5 LPA",
        "experienced_salary": "₹12 - ₹28 LPA",
        "average_salary": "₹6.5 - ₹15 LPA",
        "description": "Plans, designs, supervises construction, and oversees the structural integrity of public infrastructure, bridges, highways, airports, dams, and residential sky-rises.",
        "responsibilities": [
            "Perform structural calculations and load modeling using STAAD.Pro and ETABS",
            "Inspect ongoing site construction for compliance with building codes and material quality",
            "Survey terrain, prepare contour maps, and evaluate soil geotechnical bearing capacity",
            "Estimate project quantities, BOQ (Bill of Quantities), cost budgeting, and contractor tenders",
            "Ensure environmental clearances, rainwater drainage, and seismic earthquake resilience"
        ],
        "educational_qualifications": [
            "B.Tech / B.E. in Civil Engineering",
            "Diploma in Civil Engineering (Direct lateral entry to 2nd year B.Tech)",
            "M.Tech in Structural / Geotechnical / Transportation Engineering"
        ],
        "required_skills": ["Structural Analysis (STAAD.Pro / ETABS)", "AutoCAD & Revit BIM", "Surveying & Total Station", "Soil Mechanics & Foundation", "Concrete Technology & IS Codes", "Project Scheduling (Primavera/MS Project)"],
        "relevant_subjects": ["Physics", "Mathematics", "Geology", "Fluid Mechanics", "Structural Analysis"],
        "exams": [
            {"name": "UPSC Engineering Services Exam (ESE - Civil)", "conducting_body": "UPSC", "level": "National", "official_url": "https://upsc.gov.in"},
            {"name": "GATE (Civil Engineering)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"},
            {"name": "SSC Junior Engineer (JE - Civil)", "conducting_body": "SSC", "level": "National", "official_url": "https://ssc.gov.in"},
            {"name": "State PWD / WRD Assistant Engineer Exams", "conducting_body": "State PSCs (e.g. MPSC)", "level": "State", "official_url": "https://mpsc.gov.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "B.Tech in Civil Engineering for AE/ESE; Diploma in Civil for Junior Engineer (JE).",
            "age_limit": "21-30 years for Central ESE & SSC JE; 21-38 years for State PWD AE exams.",
            "relaxations": "OBC: +3 years, SC/ST: +5 years, PwD: +10 years as per government norms.",
            "physical_standards": "Physical endurance for field site inspections, elevation climbing, and outdoor surveying.",
            "nationality": "Citizen of India for all government construction and municipal engineering bodies.",
            "official_note": "CPWD, Railways (IRSE), Border Roads Organisation (BRO), and Metro rail corporations conduct premier recruitments."
        },
        "advantages": [
            "Enormous government job quota across CPWD, Railways, PWD, NHAI, and Metro projects",
            "Direct visible legacy: building mega structures that stand for centuries",
            "Lucrative entrepreneurship opportunities as government contractor and licensed builder"
        ],
        "challenges": [
            "Extensive outdoor site exposure under harsh weather conditions (sun, dust, monsoon)",
            "High accountability for structural safety, contractor disputes, and project delays",
            "Stringent legal liability under RERA (Real Estate Regulatory Authority)"
        ],
        "roadmap": [
            {"stage": "Stage 1: Drafting & Surveying", "title": "AutoCAD & Site Basics", "duration": "3-4 Months", "description": "Master architectural 2D drafting in AutoCAD, site surveying, and level calculations.", "key_skills": ["AutoCAD", "Surveying", "Building Materials"]},
            {"stage": "Stage 2: Structural Analysis", "title": "Load Modeling & RCC", "duration": "4-6 Months", "description": "Learn IS 456 concrete design, shear-moment diagrams, and STAAD.Pro / ETABS modeling.", "key_skills": ["STAAD.Pro", "RCC Design", "Steel Structures"]},
            {"stage": "Stage 3: BIM & Estimation", "title": "Revit & Quantity Surveying", "duration": "3-4 Months", "description": "Model 3D buildings in Revit, calculate cement/steel BOQ, and evaluate soil bore logs.", "key_skills": ["Revit BIM", "Quantity Surveying", "Geotech"]},
            {"stage": "Stage 4: Project Management", "title": "Tendering & Mega Infrastructure", "duration": "Ongoing", "description": "Master Primavera P6 scheduling, contract FIDIC conditions, and highway/metro execution.", "key_skills": ["Primavera P6", "Contract Law", "Mega Project Execution"]}
        ],
        "future_opportunities": ["Chief Engineer (CPWD / PWD)", "Project Director (NHAI / Metro)", "Structural Consultant", "Infrastructure Real Estate Developer"],
        "related_professions": ["Mechanical Engineer", "Architect", "Urban Planner", "Geotechnical Engineer"],
        "courses": [
            {"course_title": "Design of Reinforced Concrete Structures", "provider": "NPTEL / IIT Kharagpur", "url": "https://nptel.ac.in"},
            {"course_title": "Construction Project Management", "provider": "Columbia University / Coursera", "url": "https://www.coursera.org"}
        ]
    },
    {
        "title": "Electrical Engineer",
        "category": "Engineering & Technology",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": True,
        "official_website": "https://powermin.gov.in",
        "starting_salary": "₹4.5 - ₹9.5 LPA",
        "experienced_salary": "₹15 - ₹34 LPA",
        "average_salary": "₹7 - ₹17 LPA",
        "description": "Designs, implements, and manages high-voltage power generation, transmission grids, electrical substations, industrial motor drives, and renewable solar/wind installations.",
        "responsibilities": [
            "Design electrical single line diagrams (SLD), switchgear layouts, and transformer sizing",
            "Simulate power systems, short-circuit faults, and load flow analysis in MATLAB / ETAP",
            "Oversee electrical installations, earthing protection, and lightning surge arresters",
            "Implement programmable logic controllers (PLCs) and SCADA automation for industrial drives",
            "Design solar photovoltaic rooftop systems, battery energy storage, and EV charging stations"
        ],
        "educational_qualifications": [
            "B.Tech / B.E. in Electrical Engineering / Electrical & Electronics (EEE)",
            "Diploma in Electrical Engineering",
            "M.Tech in Power Systems / Power Electronics / Renewable Energy"
        ],
        "required_skills": ["Power Systems & Grid Transmission", "ETAP & MATLAB Simulink", "Switchgear & Substation Design", "PLCs & SCADA", "Renewable Solar & Wind Systems", "Electrical Safety Standards (NEC / IS)"],
        "relevant_subjects": ["Physics & Electromagnetism", "Mathematics", "Network Theory", "Control Systems", "Electrical Machines"],
        "exams": [
            {"name": "GATE (Electrical Engineering)", "conducting_body": "IITs / IISc", "level": "National", "official_url": "https://gate2025.iitr.ac.in"},
            {"name": "UPSC ESE (Electrical Engineering)", "conducting_body": "UPSC", "level": "National", "official_url": "https://upsc.gov.in"},
            {"name": "Power Grid / NTPC / BHEL Executive Trainee", "conducting_body": "PGCIL / NTPC via GATE", "level": "National", "official_url": "https://powergrid.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "B.Tech/B.E. in Electrical/EEE with minimum 60% marks.",
            "age_limit": "21-30 years for Central PSUs (PowerGrid, NTPC, NHPC); open in private power sectors.",
            "relaxations": "OBC +3 years, SC/ST +5 years in central/state electrical boards.",
            "physical_standards": "Normal color vision (no color blindness, critical for electrical wiring code inspection).",
            "nationality": "Indian nationality for state electricity distribution companies (DISCOMs) and central power units.",
            "official_note": "A government electrical supervisor / wireman license issued by the State Electrical Licensing Board is an added credential."
        },
        "advantages": [
            "Booming opportunities in Electric Vehicles (EV), green hydrogen, and renewable solar grids",
            "Massive recruitment presence in PowerGrid, State Transco/Discom, and Railway Electrification",
            "Essential core utility ensures consistent lifetime career stability"
        ],
        "challenges": [
            "High occupational electrical hazard; requires strict compliance with lockout-tagout (LOTO)",
            "Frequent emergency field duty during grid tripping, storm outages, and transformer bursts",
            "Complex regulatory pricing frameworks and power purchase agreements"
        ],
        "roadmap": [
            {"stage": "Stage 1: Circuits & Machines", "title": "Circuit Analysis & Transformers", "duration": "3-4 Months", "description": "Master AC/DC circuit analysis, Kirchhoff's laws, 3-phase transformers, and induction motors.", "key_skills": ["Circuit Theory", "Electrical Machines", "Single Line Diagrams"]},
            {"stage": "Stage 2: Power Systems & Simulation", "title": "ETAP & Grid Stability", "duration": "4-5 Months", "description": "Simulate transmission lines, fault currents, earthing grids, and relay coordination in ETAP.", "key_skills": ["ETAP", "Power System Analysis", "Relay Protection"]},
            {"stage": "Stage 3: Industrial Automation", "title": "PLCs & Power Electronics", "duration": "3-4 Months", "description": "Program ladder logic on Siemens/Schneider PLCs and tune Variable Frequency Drives (VFDs).", "key_skills": ["PLC Programming", "SCADA", "Inverters / VFDs"]},
            {"stage": "Stage 4: Renewable & EV Systems", "title": "Solar PV & Grid Integration", "duration": "Ongoing", "description": "Design megawatt-scale solar parks, microgrids, battery storage, and EV charging hubs.", "key_skills": ["Solar PV Design", "Battery Storage", "Smart Grids"]}
        ],
        "future_opportunities": ["Chief Electrical Engineer", "Power Utility Director", "Renewable Energy Vice President", "Grid Operations Head"],
        "related_professions": ["Mechanical Engineer", "Robotics Engineer", "Electronics Engineer", "Civil Engineer"],
        "courses": [
            {"course_title": "Power System Engineering", "provider": "NPTEL / IIT Kharagpur", "url": "https://nptel.ac.in"},
            {"course_title": "Solar Energy Engineering", "provider": "TU Delft / edX", "url": "https://www.edx.org"}
        ]
    },

    # -------------------------------------------------------------
    # B. Medical & Healthcare (11 - 15)
    # -------------------------------------------------------------
    {
        "title": "Doctor (MBBS)",
        "category": "Medical & Healthcare",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "Very High",
        "is_government": True,
        "official_website": "https://www.nmc.org.in",
        "starting_salary": "₹8 - ₹16 LPA",
        "experienced_salary": "₹22 - ₹60 LPA",
        "average_salary": "₹12 - ₹30 LPA",
        "description": "Diagnoses human diseases, prescribes evidence-based pharmacological treatments, conducts physical examinations, and manages preventative healthcare.",
        "responsibilities": [
            "Conduct comprehensive clinical patient histories and physical examinations",
            "Order and interpret blood tests, X-rays, ECGs, and imaging diagnostics",
            "Formulate accurate diagnostic plans and prescribe therapeutic medications",
            "Manage acute medical emergencies in trauma centers and intensive care units",
            "Educate patients on preventative lifestyle modifications and chronic disease management"
        ],
        "educational_qualifications": [
            "MBBS (Bachelor of Medicine, Bachelor of Surgery) - 5.5 Years including 1-year rotatory internship",
            "Registered with State Medical Council / National Medical Commission (NMC)"
        ],
        "required_skills": ["Clinical Diagnosis", "Emergency Resuscitation & BLS/ACLS", "Patient Empathy & Communication", "Pharmacology & Therapeutics", "Medical Ethics", "Critical Decision Making"],
        "relevant_subjects": ["Biology & Human Physiology", "Chemistry & Biochemistry", "Physics", "English"],
        "exams": [
            {"name": "NEET UG", "conducting_body": "National Testing Agency (NTA)", "level": "National", "official_url": "https://neet.nta.nic.in"},
            {"name": "NExT / NEET PG (for MD/MS specialization)", "conducting_body": "NMC / NBE", "level": "National", "official_url": "https://natboard.edu.in"},
            {"name": "UPSC Combined Medical Services (CMS)", "conducting_body": "UPSC", "level": "National", "official_url": "https://upsc.gov.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "10+2 with Physics, Chemistry, Biology/Biotechnology and English with minimum 50% aggregate (40% for SC/ST/OBC).",
            "age_limit": "Minimum 17 years completed by 31st December of admission year. No upper age limit for NEET UG.",
            "relaxations": "Reservation category cut-offs apply as mandated by NMC and Supreme Court rulings.",
            "physical_standards": "General medical fitness without severe physical disability impairing clinical operations.",
            "nationality": "Indian Nationals, NRIs, OCIs, and Foreign Nationals as per NMC guidelines.",
            "official_note": "A mandatory 1-year rotating internship must be completed in an NMC-recognized hospital to secure permanent registration."
        },
        "advantages": [
            "Unrivaled noble social respect, gratitude, and humanitarian impact",
            "Recession-proof career with guaranteed lifelong clinical employment",
            "Direct path toward prestigious specialized MD/MS/DM super-specializations"
        ],
        "challenges": [
            "Grueling 5.5-year undergraduate training followed by intense postgraduate competition",
            "Exhausting 24-36 hour emergency hospital call duties and sleep deprivation",
            "High emotional stress dealing with critical disease, trauma, and patient mortality"
        ],
        "roadmap": [
            {"stage": "Stage 1: Pre-Clinical Sciences", "title": "Anatomy, Physiology & Biochem", "duration": "1st Year MBBS", "description": "Dissect human cadavers, understand organ physiology, and biochemical pathways.", "key_skills": ["Human Anatomy", "Physiology", "Histology"]},
            {"stage": "Stage 2: Para-Clinical Mastery", "title": "Pathology & Pharmacology", "duration": "2nd Year MBBS", "description": "Learn disease mechanisms, microbes, forensic medicine, and drug actions.", "key_skills": ["Pathology", "Microbiology", "Pharmacology"]},
            {"stage": "Stage 3: Clinical Postings", "title": "Medicine, Surgery & Obstetrics", "duration": "Final MBBS", "description": "Hands-on patient examination in wards: Internal Medicine, Surgery, Pediatrics, OBGYN.", "key_skills": ["Clinical Examination", "Suturing", "Case History"]},
            {"stage": "Stage 4: Rotatory Internship & PG", "title": "Clinical Licensure & MD/MS", "duration": "1 Year + 3 Years", "description": "12-month compulsory hospital internship followed by NExT/NEET PG specialization.", "key_skills": ["Emergency Care", "NExT Exam", "Specialization"]}
        ],
        "future_opportunities": ["Specialist Physician (MD)", "Chief Medical Officer (CMO)", "Hospital Medical Director", "Public Health Director (WHO / ICMR)"],
        "related_professions": ["Surgeon", "Dentist", "Pharmacist", "Medical Researcher"],
        "courses": [
            {"course_title": "Human Anatomy and Physiology", "provider": "NPTEL / AIIMS", "url": "https://nptel.ac.in"},
            {"course_title": "Emergency Medicine Foundations", "provider": "Stanford / Coursera", "url": "https://www.coursera.org"}
        ]
    },
    {
        "title": "Surgeon",
        "category": "Medical & Healthcare",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Master's Degree",
        "demand_level": "Very High",
        "is_government": True,
        "official_website": "https://www.nmc.org.in",
        "starting_salary": "₹14 - ₹28 LPA",
        "experienced_salary": "₹40 - ₹1.5 Cr LPA",
        "average_salary": "₹25 - ₹65 LPA",
        "description": "Performs specialized operative surgical procedures to treat injuries, organ malignancies, congenital deformities, and life-threatening physiological conditions.",
        "responsibilities": [
            "Examine surgical patients, assess operative risk, and obtain informed consent",
            "Perform complex open, laparoscopic, and robotic surgical operations",
            "Direct scrub nurses, anesthesiologists, and surgical residents in operating theaters",
            "Manage post-operative surgical wound recovery, infection control, and analgesia",
            "Conduct emergency exploratory laparotomies and trauma repairs"
        ],
        "educational_qualifications": [
            "MBBS (5.5 Years) followed by MS (Master of Surgery) or DNB in General Surgery (3 Years)",
            "Optional Super-Specialization: M.Ch (Master of Chirurgiae) or DrNB (3 Years) in Neurosurgery, Cardiothoracic, Surgical Oncology, etc."
        ],
        "required_skills": ["Surgical Dexterity & Hand-Eye Coordination", "Laparoscopic & Robotic Instrument Control", "Crisis Composure Under Hemorrhage", "Surgical Anatomy", "Pre & Post-Operative Management"],
        "relevant_subjects": ["Anatomy", "Surgical Pathology", "Physiology", "Biology", "Biomedical Devices"],
        "exams": [
            {"name": "NEET UG", "conducting_body": "NTA", "level": "National", "official_url": "https://neet.nta.nic.in"},
            {"name": "NEET PG / NExT (for MS General Surgery)", "conducting_body": "NBE / NMC", "level": "National", "official_url": "https://natboard.edu.in"},
            {"name": "NEET SS (for M.Ch Super-specialization)", "conducting_body": "NBE", "level": "National", "official_url": "https://natboard.edu.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "MBBS degree recognized by NMC, followed by qualifying NEET PG for Master of Surgery (MS).",
            "age_limit": "No maximum age restriction for MS or M.Ch surgical seats.",
            "relaxations": "Standard constitutional reservation quotas apply in postgraduate medical counselling.",
            "physical_standards": "Exceptional physical stamina for standing 6-12 hours during complex surgeries; fine motor control in hands.",
            "nationality": "Indian registered medical practitioners.",
            "official_note": "Surgical practice requires registration with the State Medical Council and specialized credentialing by hospital boards."
        },
        "advantages": [
            "Peak pinnacle of clinical medicine with immense professional acclaim",
            "Tremendous financial compensation for senior surgeons and super-specialists",
            "Immediate, visible life-saving impact curing trauma, tumors, and acute emergencies"
        ],
        "challenges": [
            "Longest gestation period: 10 to 12 years of rigorous education and residency",
            "Tremendous physical stress standing continuously in lead aprons during long operations",
            "Intense medicolegal risk and emotional weight when complications or mortalities occur"
        ],
        "roadmap": [
            {"stage": "Stage 1: Undergraduate Medicine", "title": "MBBS Degree", "duration": "5.5 Years", "description": "Complete preclinical and clinical curriculum with 1-year rotating internship.", "key_skills": ["MBBS Curriculum", "Basic Surgical Skills", "Anatomy"]},
            {"stage": "Stage 2: Master of Surgery", "title": "MS in General Surgery", "duration": "3 Years", "description": "Residency training in appendectomies, hernia repair, trauma laparotomy, and suturing.", "key_skills": ["Laparoscopy", "Trauma Surgery", "Post-op Care"]},
            {"stage": "Stage 3: Super-Specialization", "title": "M.Ch / Fellowship", "duration": "3 Years", "description": "Sub-specialize in Neurosurgery, Surgical Oncology, Urology, or Cardiothoracic Surgery.", "key_skills": ["Microvascular Surgery", "Robotic Surgery", "Super-specialty"]},
            {"stage": "Stage 4: Consultant Surgeon", "title": "Lead Operating Surgeon", "duration": "Ongoing", "description": "Head operating theaters, pioneer minimally invasive techniques, and mentor residents.", "key_skills": ["Da Vinci Robotics", "Clinical Leadership", "Mentorship"]}
        ],
        "future_opportunities": ["Head of Surgery", "Robotic Surgery Director", "Hospital Managing Director", "International Surgical Fellow"],
        "related_professions": ["Doctor (MBBS)", "Dentist", "Physiotherapist", "Anesthesiologist"],
        "courses": [
            {"course_title": "Advanced Trauma Life Support (ATLS)", "provider": "American College of Surgeons / AIIMS", "url": "https://www.facs.org"},
            {"course_title": "Minimally Invasive and Laparoscopic Surgery", "provider": "World Laparoscopy Hospital", "url": "https://www.laparoscopyhospital.com"}
        ]
    },
    {
        "title": "Dentist",
        "category": "Medical & Healthcare",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": True,
        "official_website": "https://dciindia.gov.in",
        "starting_salary": "₹4.5 - ₹9 LPA",
        "experienced_salary": "₹15 - ₹35 LPA",
        "average_salary": "₹7 - ₹18 LPA",
        "description": "Diagnoses, prevents, and treats oral diseases, tooth decays, periodontal gum infections, and performs dental cosmetic orthodontics and prosthodontics.",
        "responsibilities": [
            "Perform oral examinations, dental cleanings, cavity fillings, and root canal treatments (RCT)",
            "Administer local dental anesthesia and extract impacted wisdom teeth",
            "Design and fit dental crowns, bridges, dentures, and dental implants",
            "Align misaligned teeth and bite deformities using orthodontic braces and clear aligners",
            "Screen for oral cavity malignancies, leukoplakia, and advise on oral hygiene"
        ],
        "educational_qualifications": [
            "BDS (Bachelor of Dental Surgery) - 5 Years including 1-year rotatory internship",
            "MDS (Master of Dental Surgery) - 3 Years for specialization (Orthodontics, Endodontics, Oral Surgery)",
            "Registration with State Dental Council / Dental Council of India (DCI)"
        ],
        "required_skills": ["Oral Maxillofacial Anatomy", "Root Canal Treatment (RCT)", "Fine Motor Dexterity", "Dental Radiology", "Patient Comfort Management", "Sterilization Protocols"],
        "relevant_subjects": ["Biology", "Chemistry", "Human Anatomy", "Physics", "Oral Pathology"],
        "exams": [
            {"name": "NEET UG", "conducting_body": "National Testing Agency (NTA)", "level": "National", "official_url": "https://neet.nta.nic.in"},
            {"name": "NEET MDS", "conducting_body": "National Board of Examinations (NBE)", "level": "National", "official_url": "https://natboard.edu.in"},
            {"name": "Army Dental Corps (AD Corps)", "conducting_body": "Indian Army", "level": "National", "official_url": "https://joinindianarmy.nic.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "10+2 with Physics, Chemistry, Biology and English with 50% minimum aggregate.",
            "age_limit": "Minimum 17 years at time of admission. No upper age limit for NEET UG.",
            "relaxations": "Standard constitutional reservation criteria in dental seat allotments.",
            "physical_standards": "Hand steadiness, fine eye-hand synchronization, normal binocular vision.",
            "nationality": "Citizen of India or qualifying overseas dental applicants.",
            "official_note": "A registered dentist can establish an independent private dental clinic or serve in government civil hospitals and Army Dental Corps."
        },
        "advantages": [
            "Excellent work-life balance compared to general medicine (regular clinic hours, fewer night calls)",
            "High entrepreneurial autonomy running an independent private dental practice",
            "Booming demand in cosmetic smile design, dental implants, and invisible aligners"
        ],
        "challenges": [
            "High upfront capital expenditure required to equip a modern dental operatory (chair, RVG, autoclave)",
            "Ergonomic strain on neck and back due to prolonged bending over dental chairs",
            "Patient dental phobia and reluctance toward routine preventative visits"
        ],
        "roadmap": [
            {"stage": "Stage 1: Pre-Clinical Dental", "title": "BDS Core Anatomy & Tooth Carving", "duration": "1st-2nd Year BDS", "description": "Learn dental anatomy, wax block tooth carving, oral histology, and biomaterials.", "key_skills": ["Tooth Carving", "Dental Materials", "Biochemistry"]},
            {"stage": "Stage 2: Clinical Postings", "title": "Oral Medicine & Conservative Dentistry", "duration": "3rd-4th Year BDS", "description": "Perform cleanings, amalgam/composite fillings, and local anesthesia injections.", "key_skills": ["Composite Fillings", "Extractions", "Oral Radiology"]},
            {"stage": "Stage 3: Compulsory Internship", "title": "Rotatory Dental Internship", "duration": "1 Year", "description": "Manage routine hospital OPD patients, complex root canals, and pediatric dental care.", "key_skills": ["Root Canal", "Prosthodontics", "DCI Registration"]},
            {"stage": "Stage 4: Private Practice or MDS", "title": "Clinic Setup or Specialization", "duration": "Ongoing", "description": "Specialize via NEET MDS (Orthodontics / Oral Surgery) or open a private clinic.", "key_skills": ["Dental Implants", "Orthodontics", "Clinic Management"]}
        ],
        "future_opportunities": ["Consultant Orthodontist / Oral Surgeon (MDS)", "Dental Clinic Chain Owner", "Army Dental Corps Captain", "Dental Academic Professor"],
        "related_professions": ["Doctor (MBBS)", "Surgeon", "Pharmacist", "Physiotherapist"],
        "courses": [
            {"course_title": "Dental Implants Foundations", "provider": "International Congress of Oral Implantologists (ICOI)", "url": "https://www.icoi.org"},
            {"course_title": "Modern Esthetic Dentistry", "provider": "University of Michigan / Coursera", "url": "https://www.coursera.org"}
        ]
    },
    {
        "title": "Pharmacist",
        "category": "Medical & Healthcare",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": True,
        "official_website": "https://pci.nic.in",
        "starting_salary": "₹3.5 - ₹7.5 LPA",
        "experienced_salary": "₹10 - ₹24 LPA",
        "average_salary": "₹5.5 - ₹12 LPA",
        "description": "Dispenses prescription medications, counsels patients on drug interactions, compounds pharmaceuticals, and oversees quality control in drug manufacturing.",
        "responsibilities": [
            "Review prescription orders for correct dosage, drug interactions, and contraindications",
            "Dispense medicines accurately with clear instructions on administration and side-effects",
            "Maintain controlled drug registers and pharmaceutical inventory in compliance with FDA laws",
            "Conduct quality assurance assays, dissolution tests, and stability testing in pharma factories",
            "Monitor patient pharmacovigilance reports and adverse drug reactions (ADR)"
        ],
        "educational_qualifications": [
            "B.Pharm (Bachelor of Pharmacy) - 4 Years",
            "D.Pharm (Diploma in Pharmacy) - 2 Years (for retail chemist licensing)",
            "Pharm.D (Doctor of Pharmacy) - 6 Years clinical pharmacy program",
            "Registration with State Pharmacy Council (Pharmacy Act, 1948)"
        ],
        "required_skills": ["Pharmacology & Medicinal Chemistry", "Drug Interaction Analysis", "Pharmaceutics & Formulation", "Quality Control & GMP", "Patient Counseling", "Pharmacy Law & Drug Regulatory Affairs"],
        "relevant_subjects": ["Chemistry", "Biology", "Biochemistry", "Mathematics", "Physics"],
        "exams": [
            {"name": "State CET (Pharmacy) / GPAT", "conducting_body": "State Examination Cells / NTA", "level": "State/National", "official_url": "https://gpat.nta.nic.in"},
            {"name": "NIPER JEE (for M.Pharm / MS Pharma)", "conducting_body": "NIPER", "level": "National", "official_url": "https://niperguwahati.ac.in"},
            {"name": "Government Pharmacist Exams (ESIC / Railways / AIIMS)", "conducting_body": "ESIC / RRB / AIIMS", "level": "National", "official_url": "https://esic.gov.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "10+2 with Physics, Chemistry and Biology/Mathematics (PCM/PCB) with 50% aggregate.",
            "age_limit": "18-32 years for government hospital pharmacist posts; no limit in industry.",
            "relaxations": "Central and state government reservation relaxations apply.",
            "physical_standards": "Standard workplace fitness.",
            "nationality": "Citizen of India for State Pharmacy Council registration.",
            "official_note": "A registered pharmacist holds the mandatory legal license required to operate retail pharmacies and pharmaceutical manufacturing units."
        },
        "advantages": [
            "India is the 'Pharmacy of the World' providing massive domestic and export pharma careers",
            "Dual pathways: corporate clinical research/manufacturing or independent chemist retail",
            "Opportunities in government hospitals (AIIMS, Railways, CGHS, ESI hospitals)"
        ],
        "challenges": [
            "Extensive chemical formulation details and drug names requiring constant memorization",
            "Strict compliance audits by US-FDA, CDSCO, and drug inspectors with zero margin for error",
            "Long standing hours in hospital dispensaries and retail retail setups"
        ],
        "roadmap": [
            {"stage": "Stage 1: Pharmaceutical Sciences", "title": "Pharmaceutics & Chemistry", "duration": "1st-2nd Year B.Pharm", "description": "Study organic chemistry, biochemistry, human anatomy, and drug formulation basics.", "key_skills": ["Organic Chemistry", "Pharmaceutics", "Lab Testing"]},
            {"stage": "Stage 2: Pharmacology & Analysis", "title": "Drug Actions & Instrumental Analysis", "duration": "3rd-4th Year B.Pharm", "description": "Understand mechanisms of action, HPLC/UV spectrometry, and pharmaceutical jurisprudence.", "key_skills": ["Pharmacology", "HPLC Analysis", "Drug Regulatory Affairs"]},
            {"stage": "Stage 3: Licensing & Industrial Training", "title": "State Registration & Internship", "duration": "Final Year", "description": "Complete hospital/factory training and obtain Registered Pharmacist certificate from State Council.", "key_skills": ["State Pharmacy Council License", "Dispensing", "GMP"]},
            {"stage": "Stage 4: Specialization / R&D", "title": "M.Pharm, Regulatory, or Retail", "duration": "Ongoing", "description": "Pursue GPAT for NIPER/M.Pharm, join clinical trials (CRO), or start a pharmacy chain.", "key_skills": ["Clinical Trials", "Formulation R&D", "Pharmacy Operations"]}
        ],
        "future_opportunities": ["Head of Quality Assurance (QA/QC)", "Drug Regulatory Affairs Director", "Clinical Research Associate", "Pharmacy Retail Chain Entrepreneur"],
        "related_professions": ["Doctor (MBBS)", "Dentist", "Research Scientist", "Biochemist"],
        "courses": [
            {"course_title": "Industrial Pharmacy", "provider": "NPTEL / IIT BHU", "url": "https://nptel.ac.in"},
            {"course_title": "Drug Development Product Management", "provider": "UC San Diego / Coursera", "url": "https://www.coursera.org"}
        ]
    },
    {
        "title": "Physiotherapist",
        "category": "Medical & Healthcare",
        "sector": "Both",
        "work_type": "Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "Growing",
        "is_government": True,
        "official_website": "https://www.iapindia.org",
        "starting_salary": "₹3.5 - ₹7.5 LPA",
        "experienced_salary": "₹10 - ₹24 LPA",
        "average_salary": "₹5 - ₹12 LPA",
        "description": "Helps patients recover mobility, rehabilitate from musculoskeletal injuries, neurological disorders, and manage chronic physical pain using targeted physical therapy.",
        "responsibilities": [
            "Assess patient posture, muscle strength, joint range of motion, and gait mechanics",
            "Design personalized therapeutic exercise regimens, manual mobilizations, and stretches",
            "Administer electrotherapy modalities (TENS, ultrasound, IFT, shockwave therapy)",
            "Rehabilitate sports athletes post-ligament (ACL/PCL) surgery and fractures",
            "Deliver neuro-rehabilitation for stroke, cerebral palsy, and Parkinson's patients"
        ],
        "educational_qualifications": [
            "BPT (Bachelor of Physiotherapy) - 4.5 Years including 6-month compulsory internship",
            "MPT (Master of Physiotherapy) - 2 Years (Orthopedics, Neuro, Sports, Cardiopulmonary)",
            "Registration with State Allied & Healthcare Council / Indian Association of Physiotherapists (IAP)"
        ],
        "required_skills": ["Musculoskeletal Assessment", "Manual Joint Mobilization", "Sports Injury Rehabilitation", "Gait & Postural Analysis", "Electrotherapy Modalities", "Patient Motivation & Physical Stamina"],
        "relevant_subjects": ["Biology", "Physics & Biomechanics", "Human Anatomy", "Physiology", "Psychology"],
        "exams": [
            {"name": "State CET (Paramedical / BPT)", "conducting_body": "State Examination Authorities", "level": "State", "official_url": "https://cetcell.mahacet.org"},
            {"name": "NEET UG (used by select state universities for BPT)", "conducting_body": "NTA", "level": "National", "official_url": "https://neet.nta.nic.in"},
            {"name": "AIIMS / Railway Hospital Physiotherapist Exam", "conducting_body": "AIIMS / RRB", "level": "National", "official_url": "https://aiimsexams.ac.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "10+2 with Physics, Chemistry, Biology (PCB) with minimum 50% marks.",
            "age_limit": "Minimum 17 years at admission; government hospital vacancies typically specify 18-30 years.",
            "relaxations": "Standard state and central reservation criteria.",
            "physical_standards": "Good physical stamina and strength to assist patients with transfers and manual resistance.",
            "nationality": "Citizen of India.",
            "official_note": "Governed under the National Commission for Allied and Healthcare Professions Act, 2021."
        },
        "advantages": [
            "Rapidly growing demand in sports academies, fitness clubs, and elderly rehabilitation centers",
            "Non-invasive practice focused on natural movement restoration without drug side-effects",
            "High scope for independent private clinic or home-visit consultations"
        ],
        "challenges": [
            "Physical exertion required while manipulating limbs and assisting paralyzed patients",
            "Patient recovery is gradual and demands high patience and psychological encouragement",
            "Public awareness in rural regions still emerging compared to metropolitan cities"
        ],
        "roadmap": [
            {"stage": "Stage 1: Anatomy & Biomechanics", "title": "BPT Foundations", "duration": "1st-2nd Year BPT", "description": "Master human muscular origins/insertions, nerve supply, biomechanics, and kinesiology.", "key_skills": ["Gross Anatomy", "Kinesiology", "Physiology"]},
            {"stage": "Stage 2: Clinical Conditions", "title": "Pathology & Electrotherapy", "duration": "3rd-4th Year BPT", "description": "Understand orthopedics, neurology, cardio-thoracic conditions, and therapeutic modalities.", "key_skills": ["Electrotherapy", "Neuro-Rehab", "Orthopedic PT"]},
            {"stage": "Stage 3: Hospital Internship", "title": "Rotatory Clinical Internship", "duration": "6 Months", "description": "Treat ICU, orthopedics, sports, and pediatric patients under senior physiotherapists.", "key_skills": ["Clinical Diagnosis", "Taping", "Mobilization"]},
            {"stage": "Stage 4: MPT or Sports Specialization", "title": "Sports / Neuro Physiotherapy", "duration": "Ongoing", "description": "Earn MPT in Sports or Orthopedics, join IPL/Olympic teams, or open a private clinic.", "key_skills": ["Sports Physiotherapy", "Dry Needling", "Rehab Clinic"]}
        ],
        "future_opportunities": ["National Sports Team Head Physiotherapist", "Neuro-Rehabilitation Director", "Private Wellness Clinic Owner", "Academic Professor"],
        "related_professions": ["Doctor (MBBS)", "Surgeon", "Dentist", "Occupational Therapist"],
        "courses": [
            {"course_title": "Biomechanics and Human Movement", "provider": "NPTEL / IIT Madras", "url": "https://nptel.ac.in"},
            {"course_title": "Sports Injury and Rehabilitation", "provider": "University of Melbourne / Coursera", "url": "https://www.coursera.org"}
        ]
    },

    # -------------------------------------------------------------
    # C. Law (16 - 20)
    # -------------------------------------------------------------
    {
        "title": "Advocate/Lawyer",
        "category": "Law",
        "sector": "Both",
        "work_type": "Non-Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": False,
        "official_website": "https://barcouncilofindia.org",
        "starting_salary": "₹4 - ₹9 LPA",
        "experienced_salary": "₹15 - ₹50+ LPA",
        "average_salary": "₹8 - ₹20 LPA",
        "description": "Represents clients in district courts, High Courts, and the Supreme Court of India in civil, criminal, constitutional, and commercial dispute litigations.",
        "responsibilities": [
            "Draft legal notices, plaints, written statements, affidavits, and writ petitions",
            "Conduct cross-examinations and present legal arguments before judges and tribunals",
            "Research case precedents, constitutional provisions, and legal statutory enactments",
            "Advise clients on dispute resolution, arbitration, and out-of-court settlements",
            "Ensure adherence to the Bar Council of India professional ethics standards"
        ],
        "educational_qualifications": [
            "5-Year Integrated B.A. LL.B / B.B.A. LL.B / B.Sc LL.B (after 12th)",
            "3-Year LL.B (after any graduation degree)",
            "Enrolled with State Bar Council and passed the All India Bar Examination (AIBE)"
        ],
        "required_skills": ["Legal Drafting & Pleading", "Oral Advocacy & Cross-Examination", "Constitutional & Criminal Law", "Case Precedent Research", "Critical Analysis", "Negotiation & Mediation"],
        "relevant_subjects": ["Political Science", "Constitutional Law", "History", "English & Legal Communication", "Sociology"],
        "exams": [
            {"name": "CLAT (Common Law Admission Test)", "conducting_body": "Consortium of National Law Universities", "level": "National", "official_url": "https://consortiumofnlus.ac.in"},
            {"name": "AILET (National Law University Delhi)", "conducting_body": "NLU Delhi", "level": "National", "official_url": "https://nludelhi.ac.in"},
            {"name": "MH CET Law (3-Year / 5-Year)", "conducting_body": "State CET Cell Maharashtra", "level": "State", "official_url": "https://cetcell.mahacet.org"},
            {"name": "All India Bar Examination (AIBE)", "conducting_body": "Bar Council of India", "level": "National", "official_url": "https://allindiabarexamination.com"}
        ],
        "eligibility_criteria": {
            "min_qualification": "10+2 with minimum 45% marks for 5-Year Law; Graduation in any discipline with 45% marks for 3-Year LL.B (40% for SC/ST).",
            "age_limit": "No upper age limit for CLAT, LL.B admissions, or AIBE certification.",
            "relaxations": "Constitutional reservation percentages apply in NLU and university allotments.",
            "physical_standards": "Standard professional health; no physical height requirements.",
            "nationality": "Citizen of India for Bar Council of India practicing license.",
            "official_note": "A law graduate must pass the All India Bar Examination (AIBE) within 2 years of provisional state enrollment to receive the permanent Certificate of Practice."
        },
        "advantages": [
            "Independent self-directed profession with boundless earning potential as a Senior Counsel",
            "Deep intellectual power shaping constitutional rights, civil liberties, and justice",
            "Direct springboard toward judicial services, legal academia, and political leadership"
        ],
        "challenges": [
            "Gestation period of 3-5 years assisting senior advocates before building independent clientele",
            "Court litigation delays, frequent adjournments, and irregular initial cash flows",
            "Demanding research hours reviewing hundreds of case citations and statutes"
        ],
        "roadmap": [
            {"stage": "Stage 1: Law School Education", "title": "B.A. LL.B / 3-Year LL.B", "duration": "3-5 Years", "description": "Master IPC/BNS, CrPC/BNSS, CPC, Constitutional Law, Evidence Act, and moot courts.", "key_skills": ["Constitutional Law", "Moot Courts", "Legal Research"]},
            {"stage": "Stage 2: Bar Enrollment & AIBE", "title": "Licensure & Chamber Junior", "duration": "1st-2nd Year Practice", "description": "Enroll in State Bar Council, pass AIBE, and join a practicing senior advocate's chamber.", "key_skills": ["AIBE Exam", "Court Filings", "Bail Applications"]},
            {"stage": "Stage 3: Independent Practice", "title": "Trial & Appellate Litigation", "duration": "3-5 Years", "description": "Argue independent cases in District Courts, High Courts, and commercial tribunals (NCLT).", "key_skills": ["Cross-Examination", "Drafting Writs", "Client Management"]},
            {"stage": "Stage 4: Senior Advocate", "title": "Designated Senior Counsel", "duration": "Ongoing", "description": "Designation by High Court / Supreme Court as Senior Advocate; lead landmark litigations.", "key_skills": ["Constitutional Litigation", "Senior Counsel", "Arbitration"]}
        ],
        "future_opportunities": ["Designated Senior Advocate", "Judge (District Court / High Court)", "Arbitrator & Mediator", "Law Firm Managing Partner"],
        "related_professions": ["Judge/Judicial Services", "Corporate Lawyer", "Legal Advisor", "Public Prosecutor"],
        "courses": [
            {"course_title": "Constitutional Law of India", "provider": "NPTEL / National Law School (NLSIU)", "url": "https://nptel.ac.in"},
            {"course_title": "Contract Law: From Trust to Promise to Contract", "provider": "Harvard / edX", "url": "https://pll.harvard.edu"}
        ]
    },
    {
        "title": "Judge/Judicial Services",
        "category": "Law",
        "sector": "Government",
        "work_type": "Non-Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": True,
        "official_website": "https://sci.gov.in",
        "starting_salary": "₹12 - ₹18 LPA",
        "experienced_salary": "₹24 - ₹36 LPA",
        "average_salary": "₹14 - ₹26 LPA",
        "description": "Presides over court proceedings, evaluates legal evidence, ensures procedural fairness, and pronounces binding judicial rulings, decrees, and sentences in civil and criminal matters.",
        "responsibilities": [
            "Adjudicate civil suits, property disputes, contracts, and criminal prosecutions",
            "Rule on admissibility of evidence, witness testimonies, and procedural motions",
            "Draft well-reasoned judicial judgments citing legal statutory enactments and precedents",
            "Maintain courtroom decorum, judicial neutrality, and protect fundamental rights",
            "Supervise administrative court registry staff and process case backlogs"
        ],
        "educational_qualifications": [
            "LL.B degree (3-Year or 5-Year Integrated) from a BCI-recognized university",
            "Enrolled as an Advocate with a State Bar Council",
            "Qualified the State Judicial Services Examination (PCS-J / MPSC Judicial)"
        ],
        "required_skills": ["Judicial Impartiality & Integrity", "Civil & Criminal Procedure (CPC/BNSS)", "In-depth Evidence Analysis", "Judicial Judgment Writing", "Patience & Restraint", "Constitutional Adjudication"],
        "relevant_subjects": ["Constitutional Law", "Criminal Law", "Civil Procedure Code", "Law of Evidence", "Jurisprudence"],
        "exams": [
            {"name": "State Judicial Services Exam (Civil Judge Junior Division - CJJD / PCS-J)", "conducting_body": "State High Courts & State Public Service Commissions", "level": "State", "official_url": "https://mpsc.gov.in"},
            {"name": "Higher Judicial Services (District Judge Entry)", "conducting_body": "State High Courts (requires 7 years bar practice)", "level": "State", "official_url": "https://bombayhighcourt.nic.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "Degree in Law (LL.B). For Junior Division: Fresh law graduates or advocates (typically 21-35 years). For District Judge: Minimum 7 years continuous active bar practice and 35-45 years.",
            "age_limit": "21 - 35 years for Civil Judge Junior Division (varies slightly by state).",
            "relaxations": "OBC/SC/ST candidates receive standard 3 to 5 years age relaxations in state judicial exams.",
            "physical_standards": "Standard medical fitness; certified sound mind and good moral character.",
            "nationality": "Citizen of India.",
            "official_note": "Examination consists of Preliminary Objective Exam, Mains Written Descriptive Law Papers, and a rigorous Viva-Voce Interview."
        },
        "advantages": [
            "Supreme constitutional authority, prestige, and judicial independence",
            "Comprehensive government perquisites (official bungalow, vehicle, security, pension)",
            "Direct contribution toward upholding constitutional rule of law and dispensing justice"
        ],
        "challenges": [
            "Extreme scrutiny of personal life, conduct, and strict restrictions on social mingling",
            "Substantial case backlogs and pressure to resolve long-standing pending dockets",
            "Frequent transfers across district courts and subdivisions every 3 years"
        ],
        "roadmap": [
            {"stage": "Stage 1: Law Graduation", "title": "LL.B Academic Mastery", "duration": "3-5 Years", "description": "Master core procedural codes (CPC, CrPC/BNSS), substantive laws, and local state laws.", "key_skills": ["CPC & CrPC", "Indian Evidence Act", "Contract Law"]},
            {"stage": "Stage 2: Judicial Exam Preparation", "title": "State PCS-J Exam", "duration": "1-2 Years", "description": "Intensive preparation of Preliminary GS/Law papers, Mains essay drafting, and Mock interviews.", "key_skills": ["Judgment Writing", "Answer Framing", "Local Land Laws"]},
            {"stage": "Stage 3: Judicial Academy Training", "title": "Probationary Training", "duration": "1 Year", "description": "Complete institutional induction at State Judicial Academy followed by court attachment.", "key_skills": ["Court Procedures", "Trial Conduct", "Ethics"]},
            {"stage": "Stage 4: Judicial Bench Progression", "title": "Civil Judge to High Court", "duration": "Career Lifespan", "description": "Promotions: Civil Judge Jr Div -> Senior Division -> Chief Judicial Magistrate -> District Judge -> High Court.", "key_skills": ["Appellate Review", "High Court Elevation", "Constitutional Law"]}
        ],
        "future_opportunities": ["Principal District and Sessions Judge", "High Court Judge", "Supreme Court of India Judge", "Chairman of National Law Tribunals"],
        "related_professions": ["Advocate/Lawyer", "Corporate Lawyer", "Public Prosecutor", "Legal Advisor"],
        "courses": [
            {"course_title": "Judicial Process and Judgment Writing", "provider": "National Judicial Academy / SWAYAM", "url": "https://swayam.gov.in"},
            {"course_title": "Constitutional and Administrative Law", "provider": "NPTEL / WBNUJS", "url": "https://nptel.ac.in"}
        ]
    },
    {
        "title": "Corporate Lawyer",
        "category": "Law",
        "sector": "Private",
        "work_type": "Non-Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "Very High",
        "is_government": False,
        "official_website": "https://barcouncilofindia.org",
        "starting_salary": "₹8 - ₹18 LPA",
        "experienced_salary": "₹25 - ₹70+ LPA",
        "average_salary": "₹14 - ₹35 LPA",
        "description": "Advises corporations on mergers and acquisitions (M&A), private equity financing, cross-border commercial transactions, securities regulations, and corporate compliance.",
        "responsibilities": [
            "Draft, negotiate, and review complex commercial contracts, shareholder agreements, and NDAs",
            "Conduct legal due diligence for corporate acquisitions, venture funding, and IPO listings",
            "Advise boards on Companies Act 2013, SEBI regulations, and competition law (CCI)",
            "Structure intellectual property licensing, technology transfers, and cross-border agreements",
            "Coordinate with corporate regulators (Registrar of Companies, RBI, SEBI, NCLT)"
        ],
        "educational_qualifications": [
            "5-Year Integrated B.A. LL.B / B.B.A. LL.B (preferably from premier NLUs)",
            "3-Year LL.B following undergraduate commerce or business degree",
            "Optional: Master of Laws (LL.M) in Corporate Law or Company Secretary (CS)"
        ],
        "required_skills": ["Mergers & Acquisitions (M&A)", "Corporate Contract Drafting", "Companies Act & SEBI Regulations", "Legal Due Diligence", "Commercial Negotiation", "Private Equity Deal Structuring"],
        "relevant_subjects": ["Company Law", "Contract Law", "Securities Regulation", "Economics", "Business Studies"],
        "exams": [
            {"name": "CLAT UG / PG", "conducting_body": "Consortium of NLUs", "level": "National", "official_url": "https://consortiumofnlus.ac.in"},
            {"name": "All India Bar Examination (AIBE)", "conducting_body": "Bar Council of India", "level": "National", "official_url": "https://allindiabarexamination.com"},
            {"name": "ICSI Company Secretary (Executive/Professional)", "conducting_body": "Institute of Company Secretaries of India", "level": "National", "official_url": "https://www.icsi.edu"}
        ],
        "eligibility_criteria": {
            "min_qualification": "Graduation in Law (LL.B / B.A. LL.B) from a recognized university.",
            "age_limit": "No age restriction in corporate law firms or MNC in-house teams.",
            "relaxations": "Not applicable in private sector law firms; merit and internship performance govern hiring.",
            "physical_standards": "Standard corporate office stamina.",
            "nationality": "Open to all nationalities.",
            "official_note": "Tier-1 Indian law firms (Shardul Amarchand Mangaldas, Cyril Amarchand Mangaldas, AZB & Partners, Khaitan & Co, Trilegal) recruit heavily through campus placements at top NLUs."
        },
        "advantages": [
            "Among the highest starting campus placement salaries in professional disciplines",
            "Fast-paced exposure to multi-billion dollar transactions, tech unicorns, and global deals",
            "Lucrative international career pathways in London, Singapore, Dubai, and New York"
        ],
        "challenges": [
            "Demanding work hours (70-80 hours per week during intense M&A deal closings)",
            "High-stakes pressure with zero tolerance for contractual drafting omissions",
            "Less direct courtroom advocacy; work is predominantly desk-bound and negotiation-focused"
        ],
        "roadmap": [
            {"stage": "Stage 1: Corporate Law Academics", "title": "Corporate Law Foundations", "duration": "Law School Years 1-3", "description": "Excel in Contract Law, Company Law, Competition Law, and corporate moots.", "key_skills": ["Contract Law", "Companies Act", "Legal Drafting"]},
            {"stage": "Stage 2: Firm Internships", "title": "Tier-1 Law Firm Internships", "duration": "Law School Years 4-5", "description": "Intern with M&A, banking, and capital markets teams; secure a Pre-Placement Offer (PPO).", "key_skills": ["Due Diligence", "Drafting Term Sheets", "SEBI Regulations"]},
            {"stage": "Stage 3: Corporate Associate", "title": "Associate in Tier-1 Firm", "duration": "1-4 Years Practice", "description": "Run transaction due diligence, review financing documents, and coordinate deal closings.", "key_skills": ["M&A Execution", "Shareholder Agreements", "Deal Closings"]},
            {"stage": "Stage 4: Partner / General Counsel", "title": "Law Firm Partner or In-House GC", "duration": "Ongoing", "description": "Become an equity partner in a major firm or General Counsel (Head of Legal) at an MNC.", "key_skills": ["Client Origination", "Strategic Legal Counsel", "Board Advisory"]}
        ],
        "future_opportunities": ["Partner at Tier-1 Law Firm", "General Counsel (Chief Legal Officer)", "Venture Capital Legal Director", "Corporate Arbitrator"],
        "related_professions": ["Advocate/Lawyer", "Legal Advisor", "Investment Banker", "Chartered Accountant (CA)"],
        "courses": [
            {"course_title": "Corporate Law and Governance", "provider": "NPTEL / IIT Kharagpur", "url": "https://nptel.ac.in"},
            {"course_title": "Mergers and Acquisitions: Legal and Financial Aspects", "provider": "University of Illinois / Coursera", "url": "https://www.coursera.org"}
        ]
    },
    {
        "title": "Legal Advisor",
        "category": "Law",
        "sector": "Both",
        "work_type": "Non-Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": True,
        "official_website": "https://lawmin.gov.in",
        "starting_salary": "₹6 - ₹12 LPA",
        "experienced_salary": "₹18 - ₹42 LPA",
        "average_salary": "₹10 - ₹22 LPA",
        "description": "Provides internal counsel to organizations, government departments, and banks on regulatory adherence, contract negotiations, intellectual property, and litigation risk mitigation.",
        "responsibilities": [
            "Review commercial vendor agreements, service level contracts, and employment guidelines",
            "Monitor legislative and regulatory changes affecting enterprise operations",
            "Liaise with external litigation counsels to manage court disputes and legal proceedings",
            "Conduct internal legal audits and oversee corporate compliance with labor and environmental laws",
            "Advise executives on risk containment, intellectual property filings, and dispute settlements"
        ],
        "educational_qualifications": [
            "LL.B (3-Year or 5-Year) from a BCI-recognized university",
            "Enrolled as an Advocate with a State Bar Council",
            "Optional: Specialization in IPR, Cyber Law, or Banking Law"
        ],
        "required_skills": ["Regulatory Compliance", "Commercial Contract Review", "Risk Assessment & Mitigation", "Labor & Employment Law", "Intellectual Property Rights (IPR)", "Dispute Resolution"],
        "relevant_subjects": ["Constitutional Law", "Administrative Law", "Contract Law", "Labor Laws", "Business Communication"],
        "exams": [
            {"name": "IBPS Specialist Officer (Law Officer - Scale I)", "conducting_body": "IBPS", "level": "National", "official_url": "https://ibps.in"},
            {"name": "SEBI Grade A (Legal Stream)", "conducting_body": "Securities and Exchange Board of India", "level": "National", "official_url": "https://sebi.gov.in"},
            {"name": "PSU Law Officer Exams (ONGC, IOCL, BHEL)", "conducting_body": "Respective PSUs / CLAT PG", "level": "National", "official_url": "https://consortiumofnlus.ac.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "Bachelor's Degree in Law (LL.B) with minimum 55-60% marks and advocate enrollment.",
            "age_limit": "20-30 years for IBPS Law Officer & SEBI Grade A; open in corporate private sectors.",
            "relaxations": "OBC +3 years, SC/ST +5 years in banking and government legal cadre.",
            "physical_standards": "Standard corporate office fitness.",
            "nationality": "Citizen of India for public sector banks and central government advisor cadres.",
            "official_note": "Central government ministries recruit through the Indian Legal Service (Ministry of Law and Justice)."
        },
        "advantages": [
            "Predictable, structured working hours compared to litigation chambers",
            "Diverse opportunities across public sector banks, tech firms, PSUs, and MNCs",
            "Strong job stability with balanced executive-level corporate perks"
        ],
        "challenges": [
            "Constrained authority; advisors propose legal solutions, but business teams take final commercial calls",
            "Wide variety of routine regulatory filings and compliance paperwork",
            "Managing complex coordination between external trial advocates and corporate executives"
        ],
        "roadmap": [
            {"stage": "Stage 1: Law Graduation", "title": "Comprehensive LL.B Degree", "duration": "3-5 Years", "description": "Focus on contract drafting, labor laws, IPR, and corporate compliance regulations.", "key_skills": ["Contract Law", "Labor Codes", "Statutory Compliance"]},
            {"stage": "Stage 2: Banking / PSU Exam or In-House Entry", "title": "Law Officer Entry", "duration": "1st-2nd Year", "description": "Crack IBPS Law Officer, SEBI Legal, or join an MNC corporate legal department.", "key_skills": ["Banking Regulations", "Contract Drafting", "SARFAESI Act"]},
            {"stage": "Stage 3: Senior Legal Counsel", "title": "In-House Regulatory Head", "duration": "3-5 Years", "description": "Manage dispute pipelines, vendor contracts, regulatory audits, and consumer forum cases.", "key_skills": ["Risk Audits", "Litigation Strategy", "IPR Filing"]},
            {"stage": "Stage 4: Chief Legal Officer", "title": "General Counsel / VP Legal", "duration": "Ongoing", "description": "Head global corporate legal teams, report directly to CEO, and shape enterprise governance.", "key_skills": ["Enterprise Governance", "Board Advisory", "Cross-Border Law"]}
        ],
        "future_opportunities": ["Chief Legal Officer", "Bank General Manager (Legal)", "Executive Director (SEBI)", "Government Legal Advisor (Ministry of Law)"],
        "related_professions": ["Advocate/Lawyer", "Corporate Lawyer", "Public Prosecutor", "Business Manager"],
        "courses": [
            {"course_title": "Intellectual Property Rights and Competition Law", "provider": "NPTEL / IIT Kharagpur", "url": "https://nptel.ac.in"},
            {"course_title": "Banking Law and Practice", "provider": "Indian Institute of Banking and Finance (IIBF)", "url": "https://www.iibf.org.in"}
        ]
    },
    {
        "title": "Public Prosecutor",
        "category": "Law",
        "sector": "Government",
        "work_type": "Non-Technical",
        "minimum_education": "Bachelor's Degree",
        "demand_level": "High",
        "is_government": True,
        "official_website": "https://mha.gov.in",
        "starting_salary": "₹7 - ₹14 LPA",
        "experienced_salary": "₹16 - ₹32 LPA",
        "average_salary": "₹10 - ₹20 LPA",
        "description": "Represents the State and the public interest in criminal trials, prosecuting accused offenders, presenting evidence, and seeking justice for victims of crime.",
        "responsibilities": [
            "Scrutinize police charge sheets and investigation reports before filing in court",
            "Examine prosecution witnesses and cross-examine defense witnesses during trials",
            "Argue bail applications, remand hearings, and evidentiary admissibility",
            "Deliver closing arguments to establish guilt beyond reasonable doubt under criminal statutes",
            "Advise police investigating officers on legal evidence collection protocols"
        ],
        "educational_qualifications": [
            "LL.B degree (3-Year or 5-Year) from a recognized university",
            "Enrollment as an Advocate with a State Bar Council",
            "Mandatory active bar practice experience (typically 3 to 7 years depending on entry grade)"
        ],
        "required_skills": ["Bharatiya Nyaya Sanhita (IPC) & BNSS (CrPC)", "Trial Advocacy & Cross-Examination", "Criminal Law & Forensic Evidence", "Oral Persuasion", "Integrity & Public Interest Dedication"],
        "relevant_subjects": ["Criminal Law", "Law of Evidence", "Criminology & Forensics", "Constitutional Law", "Human Rights"],
        "exams": [
            {"name": "Assistant Public Prosecutor (APP) / Assistant District Public Prosecutor Exam", "conducting_body": "State Public Service Commissions (e.g. MPSC / UPPSC)", "level": "State", "official_url": "https://mpsc.gov.in"},
            {"name": "CBI / NIA Public Prosecutor Recruitment", "conducting_body": "UPSC", "level": "National", "official_url": "https://upsc.gov.in"}
        ],
        "eligibility_criteria": {
            "min_qualification": "Degree in Law with minimum 3 years of active bar experience as practicing criminal advocate for APP; 7 years experience for Special Public Prosecutor.",
            "age_limit": "21 - 38 years for Assistant Public Prosecutor (varies by state).",
            "relaxations": "OBC +3 years, SC/ST +5 years as per state public service commission rules.",
            "physical_standards": "Standard fitness; certified clean moral character and background verification.",
            "nationality": "Citizen of India.",
            "official_note": "A Public Prosecutor is an officer of the court whose core objective is justice, not securing a conviction at any cost."
        },
        "advantages": [
            "High public honor representing the State and standing up for crime victims and society",
            "Permanent government gazetted appointment with steady salary and official protections",
            "Immense daily courtroom trial experience handling murder, fraud, and cybercrime cases"
        ],
        "challenges": [
            "Emotional exposure to gruesome crimes, domestic violence, and tragic victim stories",
            "Pressure from police investigations that may have evidentiary gaps or procedural errors",
            "High security awareness required when prosecuting organized crime and mafia syndicates"
        ],
        "roadmap": [
            {"stage": "Stage 1: Law Degree", "title": "Criminal Law Academics", "duration": "3-5 Years", "description": "Master criminal jurisprudence, procedural codes, Evidence Act, and forensic medicine.", "key_skills": ["BNS (IPC)", "BNSS (CrPC)", "Forensic Evidence"]},
            {"stage": "Stage 2: Criminal Bar Practice", "title": "Active Trial Practice", "duration": "3-5 Years Active Practice", "description": "Practice criminal law in District & Sessions courts; build requisite 3-year certificate of practice.", "key_skills": ["Bail Arguments", "Cross-Examination", "Trial Practice"]},
            {"stage": "Stage 3: APP Exam Qualification", "title": "State PSC / UPSC APP Exam", "duration": "1 Year Exam Cycle", "description": "Clear written law examination and viva-voce interview to secure appointment as APP.", "key_skills": ["Written Examination", "Interview", "State Appointment"]},
            {"stage": "Stage 4: Senior Prosecutor", "title": "District Public Prosecutor / CBI Prosecutor", "duration": "Career Lifespan", "description": "Handle high-profile CBI, NIA, and Sessions trials; rise to Directorate of Prosecution leadership.", "key_skills": ["CBI Prosecution", "Sessions Trials", "Appellate Appeals"]}
        ],
        "future_opportunities": ["District Public Prosecutor", "Special Public Prosecutor (CBI / NIA)", "Director of Prosecution (State)", "Elevation to Bench as District Judge"],
        "related_professions": ["Advocate/Lawyer", "Judge/Judicial Services", "Corporate Lawyer", "Police Sub-Inspector (PSI)"],
        "courses": [
            {"course_title": "Criminal Law in Motion", "provider": "NPTEL / National Law University", "url": "https://nptel.ac.in"},
            {"course_title": "Forensic Science and Criminal Justice", "provider": "University of Leicester / FutureLearn", "url": "https://www.futurelearn.com"}
        ]
    }
]

CAREERS_60 = CAREERS_1_TO_20 + CAREERS_21_TO_40 + CAREERS_41_TO_60

