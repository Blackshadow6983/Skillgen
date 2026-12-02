import hashlib
import hmac
import re
from typing import Any, Dict, List, Optional, Tuple
import httpx
from fastapi import HTTPException
from sqlalchemy import inspect

from app.core.config import settings


GITHUB_API_BASE = "https://api.github.com"
VERCEL_API_BASE = "https://api.vercel.com"

FORBIDDEN_EXTENSIONS = {".exe", ".dll", ".so", ".dylib", ".bat", ".cmd", ".ps1", ".sh", ".msi"}
SECRET_PATTERN = re.compile(
    r"(ghp_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}|Bearer\s+[A-Za-z0-9._\-]{10,}|VERCEL_[A-Z_]*=[A-Za-z0-9._\-]+)",
    re.IGNORECASE,
)


def sanitize_log_line(text: str) -> str:
    if not text:
        return ""
    return SECRET_PATTERN.sub("[REDACTED]", text)


def ensure_deployment_schema(engine) -> None:
    """Safely add new deployment columns to existing SQLite/PostgreSQL tables."""
    inspector = inspect(engine)
    if "deployments" not in inspector.get_table_names():
        return
    existing_cols = {c["name"] for c in inspector.get_columns("deployments")}
    additions = [
        ("project_id", "VARCHAR(36)"),
        ("source_type", "VARCHAR(30) DEFAULT 'github' NOT NULL"),
        ("provider_deployment_id", "VARCHAR(150)"),
        ("provider_project_id", "VARCHAR(150)"),
        ("provider_inspector_url", "VARCHAR(500)"),
        ("error_message", "TEXT"),
    ]
    with engine.begin() as conn:
        for col_name, col_type in additions:
            if col_name not in existing_cols:
                conn.exec_driver_sql(f"ALTER TABLE deployments ADD COLUMN {col_name} {col_type}")


def detect_framework(repo_name: str, language: Optional[str]) -> str:
    r = (repo_name or "").lower()
    if "next" in r:
        return "Next.js"
    if "vite" in r or "react" in r or language in ("TypeScript", "JavaScript"):
        return "React / Vite"
    if "vue" in r:
        return "Vue.js"
    if "python" in r or "fastapi" in r or language == "Python":
        return "FastAPI / Python"
    return "Static HTML / JavaScript"


def map_vercel_framework(framework: str) -> Optional[str]:
    fw = (framework or "").lower()
    if "next" in fw:
        return "nextjs"
    if "vite" in fw or "react" in fw:
        return "vite"
    if "vue" in fw:
        return "vue"
    return None


def map_vercel_state(ready_state: Optional[str]) -> str:
    state = (ready_state or "").upper()
    if state in ("QUEUED", "INITIALIZING"):
        return "Queued"
    if state == "BUILDING":
        return "Building"
    if state == "DEPLOYING":
        return "Deploying"
    if state == "READY":
        return "Ready"
    if state == "ERROR":
        return "Failed"
    if state == "CANCELED":
        return "Cancelled"
    return "Queued"


def validate_uploaded_files(files: List[Dict[str, Any]]) -> None:
    total_bytes = 0
    for item in files:
        path = (item.get("file") or "").replace("\\", "/").strip()
        if not path or path.startswith("/") or ".." in path.split("/"):
            raise HTTPException(status_code=400, detail=f"Invalid file path: {path}")
        lower = path.lower()
        for ext in FORBIDDEN_EXTENSIONS:
            if lower.endswith(ext):
                raise HTTPException(status_code=400, detail=f"Unsupported or unsafe file type: {path}")
        data_str = item.get("data") or ""
        total_bytes += len(data_str.encode("utf-8", errors="ignore"))
        if total_bytes > 10 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="Uploaded files exceed 10 MB limit.")


# ---------------------------------------------------------------------------
# GitHub Real API Helpers
# ---------------------------------------------------------------------------

