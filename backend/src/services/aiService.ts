import { settings } from "../config/env.js";

function deterministicQuizFallback(
  contentText: string,
  topic: string,
  difficulty = "Beginner",
  numQuestions = 4
) {
  const cleanTopic = (topic || "Core Concepts").trim();
  const sentences = (contentText || "")
    .split(/[.!?]\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25);
  const sampleFact =
    sentences[0] || `${cleanTopic} is a foundational concept in this module.`;

  const templates = [
    {
      question_text: `Which statement best describes ${cleanTopic}?`,
      question_type: "mcq",
      options_json: [
        sampleFact.slice(0, 110),
        `${cleanTopic} is only used for hardware manufacturing.`,
        `${cleanTopic} cannot be applied in modern software systems.`,
        "None of the above statements are relevant.",
      ],
      correct_answer_json: 0,
      explanation: `Based on the chapter material: ${sampleFact.slice(0, 160)}`,
      difficulty,
      topic: cleanTopic,
      marks: 1.0,
    },
    {
      question_text: `True or False: Understanding ${cleanTopic} helps build practical problem-solving skills in this subject.`,
      question_type: "true_false",
      options_json: ["True", "False"],
      correct_answer_json: true,
      explanation: `${cleanTopic} is a core learning objective of this chapter.`,
      difficulty,
      topic: cleanTopic,
      marks: 1.0,
    },
    {
      question_text:
        "Fill in the blank: The primary focus of this module is ______.",
      question_type: "fill_blank",
      options_json: [],
      correct_answer_json: cleanTopic,
      explanation: `The module covers ${cleanTopic} in detail.`,
      difficulty,
      topic: cleanTopic,
      marks: 1.0,
    },
    {
      question_text: `In 1-2 sentences, explain a practical use case of ${cleanTopic}.`,
      question_type: "short_answer",
      options_json: [],
      correct_answer_json: cleanTopic,
      explanation: `Instructor/AI-assisted review checks whether your explanation clearly applies ${cleanTopic}.`,
      difficulty,
      topic: cleanTopic,
      marks: 2.0,
    },
  ];
  return templates.slice(0, Math.max(1, Math.min(numQuestions, templates.length)));
}

