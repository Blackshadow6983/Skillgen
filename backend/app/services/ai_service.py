import json
import os
import re
from typing import List, Dict, Any, Optional
import httpx
from app.core.config import settings


def _deterministic_quiz_fallback(
    content_text: str,
    topic: str,
    difficulty: str = "Beginner",
    num_questions: int = 4,
) -> List[Dict[str, Any]]:
    """
    Deterministic offline fallback when no external AI API key is configured.
    Extracts key sentences/terms from provided course/chapter content.
    All generated questions enter `pending_review` state for instructor approval.
    """
    clean_topic = (topic or "Core Concepts").strip()
    sentences = [
        s.strip()
        for s in re.split(r"[.!?]\s+", content_text or "")
        if len(s.strip()) > 25
    ]
    sample_fact = sentences[0] if sentences else f"{clean_topic} is a foundational concept in this module."

    templates = [
        {
            "question_text": f"Which statement best describes {clean_topic}?",
            "question_type": "mcq",
            "options_json": [
                sample_fact[:110],
                f"{clean_topic} is only used for hardware manufacturing.",
                f"{clean_topic} cannot be applied in modern software systems.",
                "None of the above statements are relevant.",
            ],
            "correct_answer_json": 0,
            "explanation": f"Based on the chapter material: {sample_fact[:160]}",
            "difficulty": difficulty,
            "topic": clean_topic,
            "marks": 1.0,
        },
        {
            "question_text": f"True or False: Understanding {clean_topic} helps build practical problem-solving skills in this subject.",
            "question_type": "true_false",
            "options_json": ["True", "False"],
            "correct_answer_json": True,
            "explanation": f"{clean_topic} is a core learning objective of this chapter.",
            "difficulty": difficulty,
            "topic": clean_topic,
            "marks": 1.0,
        },
        {
            "question_text": f"Fill in the blank: The primary focus of this module is ______.",
            "question_type": "fill_blank",
            "options_json": [],
            "correct_answer_json": clean_topic,
            "explanation": f"The module covers {clean_topic} in detail.",
            "difficulty": difficulty,
            "topic": clean_topic,
            "marks": 1.0,
        },
        {
            "question_text": f"In 1-2 sentences, explain a practical use case of {clean_topic}.",
            "question_type": "short_answer",
            "options_json": [],
            "correct_answer_json": clean_topic,
            "explanation": f"Instructor/AI-assisted review checks whether your explanation clearly applies {clean_topic}.",
            "difficulty": difficulty,
            "topic": clean_topic,
            "marks": 2.0,
        },
    ]
    return templates[: max(1, min(num_questions, len(templates)))]


async def generate_quiz_questions_ai(
    content_text: str,
    topic: str,
    difficulty: str = "Beginner",
    num_questions: int = 4,
) -> Dict[str, Any]:
    """
    Configurable AI Quiz Question Generator:
    1. Gemini API (when AI_PROVIDER == 'gemini' and GEMINI_API_KEY is set)
    2. OpenAI-compatible API (when AI_PROVIDER == 'openai' and OPENAI_API_KEY is set)
    3. Deterministic fallback (always available when no API key is configured)
    """
    provider = (settings.AI_PROVIDER or "gemini").lower()
    prompt = (
        f"Generate {num_questions} educational quiz questions about '{topic}' at '{difficulty}' difficulty "
        f"from the following material:\n{content_text[:3000]}\n\n"
        "Return ONLY a JSON array of objects with keys: "
        "question_text, question_type (one of mcq, true_false, fill_blank, short_answer), "
        "options_json (array of strings for mcq/true_false, empty array otherwise), "
        "correct_answer_json (index int for mcq, bool for true_false, string for fill_blank/short_answer), "
        "explanation, difficulty, topic, marks (number)."
    )

    if provider == "gemini" and settings.GEMINI_API_KEY:
        try:
            url = (
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"gemini-2.0-flash:generateContent?key={settings.GEMINI_API_KEY}"
            )
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    url,
                    json={"contents": [{"parts": [{"text": prompt}]}]},
                )
                if resp.status_code == 200:
                    raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    match = re.search(r"\[.*\]", raw, re.DOTALL)
                    if match:
                        parsed = json.loads(match.group(0))
                        if isinstance(parsed, list) and parsed:
                            return {"provider_used": "gemini", "fallback": False, "questions": parsed}
        except Exception:
            pass

    if provider == "openai" and settings.OPENAI_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [{"role": "user", "content": prompt}],
                        "temperature": 0.4,
                    },
                )
                if resp.status_code == 200:
                    raw = resp.json()["choices"][0]["message"]["content"]
                    match = re.search(r"\[.*\]", raw, re.DOTALL)
                    if match:
                        parsed = json.loads(match.group(0))
                        if isinstance(parsed, list) and parsed:
                            return {"provider_used": "openai", "fallback": False, "questions": parsed}
        except Exception:
            pass

    # Graceful deterministic fallback
    questions = _deterministic_quiz_fallback(content_text, topic, difficulty, num_questions)
    return {"provider_used": "deterministic_fallback", "fallback": True, "questions": questions}