def exchange_github_oauth_code(code: str) -> str:
    if not settings.GITHUB_CLIENT_ID or not settings.GITHUB_CLIENT_SECRET:
        raise HTTPException(
            status_code=400,
            detail="GitHub OAuth is not configured on the server (missing GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET). Use a GitHub Personal Access Token instead.",
        )
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(
                "https://github.com/login/oauth/access_token",
                headers={"Accept": "application/json"},
                json={
                    "client_id": settings.GITHUB_CLIENT_ID,
                    "client_secret": settings.GITHUB_CLIENT_SECRET,
                    "code": code,
                    "redirect_uri": settings.GITHUB_REDIRECT_URI,
                },
            )
        data = resp.json()
        if resp.status_code != 200 or not data.get("access_token"):
            raise HTTPException(status_code=400, detail=data.get("error_description") or "Failed to exchange GitHub OAuth code.")
        return data["access_token"]
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"GitHub OAuth request failed: {exc}")


def fetch_github_user(token: str) -> Dict[str, Any]:
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(
                f"{GITHUB_API_BASE}/user",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Unable to reach GitHub API: {exc}")

    if resp.status_code == 401:
        raise HTTPException(status_code=401, detail="Invalid or expired GitHub access token.")
    if resp.status_code >= 400:
        raise HTTPException(status_code=400, detail=f"GitHub API error ({resp.status_code}): {resp.text[:200]}")
    return resp.json()


def fetch_github_repos(token: str) -> List[Dict[str, Any]]:
    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.get(
                f"{GITHUB_API_BASE}/user/repos",
                params={"sort": "updated", "per_page": 50, "affiliation": "owner,collaborator"},
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Unable to reach GitHub API: {exc}")

    if resp.status_code == 401:
        raise HTTPException(status_code=401, detail="GitHub token expired or revoked. Please reconnect GitHub.")
    if resp.status_code >= 400:
        raise HTTPException(status_code=400, detail=f"Failed to list GitHub repositories ({resp.status_code}).")

    repos = []
    for r in resp.json():
        repos.append({
            "id": r["id"],
            "name": r["name"],
            "full_name": r["full_name"],
            "html_url": r["html_url"],
            "description": r.get("description") or "",
            "default_branch": r.get("default_branch") or "main",
            "language": r.get("language"),
            "private": bool(r.get("private", False)),
            "detected_framework": detect_framework(r["name"], r.get("language")),
        })
    return repos


def fetch_github_repo_detail(token: str, full_name: str) -> Dict[str, Any]:
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(
                f"{GITHUB_API_BASE}/repos/{full_name}",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Unable to verify GitHub repository: {exc}")

    if resp.status_code == 404:
        raise HTTPException(status_code=404, detail=f"GitHub repository '{full_name}' not found or access denied.")
    if resp.status_code >= 400:
        raise HTTPException(status_code=400, detail=f"GitHub repository check failed ({resp.status_code}).")
    return resp.json()


# ---------------------------------------------------------------------------
# Vercel Real API Helpers
# ---------------------------------------------------------------------------

def _vercel_params(team_id: Optional[str]) -> Dict[str, str]:
    tid = (team_id or settings.VERCEL_TEAM_ID or "").strip()
    return {"teamId": tid} if tid else {}


def verify_vercel_token(token: str) -> Dict[str, Any]:
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(
                f"{VERCEL_API_BASE}/v2/user",
                headers={"Authorization": f"Bearer {token}"},
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Unable to reach Vercel API: {exc}")

    if resp.status_code in (401, 403):
        raise HTTPException(status_code=401, detail="Invalid or expired Vercel Access Token.")
    if resp.status_code >= 400:
        raise HTTPException(status_code=400, detail=f"Vercel token verification failed ({resp.status_code}).")
    return resp.json().get("user") or resp.json()


def create_vercel_deployment(
    token: str,
    team_id: Optional[str],
    project_name: str,
    framework: str,
    build_settings: Dict[str, Any],
    git_source: Optional[Dict[str, Any]] = None,
    files: Optional[List[Dict[str, Any]]] = None,
    deployment_id_to_redeploy: Optional[str] = None,
) -> Dict[str, Any]:
    sanitized_name = re.sub(r"[^a-z0-9-]", "-", project_name.lower().strip()).strip("-")[:60] or "skillgen-app"
    payload: Dict[str, Any] = {
        "name": sanitized_name,
        "target": "production",
    }

    if deployment_id_to_redeploy:
        payload["deploymentId"] = deployment_id_to_redeploy
    elif files is not None:
        payload["files"] = files
        ps: Dict[str, Any] = {}
        fw_slug = map_vercel_framework(framework)
        if fw_slug:
            ps["framework"] = fw_slug
        if build_settings.get("build_command"):
            ps["buildCommand"] = build_settings["build_command"]
        if build_settings.get("output_dir") or build_settings.get("output_directory"):
            ps["outputDirectory"] = build_settings.get("output_dir") or build_settings.get("output_directory")
        if build_settings.get("install_command"):
            ps["installCommand"] = build_settings["install_command"]
        if ps:
            payload["projectSettings"] = ps
    elif git_source is not None:
        payload["gitSource"] = git_source
        ps = {}
        fw_slug = map_vercel_framework(framework)
        if fw_slug:
            ps["framework"] = fw_slug
        if build_settings.get("build_command"):
            ps["buildCommand"] = build_settings["build_command"]
        if build_settings.get("output_dir") or build_settings.get("output_directory"):
            ps["outputDirectory"] = build_settings.get("output_dir") or build_settings.get("output_directory")
        if build_settings.get("install_command"):
            ps["installCommand"] = build_settings["install_command"]
        if ps:
            payload["projectSettings"] = ps
    else:
        raise HTTPException(status_code=400, detail="Either gitSource or files is required for Vercel deployment.")

    try:
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(
                f"{VERCEL_API_BASE}/v13/deployments",
                params=_vercel_params(team_id),
                headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                json=payload,
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Failed to contact Vercel deployment API: {exc}")

    data = resp.json() if resp.content else {}
    if resp.status_code >= 400:
        err_msg = (data.get("error") or {}).get("message") or resp.text[:300]
        raise HTTPException(status_code=400, detail=f"Vercel deployment rejected: {sanitize_log_line(err_msg)}")
    return data


def get_vercel_deployment(token: str, team_id: Optional[str], provider_deployment_id: str) -> Dict[str, Any]:
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(
                f"{VERCEL_API_BASE}/v13/deployments/{provider_deployment_id}",
                params=_vercel_params(team_id),
                headers={"Authorization": f"Bearer {token}"},
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Unable to query Vercel deployment status: {exc}")

    if resp.status_code >= 400:
        raise HTTPException(status_code=400, detail=f"Vercel status fetch failed ({resp.status_code}).")
    return resp.json()


def get_vercel_deployment_events(token: str, team_id: Optional[str], provider_deployment_id: str) -> List[str]:
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(
                f"{VERCEL_API_BASE}/v3/deployments/{provider_deployment_id}/events",
                params={**_vercel_params(team_id), "limit": "50"},
                headers={"Authorization": f"Bearer {token}"},
            )
        if resp.status_code >= 400:
            return []
        events = resp.json()
        if not isinstance(events, list):
            return []
        lines: List[str] = []
        for ev in events:
            payload = ev.get("payload") or {}
            text = payload.get("text") or ev.get("text") or ""
            if text:
                lines.append(sanitize_log_line(str(text)))
        return lines[-40:]
    except Exception:
        return []


def delete_vercel_deployment(token: str, team_id: Optional[str], provider_deployment_id: str) -> Tuple[bool, str]:
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.delete(
                f"{VERCEL_API_BASE}/v13/deployments/{provider_deployment_id}",
                params=_vercel_params(team_id),
                headers={"Authorization": f"Bearer {token}"},
            )
        if resp.status_code in (200, 204, 404):
            return True, "Deleted from Vercel."
        return False, f"Vercel returned {resp.status_code}"
    except httpx.RequestError as exc:
        return False, str(exc)


def verify_vercel_webhook_signature(raw_body: bytes, signature_header: Optional[str]) -> bool:
    secret = (settings.VERCEL_WEBHOOK_SECRET or "").strip()
    if not secret:
        return False
    if not signature_header:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha1).hexdigest()
    return hmac.compare_digest(expected, signature_header.strip())