export async function generateQuizQuestionsAi(
  contentText: string,
  topic: string,
  difficulty = "Beginner",
  numQuestions = 4
) {
  const provider = settings.AI_PROVIDER;
  const prompt =
    `Generate ${numQuestions} educational quiz questions about '${topic}' at '${difficulty}' difficulty ` +
    `from the following material:\n${contentText.slice(0, 3000)}\n\n` +
    "Return ONLY a JSON array of objects with keys: " +
    "question_text, question_type (one of mcq, true_false, fill_blank, short_answer), " +
    "options_json (array of strings for mcq/true_false, empty array otherwise), " +
    "correct_answer_json (index int for mcq, bool for true_false, string for fill_blank/short_answer), " +
    "explanation, difficulty, topic, marks (number).";

  if (provider === "gemini" && settings.GEMINI_API_KEY) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${settings.GEMINI_API_KEY}`;
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.timeout(20_000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const raw = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const match = raw.match(/\[[\s\S]*\]/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return { provider_used: "gemini", fallback: false, questions: parsed };
          }
        }
      }
    } catch {
      // fallback
    }
  }

  if (provider === "openai" && settings.OPENAI_API_KEY) {
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${settings.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.4,
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const raw = json.choices?.[0]?.message?.content || "";
        const match = raw.match(/\[[\s\S]*\]/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return { provider_used: "openai", fallback: false, questions: parsed };
          }
        }
      }
    } catch {
      // fallback
    }
  }

  return {
    provider_used: "deterministic_fallback",
    fallback: true,
    questions: deterministicQuizFallback(contentText, topic, difficulty, numQuestions),
  };
}

export function evaluateShortAnswerAssisted(
  studentAnswer: string,
  referenceAnswer: unknown,
  maxMarks: number
) {
  const ans = (studentAnswer || "").trim().toLowerCase();
  if (!ans || ans.length < 5) {
    return {
      marks_awarded: 0.0,
      is_correct: false,
      feedback:
        "AI-assisted pre-check: Answer is too brief. Please elaborate on the key concept.",
    };
  }
  const ref = String(referenceAnswer || "").toLowerCase();
  const refTokens = (ref.match(/[a-z0-9]+/g) || []).filter((t) => t.length > 3);
  if (refTokens.length === 0) {
    return {
      marks_awarded: Math.round(maxMarks * 0.8 * 100) / 100,
      is_correct: true,
      feedback:
        "AI-assisted pre-check: Response recorded (pending instructor confirmation if applicable).",
    };
  }
  const uniq = [...new Set(refTokens)];
  const hits = uniq.filter((t) => ans.includes(t)).length;
  const ratio = hits / Math.max(1, uniq.length);
  if (ratio >= 0.4 || ans.length >= 40) {
    return {
      marks_awarded:
        Math.round(maxMarks * Math.min(1.0, Math.max(0.6, ratio)) * 100) / 100,
      is_correct: true,
      feedback: "AI-assisted evaluation: Key concepts addressed.",
    };
  }
  return {
    marks_awarded: Math.round(maxMarks * 0.25 * 100) / 100,
    is_correct: false,
    feedback:
      "AI-assisted evaluation: Partially relevant, missing core terminology.",
  };
}

export async function assistProjectStepAi(
  projectTitle: string,
  technologies: string[],
  mode: string,
  question: string,
  codeSnippet = ""
) {
  const techStr =
    technologies && technologies.length > 0
      ? technologies.join(", ")
      : "your chosen stack";

  const systemPrompt =
    `You are a Socratic engineering mentor for the project '${projectTitle}' using ${techStr}. ` +
    `Mode: ${mode}. Guide the student step-by-step, explain WHY, break work into small tasks, ` +
    `and help them debug or improve their own code. NEVER dump a complete turnkey project.`;
  const userMsg =
    `Student question: ${question}\n` +
    (codeSnippet ? `Code snippet:\n${codeSnippet.slice(0, 1500)}` : "");

  if (settings.GEMINI_API_KEY) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${settings.GEMINI_API_KEY}`;
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\n${userMsg}` }] }],
        }),
        signal: AbortSignal.timeout(18_000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return { provider_used: "gemini", fallback: false, guidance: text };
      }
    } catch {
      // fallback
    }
  }

  if (settings.OPENAI_API_KEY) {
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${settings.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMsg },
          ],
        }),
        signal: AbortSignal.timeout(18_000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const text = json.choices?.[0]?.message?.content;
        if (text) return { provider_used: "openai", fallback: false, guidance: text };
      }
    } catch {
      // fallback
    }
  }

  const modeGuides: Record<string, string> = {
    tasks:
      `Let's break '${projectTitle}' (${techStr}) into 3 focused steps:\n` +
      "1. Define your core data model and validate inputs first.\n" +
      "2. Build one end-to-end vertical slice (UI form -> API -> DB) before adding extra features.\n" +
      "3. Add error handling, edge-case tests, and a clear README.\n" +
      "Which of these steps are you currently tackling?",
    debug:
      `To debug your issue in '${projectTitle}':\n` +
      "1. Check the exact line number and error type in your stack trace.\n" +
      "2. Log or assert the input types right before the failing call.\n" +
      "3. Isolate whether the bug is in data fetching, state update, or backend validation.\n" +
      (codeSnippet
        ? "I see you shared a snippet — double-check null/undefined guards and return types."
        : "Share the failing function and error message if you'd like targeted hints."),
    review:
      `Code & Architecture Check for '${projectTitle}':\n` +
      "- Keep business logic separate from UI/route handlers.\n" +
      "- Validate external inputs at the boundary and avoid duplicating state.\n" +
      "- Write at least one happy-path and one error-path test for each core flow.",
    architecture:
      `Recommended architecture for '${projectTitle}' using ${techStr}:\n` +
      "- Presentation Layer: small focused components with loading/error states.\n" +
      "- API/Service Layer: typed request/response contracts and centralized error handling.\n" +
      "- Persistence Layer: indexed foreign keys and constraint checks.",
  };

  return {
    provider_used: "deterministic_fallback",
    fallback: true,
    guidance:
      modeGuides[mode] ||
      `Guided explanation for '${projectTitle}' (${techStr}): Start by clarifying the user flow for '${question.slice(0, 80)}', map the inputs/outputs, and test each piece incrementally.`,
  };
}