def evaluate_short_answer_assisted(student_answer: str, reference_answer: Any, max_marks: float) -> Dict[str, Any]:
    """
    Clearly labelled AI-assisted / keyword evaluation for subjective short-answer questions.
    """
    ans = (student_answer or "").strip().lower()
    if not ans or len(ans) < 5:
        return {
            "marks_awarded": 0.0,
            "is_correct": False,
            "feedback": "AI-assisted pre-check: Answer is too brief. Please elaborate on the key concept.",
        }
    ref = str(reference_answer or "").lower()
    ref_tokens = [t for t in re.findall(r"[a-z0-9]+", ref) if len(t) > 3]
    if not ref_tokens:
        awarded = round(max_marks * 0.8, 2)
        return {
            "marks_awarded": awarded,
            "is_correct": True,
            "feedback": "AI-assisted pre-check: Response recorded (pending instructor confirmation if applicable).",
        }
    hits = sum(1 for t in set(ref_tokens) if t in ans)
    ratio = hits / max(1, len(set(ref_tokens)))
    if ratio >= 0.4 or len(ans) >= 40:
        awarded = round(max_marks * min(1.0, max(0.6, ratio)), 2)
        return {
            "marks_awarded": awarded,
            "is_correct": True,
            "feedback": "AI-assisted evaluation: Key concepts addressed.",
        }
    return {
        "marks_awarded": round(max_marks * 0.25, 2),
        "is_correct": False,
        "feedback": "AI-assisted evaluation: Partially relevant, missing core terminology.",
    }


async def assist_project_step_ai(
    project_title: str,
    technologies: List[str],
    mode: str,
    question: str,
    code_snippet: str = "",
) -> Dict[str, Any]:
    """
    Socratic AI Project Assistant: guides students with explanations, task breakdowns,
    debugging hints, and architecture feedback rather than writing entire projects for them.
    """
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    tech_str = ", ".join(technologies or ["your chosen stack"])

    system_prompt = (
        f"You are a Socratic engineering mentor for the project '{project_title}' using {tech_str}. "
        f"Mode: {mode}. Guide the student step-by-step, explain WHY, break work into small tasks, "
        "and help them debug or improve their own code. NEVER dump a complete turnkey project."
    )
    user_msg = f"Student question: {question}\n" + (f"Code snippet:\n{code_snippet[:1500]}" if code_snippet else "")

    if gemini_key:
        try:
            async with httpx.AsyncClient(timeout=18.0) as client:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}"
                resp = await client.post(
                    url,
                    json={"contents": [{"parts": [{"text": f"{system_prompt}\n\n{user_msg}"}]}]},
                )
                if resp.status_code == 200:
                    text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    return {"provider_used": "gemini", "fallback": False, "guidance": text}
        except Exception:
            pass

    if openai_key:
        try:
            async with httpx.AsyncClient(timeout=18.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_msg},
                        ],
                    },
                )
                if resp.status_code == 200:
                    text = resp.json()["choices"][0]["message"]["content"]
                    return {"provider_used": "openai", "fallback": False, "guidance": text}
        except Exception:
            pass

    # Deterministic Socratic guidance fallback
    mode_guides = {
        "tasks": (
            f"Let's break '{project_title}' ({tech_str}) into 3 focused steps:\n"
            "1. Define your core data model and validate inputs first.\n"
            "2. Build one end-to-end vertical slice (UI form -> API -> DB) before adding extra features.\n"
            "3. Add error handling, edge-case tests, and a clear README.\n"
            "Which of these steps are you currently tackling?"
        ),
        "debug": (
            f"To debug your issue in '{project_title}':\n"
            "1. Check the exact line number and error type in your stack trace.\n"
            "2. Log or assert the input types right before the failing call.\n"
            "3. Isolate whether the bug is in data fetching, state update, or backend validation.\n"
            + ("I see you shared a snippet — double-check null/undefined guards and return types." if code_snippet else "Share the failing function and error message if you'd like targeted hints.")
        ),
        "review": (
            f"Code & Architecture Check for '{project_title}':\n"
            "- Keep business logic separate from UI/route handlers.\n"
            "- Validate external inputs at the boundary and avoid duplicating state.\n"
            "- Write at least one happy-path and one error-path test for each core flow."
        ),
        "architecture": (
            f"Recommended architecture for '{project_title}' using {tech_str}:\n"
            "- Presentation Layer: small focused components with loading/error states.\n"
            "- API/Service Layer: typed request/response contracts and centralized error handling.\n"
            "- Persistence Layer: indexed foreign keys and constraint checks."
        ),
    }
    guidance = mode_guides.get(
        mode,
        f"Guided explanation for '{project_title}' ({tech_str}): Start by clarifying the user flow for '{question[:80]}', map the inputs/outputs, and test each piece incrementally.",
    )
    return {"provider_used": "deterministic_fallback", "fallback": True, "guidance": guidance}


