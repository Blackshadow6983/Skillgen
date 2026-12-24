import PDFDocument from "pdfkit";

export interface CvPdfInput {
  personal?: {
    full_name?: string;
    email?: string;
    location?: string;
    github_url?: string;
    portfolio_url?: string;
  };
  sections_config?: Array<{ key: string; enabled?: boolean }>;
  professional_summary?: string;
  career_objective?: string;
  technical_skills?: string[];
  soft_skills?: string[];
  work_experience?: Array<{
    title?: string;
    organization?: string;
    verified?: boolean;
    summary?: string;
  }>;
  projects?: Array<{
    title?: string;
    technologies?: string[];
    verified?: boolean;
    description?: string;
  }>;
  education?: Array<{
    level?: string;
    institution?: string;
    branch?: string;
  }>;
  certificates?: Array<{
    title?: string;
    issuer?: string;
    verification_code?: string;
  }>;
  achievements?: string[];
}

export function buildCvPdf(
  cvData: CvPdfInput,
  fontFamily = "Helvetica"
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const baseFont =
      fontFamily === "Times"
        ? "Times-Roman"
        : fontFamily === "Courier"
          ? "Courier"
          : "Helvetica";
    const boldFont =
      fontFamily === "Times"
        ? "Times-Bold"
        : fontFamily === "Courier"
          ? "Courier-Bold"
          : "Helvetica-Bold";

    const doc = new PDFDocument({ size: "LETTER", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const personal = cvData.personal || {};
    const name = personal.full_name || "SkillGen Learner";
    doc.font(boldFont).fontSize(16).text(name);

    const contactParts = [
      personal.email,
      personal.location,
      personal.github_url,
      personal.portfolio_url,
    ].filter(Boolean);
    if (contactParts.length > 0) {
      doc.font(baseFont).fontSize(9).text(contactParts.join(" | "));
    }
    doc.moveDown(0.75);

    const addSection = (title: string, bodyLines: string[]) => {
      const cleaned = bodyLines.map((b) => (b || "").trim()).filter(Boolean);
      if (cleaned.length === 0) return;
      doc.font(boldFont).fontSize(11).text(title.toUpperCase());
      doc.font(baseFont).fontSize(8).text("-".repeat(72));
      doc.font(baseFont).fontSize(10);
      for (const line of cleaned) {
        doc.text(line);
      }
      doc.moveDown(0.6);
    };

    const sectionsCfg = cvData.sections_config || [
      { key: "summary", enabled: true },
      { key: "objective", enabled: true },
      { key: "skills", enabled: true },
      { key: "experience", enabled: true },
      { key: "projects", enabled: true },
      { key: "education", enabled: true },
      { key: "certificates", enabled: true },
      { key: "achievements", enabled: true },
    ];

    for (const sec of sectionsCfg) {
      if (sec.enabled === false) continue;
      const key = sec.key;
      if (key === "summary" && cvData.professional_summary) {
        addSection("Professional Summary", [cvData.professional_summary]);
      } else if (key === "objective" && cvData.career_objective) {
        addSection("Career Objective", [cvData.career_objective]);
      } else if (key === "skills") {
        const skillLines: string[] = [];
        if (cvData.technical_skills && cvData.technical_skills.length > 0) {
          skillLines.push(
            `Technical Skills: ${cvData.technical_skills.join(", ")}`
          );
        }
        if (cvData.soft_skills && cvData.soft_skills.length > 0) {
          skillLines.push(`Soft Skills: ${cvData.soft_skills.join(", ")}`);
        }
        addSection("Skills", skillLines);
      } else if (key === "experience") {
        const expLines: string[] = [];
        for (const e of cvData.work_experience || []) {
          const badge = e.verified ? "[Verified]" : "[Declared]";
          expLines.push(`${e.title || ""} - ${e.organization || ""} ${badge}`);
          if (e.summary) expLines.push(`  ${e.summary}`);
        }
        addSection("Experience & Micro-Internships", expLines);
      } else if (key === "projects") {
        const projLines: string[] = [];
        for (const p of cvData.projects || []) {
          const badge = p.verified ? "[Verified]" : "[Self-Declared]";
          const tech = (p.technologies || []).join(", ");
          projLines.push(`${p.title || ""} (${tech}) ${badge}`);
          if (p.description) projLines.push(`  ${p.description}`);
        }
        addSection("Projects", projLines);
      } else if (key === "education") {
        const eduLines = (cvData.education || []).map(
          (ed) =>
            `${ed.level || ""} - ${ed.institution || ""} (${ed.branch || ""})`
        );
        addSection("Education", eduLines);
      } else if (key === "certificates") {
        const certLines = (cvData.certificates || []).map(
          (c) =>
            `${c.title || ""} - ${c.issuer || "SkillGen"} (Code: ${c.verification_code || "N/A"})`
        );
        addSection("Certificates", certLines);
      } else if (key === "achievements") {
        addSection("Achievements & Languages", cvData.achievements || []);
      }
    }

    doc.end();
  });
}