export async function generateCvSummaryAi(
  fullName: string,
  education: string,
  targetRole: string,
  style: string,
  verifiedSkills: string[],
  projects: string[],
  experiences: string[]
) {
  const skillsStr =
    verifiedSkills.slice(0, 8).join(", ") || "foundational technical skills";
  const projStr = projects.slice(0, 3).join(", ");
  const expStr = experiences.slice(0, 2).join(", ");

  const prompt =
    `Write a concise 3-sentence ${style} CV summary for ${fullName} targeting '${targetRole || "Entry-Level Role"}'. ` +
    `Education: ${education}. Verified skills: ${skillsStr}. Projects: ${projStr || "None"}. ` +
    `Experience: ${expStr || "None"}. STRICT RULE: Do NOT invent any skills, degrees, or experience not listed.`;

  if (settings.GEMINI_API_KEY) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${settings.GEMINI_API_KEY}`;
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.timeout(15_000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return { provider_used: "gemini", fallback: false, summary: text };
      }
    } catch {
      // fallback
    }
  }

  if (settings.OPENAI_API_KEY) {
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${settings.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) return { provider_used: "openai", fallback: false, summary: text };
      }
    } catch {
      // fallback
    }
  }

  const roleLabel = targetRole || "Software & Technology";
  const parts = [
    `${style} candidate (${education || "Learner"}) preparing for ${roleLabel} roles with verified proficiency in ${skillsStr}.`,
  ];
  if (projStr) {
    parts.push(
      `Demonstrated practical execution through projects including ${projStr}.`
    );
  }
  if (expStr) {
    parts.push(`Gained verified real-world exposure via ${expStr}.`);
  }
  return {
    provider_used: "deterministic_fallback",
    fallback: true,
    summary: parts.join(" "),
  };
}

export async function improveCvAi(
  targetRole: string,
  summary: string,
  skills: string[],
  projects: string[],
  experiences: string[]
) {
  const suggestions: string[] = [];
  if (!summary || summary.trim().length < 40) {
    suggestions.push(
      "Add a 2-3 sentence Professional Summary highlighting your core strengths and target role."
    );
  }
  if (skills.length < 4) {
    suggestions.push(
      "Complete additional verified skill assessments or courses to expand your technical skills list."
    );
  }
  if (projects.length === 0) {
    suggestions.push(
      "Build and submit at least 1 practical project in Project Studio to demonstrate hands-on execution."
    );
  }
  if (experiences.length === 0) {
    suggestions.push(
      "Apply to a scoped Organization Micro-Internship to add verified work experience."
    );
  }
  if (targetRole) {
    suggestions.push(
      `Tailor project bullet points for '${targetRole}' using strong action verbs (Built, Designed, Automated, Tested) and measurable outcomes.`
    );
  }
  if (suggestions.length === 0) {
    suggestions.push(
      "Your CV covers summary, verified skills, and practical evidence well. Quantify impact metrics where possible."
    );
  }

  return {
    provider_used: "deterministic_fallback",
    target_role: targetRole || "General",
    suggestions,
    advisory_note:
      "Suggestions improve clarity and role alignment; ATS screening outcomes depend on employer criteria and cannot be guaranteed.",
  };
}