async def generate_cv_summary_ai(
    full_name: str,
    education: str,
    target_role: str,
    style: str,
    verified_skills: List[str],
    projects: List[str],
    experiences: List[str],
) -> Dict[str, Any]:
    """Generate a grounded professional CV summary without fabricating any credentials."""
    skills_str = ", ".join(verified_skills[:8]) or "foundational technical skills"
    proj_str = ", ".join(projects[:3])
    exp_str = ", ".join(experiences[:2])

    prompt = (
        f"Write a concise 3-sentence {style} CV summary for {full_name} targeting '{target_role or 'Entry-Level Role'}'. "
        f"Education: {education}. Verified skills: {skills_str}. Projects: {proj_str or 'None'}. "
        f"Experience: {exp_str or 'None'}. STRICT RULE: Do NOT invent any skills, degrees, or experience not listed."
    )

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    if gemini_key:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}"
                resp = await client.post(url, json={"contents": [{"parts": [{"text": prompt}]}]})
                if resp.status_code == 200:
                    text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                    return {"provider_used": "gemini", "fallback": False, "summary": text}
        except Exception:
            pass
    if openai_key:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={"model": "gpt-4o-mini", "messages": [{"role": "user", "content": prompt}]},
                )
                if resp.status_code == 200:
                    text = resp.json()["choices"][0]["message"]["content"].strip()
                    return {"provider_used": "openai", "fallback": False, "summary": text}
        except Exception:
            pass

    role_label = target_role or "Software & Technology"
    parts = [f"{style} candidate ({education or 'Learner'}) preparing for {role_label} roles with verified proficiency in {skills_str}."]
    if proj_str:
        parts.append(f"Demonstrated practical execution through projects including {proj_str}.")
    if exp_str:
        parts.append(f"Gained verified real-world exposure via {exp_str}.")
    return {"provider_used": "deterministic_fallback", "fallback": True, "summary": " ".join(parts)}


async def improve_cv_ai(
    target_role: str,
    summary: str,
    skills: List[str],
    projects: List[str],
    experiences: List[str],
) -> Dict[str, Any]:
    """Provide actionable, honest CV improvement suggestions without guaranteeing ATS pass rates."""
    suggestions: list[str] = []
    if not summary or len(summary.strip()) < 40:
        suggestions.append("Add a 2-3 sentence Professional Summary highlighting your core strengths and target role.")
    if len(skills) < 4:
        suggestions.append("Complete additional verified skill assessments or courses to expand your technical skills list.")
    if not projects:
        suggestions.append("Build and submit at least 1 practical project in Project Studio to demonstrate hands-on execution.")
    if not experiences:
        suggestions.append("Apply to a scoped Organization Micro-Internship to add verified work experience.")
    if target_role:
        suggestions.append(
            f"Tailor project bullet points for '{target_role}' using strong action verbs (Built, Designed, Automated, Tested) and measurable outcomes."
        )
    if not suggestions:
        suggestions.append("Your CV covers summary, verified skills, and practical evidence well. Quantify impact metrics where possible.")

    return {
        "provider_used": "deterministic_fallback",
        "target_role": target_role or "General",
        "suggestions": suggestions,
        "advisory_note": "Suggestions improve clarity and role alignment; ATS screening outcomes depend on employer criteria and cannot be guaranteed.",
    }
