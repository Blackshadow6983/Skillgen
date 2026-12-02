import textwrap
from typing import Any


def _pdf_escape(text: str) -> str:
    # Normalize to latin-1 safe ASCII/punctuation for standard Type1 PDF fonts
    safe = (text or "").replace("\u2013", "-").replace("\u2014", "-").replace("\u2022", "*").replace("→", "->")
    safe = safe.encode("latin-1", "replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_cv_pdf(cv_data: dict[str, Any], font_family: str = "Helvetica") -> bytes:
    """
    Generate a clean, selectable-text ATS-friendly PDF 1.4 document from structured CV data.
    Skips empty sections automatically.
    """
    base_font = "Times-Roman" if font_family == "Times" else ("Courier" if font_family == "Courier" else "Helvetica")
    bold_font = "Times-Bold" if font_family == "Times" else ("Courier-Bold" if font_family == "Courier" else "Helvetica-Bold")

    lines: list[tuple[str, str, int]] = []  # (font_ref, text, size)
    personal = cv_data.get("personal") or {}
    name = personal.get("full_name") or "SkillGen Learner"
    lines.append(("F2", name, 16))

    contact_parts = [p for p in [personal.get("email"), personal.get("location"), personal.get("github_url"), personal.get("portfolio_url")] if p]
    if contact_parts:
        lines.append(("F1", " | ".join(contact_parts), 9))
    lines.append(("F1", "", 6))

    def add_section(title: str, body_lines: list[str]) -> None:
        cleaned = [b.strip() for b in body_lines if b and b.strip()]
        if not cleaned:
            return
        lines.append(("F2", title.upper(), 11))
        lines.append(("F1", "-" * 72, 8))
        for raw in cleaned:
            for wrapped in textwrap.wrap(raw, width=88) or [""]:
                lines.append(("F1", wrapped, 10))
        lines.append(("F1", "", 6))

    sections_cfg = cv_data.get("sections_config") or [
        {"key": "summary", "enabled": True},
        {"key": "objective", "enabled": True},
        {"key": "skills", "enabled": True},
        {"key": "experience", "enabled": True},
        {"key": "projects", "enabled": True},
        {"key": "education", "enabled": True},
        {"key": "certificates", "enabled": True},
        {"key": "achievements", "enabled": True},
    ]

    for sec in sections_cfg:
        if not sec.get("enabled", True):
            continue
        key = sec.get("key")
        if key == "summary" and cv_data.get("professional_summary"):
            add_section("Professional Summary", [cv_data["professional_summary"]])
        elif key == "objective" and cv_data.get("career_objective"):
            add_section("Career Objective", [cv_data["career_objective"]])
        elif key == "skills":
            tech = cv_data.get("technical_skills") or []
            soft = cv_data.get("soft_skills") or []
            skill_lines = []
            if tech:
                skill_lines.append("Technical Skills: " + ", ".join(tech))
            if soft:
                skill_lines.append("Soft Skills: " + ", ".join(soft))
            add_section("Skills", skill_lines)
        elif key == "experience":
            exp_lines = []
            for e in cv_data.get("work_experience") or []:
                badge = "[Verified]" if e.get("verified") else "[Declared]"
                exp_lines.append(f"{e.get('title')} - {e.get('organization')} {badge}")
                if e.get("summary"):
                    exp_lines.append(f"  {e['summary']}")
            add_section("Experience & Micro-Internships", exp_lines)
        elif key == "projects":
            proj_lines = []
            for p in cv_data.get("projects") or []:
                badge = "[Verified]" if p.get("verified") else "[Self-Declared]"
                tech = ", ".join(p.get("technologies") or [])
                proj_lines.append(f"{p.get('title')} ({tech}) {badge}")
                if p.get("description"):
                    proj_lines.append(f"  {p['description']}")
            add_section("Projects", proj_lines)
        elif key == "education":
            edu_lines = []
            for ed in cv_data.get("education") or []:
                edu_lines.append(f"{ed.get('level', '')} - {ed.get('institution', '')} ({ed.get('branch', '')})")
            add_section("Education", edu_lines)
        elif key == "certificates":
            cert_lines = [
                f"{c.get('title')} - {c.get('issuer', 'SkillGen')} (Code: {c.get('verification_code', 'N/A')})"
                for c in (cv_data.get("certificates") or [])
            ]
            add_section("Certificates", cert_lines)
        elif key == "achievements":
            add_section("Achievements & Languages", cv_data.get("achievements") or [])

    # Paginate into 792pt US Letter pages
    pages: list[list[str]] = []
    current_ops: list[str] = []
    y = 745
    for font_ref, text, size in lines:
        if y < 60:
            pages.append(current_ops)
            current_ops = []
            y = 745
        if text:
            current_ops.append(f"BT /{font_ref} {size} Tf 50 {y} Td ({_pdf_escape(text)}) Tj ET")
        y -= (size + 5)
    if current_ops or not pages:
        pages.append(current_ops)

    # Assemble PDF objects
    objects: list[bytes] = []
    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")

    page_obj_ids = []
    content_start_id = 5
    for idx in range(len(pages)):
        page_obj_ids.append(content_start_id + idx * 2)

    kids_str = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids_str}] /Count {len(pages)} >>\nendobj\n".encode("latin-1"))
    objects.append(f"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /{base_font} >>\nendobj\n".encode("latin-1"))
    objects.append(f"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /{bold_font} >>\nendobj\n".encode("latin-1"))

    for idx, ops in enumerate(pages):
        pid = content_start_id + idx * 2
        cid = pid + 1
        stream_bytes = ("\n".join(ops)).encode("latin-1")
        page_obj = (
            f"{pid} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {cid} 0 R >>\nendobj\n"
        ).encode("latin-1")
        content_obj = (
            f"{cid} 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("latin-1")
            + stream_bytes
            + b"\nendstream\nendobj\n"
        )
        objects.append(page_obj)
        objects.append(content_obj)

    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n".encode("latin-1"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    out.extend(f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1"))
    return bytes(out)
