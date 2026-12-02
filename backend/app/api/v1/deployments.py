from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.security import decrypt_field, encrypt_field
from app.models.deployment import Deployment, DeploymentLog, GithubAccount, HostingConnection
from app.models.user import User
from app.schemas.deployment import (
    CreateDeploymentRequest,
    DeployFilesRequest,
    DeploymentLogOut,
    DeploymentOut,
    GithubConnectRequest,
    GithubRepoOut,
    HostingProviderConnectRequest,
)
from app.services.deployment_providers import (
    create_vercel_deployment,
    delete_vercel_deployment,
    exchange_github_oauth_code,
    fetch_github_repo_detail,
    fetch_github_repos,
    fetch_github_user,
    get_vercel_deployment,
    get_vercel_deployment_events,
    map_vercel_state,
    sanitize_log_line,
    validate_uploaded_files,
    verify_vercel_token,
    verify_vercel_webhook_signature,
)

router = APIRouter()

RATE_LIMIT_MAX_DEPLOYMENTS = 5
RATE_LIMIT_WINDOW_MINUTES = 5


def _serialize_deployment(d: Deployment) -> DeploymentOut:
    return DeploymentOut(
        id=d.id,
        project_id=d.project_id,
        project_name=d.project_name,
        repository_name=d.repository_name,
        branch=d.branch,
        framework=d.framework,
        provider=d.provider,
        source_type=d.source_type or "github",
        provider_deployment_id=d.provider_deployment_id,
        provider_inspector_url=d.provider_inspector_url,
        status=d.status,
        live_url=d.live_url,
        error_message=d.error_message,
        build_settings=d.build_settings or {},
        created_at=d.created_at,
        updated_at=d.updated_at,
        logs=[
            DeploymentLogOut(id=l.id, log_text=l.log_text, timestamp=l.created_at)
            for l in sorted(d.logs, key=lambda x: x.created_at)
        ],
    )


def _enforce_rate_limit(db: Session, user_id: str) -> None:
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=RATE_LIMIT_WINDOW_MINUTES)
    recent_count = (
        db.query(Deployment)
        .filter(Deployment.user_id == user_id, Deployment.created_at >= cutoff)
        .count()
    )
    if recent_count >= RATE_LIMIT_MAX_DEPLOYMENTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Deployment rate limit exceeded ({RATE_LIMIT_MAX_DEPLOYMENTS} deployments per {RATE_LIMIT_WINDOW_MINUTES} minutes).",
        )


def _resolve_vercel_credentials(db: Session, user_id: str) -> Tuple[str, Optional[str]]:
    conn = (
        db.query(HostingConnection)
        .filter(HostingConnection.user_id == user_id, HostingConnection.provider == "Vercel")
        .first()
    )
    if conn:
        token = decrypt_field(conn.access_token_enc)
        if token:
            return token, conn.provider_team_id
    if settings.VERCEL_API_TOKEN and settings.VERCEL_API_TOKEN.strip():
        return settings.VERCEL_API_TOKEN.strip(), (settings.VERCEL_TEAM_ID or "").strip() or None
    raise HTTPException(
        status_code=400,
        detail="Vercel account is not connected. Please connect your Vercel Access Token in Hosting Settings (or configure VERCEL_API_TOKEN on the server).",
    )


def _sync_deployment_from_vercel(db: Session, d: Deployment, token: str, team_id: Optional[str]) -> Deployment:
    if not d.provider_deployment_id:
        return d

    v_data = get_vercel_deployment(token, team_id, d.provider_deployment_id)
    new_status = map_vercel_state(v_data.get("readyState") or v_data.get("status"))
    d.status = new_status

    url = v_data.get("url")
    if url and new_status == "Ready":
        d.live_url = url if url.startswith("https://") else f"https://{url}"

    if v_data.get("inspectorUrl"):
        d.provider_inspector_url = v_data["inspectorUrl"]

    if new_status == "Failed":
        err_msg = v_data.get("errorMessage") or v_data.get("errorCode") or "Build failed on Vercel."
        d.error_message = sanitize_log_line(str(err_msg))
    elif new_status == "Ready":
        d.error_message = None

    events = get_vercel_deployment_events(token, team_id, d.provider_deployment_id)
    if events:
        existing_texts = {l.log_text for l in d.logs}
        for line in events:
            if line not in existing_texts:
                db.add(DeploymentLog(deployment_id=d.id, log_text=line))
                existing_texts.add(line)

    db.commit()
    db.refresh(d)
    return d


@router.get("/status")
def get_deployment_integration_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Check GitHub and hosting provider connection status."""
    gh = db.query(GithubAccount).filter(GithubAccount.user_id == current_user.id).first()
    hosting_rows = db.query(HostingConnection).filter(HostingConnection.user_id == current_user.id).all()
    providers: Dict[str, Any] = {}
    for h in hosting_rows:
        providers[h.provider] = {
            "is_connected": True,
            "username": h.provider_username,
            "team_id": h.provider_team_id,
            "connected_at": h.connected_at,
        }

    return {
        "is_connected": gh is not None,
        "github_username": gh.github_username if gh else None,
        "avatar_url": gh.avatar_url if gh else None,
        "connected_at": gh.connected_at if gh else None,
        "github_oauth_configured": bool(settings.GITHUB_CLIENT_ID and settings.GITHUB_CLIENT_SECRET),
        "platform_vercel_configured": bool(settings.VERCEL_API_TOKEN),
        "providers": providers,
    }


@router.post("/github/connect")
def connect_github_account(
    data: GithubConnectRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Connect student's real GitHub account via Personal Access Token or OAuth code."""
    token = (data.personal_access_token or "").strip()
    if not token and data.code:
        token = exchange_github_oauth_code(data.code.strip())

    if not token:
        raise HTTPException(
            status_code=400,
            detail="A valid GitHub Personal Access Token or OAuth code is required.",
        )

    gh_user = fetch_github_user(token)
    username = gh_user.get("login")
    if not username:
        raise HTTPException(status_code=400, detail="Could not resolve GitHub username from token.")
    avatar = gh_user.get("avatar_url")

    encrypted_token = encrypt_field(token)
    account = db.query(GithubAccount).filter(GithubAccount.user_id == current_user.id).first()
    if not account:
        account = GithubAccount(
            user_id=current_user.id,
            github_username=username,
            avatar_url=avatar,
            access_token_enc=encrypted_token,
        )
        db.add(account)
    else:
        account.github_username = username
        account.avatar_url = avatar
        account.access_token_enc = encrypted_token

    db.commit()
    return {
        "status": "success",
        "message": f"Connected GitHub account @{username}",
        "github_username": username,
        "avatar_url": avatar,
    }


@router.post("/github/disconnect")
def disconnect_github(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    account = db.query(GithubAccount).filter(GithubAccount.user_id == current_user.id).first()
    if account:
        db.delete(account)
        db.commit()
    return {"status": "success", "message": "GitHub account disconnected."}


@router.get("/github/repos", response_model=List[GithubRepoOut])
def list_github_repositories(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch real repositories from the connected GitHub account."""
    account = db.query(GithubAccount).filter(GithubAccount.user_id == current_user.id).first()
    if not account:
        raise HTTPException(status_code=400, detail="GitHub account not connected yet.")

    token = decrypt_field(account.access_token_enc)
    if not token:
        raise HTTPException(status_code=401, detail="Stored GitHub token could not be decrypted. Please reconnect.")
    return fetch_github_repos(token)


@router.post("/providers/connect")
def connect_hosting_provider(
    data: HostingProviderConnectRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Verify and store encrypted hosting provider token (Vercel supported)."""
    if data.provider != "Vercel":
        raise HTTPException(
            status_code=400,
            detail=f"{data.provider} integration is not yet enabled. Currently supported real provider: Vercel.",
        )

    v_user = verify_vercel_token(data.access_token.strip())
    v_username = v_user.get("username") or v_user.get("email") or "vercel-user"
    enc = encrypt_field(data.access_token.strip())

    conn = (
        db.query(HostingConnection)
        .filter(HostingConnection.user_id == current_user.id, HostingConnection.provider == "Vercel")
        .first()
    )
    if not conn:
        conn = HostingConnection(
            user_id=current_user.id,
            provider="Vercel",
            provider_username=v_username,
            provider_team_id=(data.team_id or "").strip() or None,
            access_token_enc=enc,
        )
        db.add(conn)
    else:
        conn.provider_username = v_username
        conn.provider_team_id = (data.team_id or "").strip() or None
        conn.access_token_enc = enc

    db.commit()
    return {
        "status": "success",
        "provider": "Vercel",
        "username": v_username,
        "message": f"Connected Vercel account ({v_username}).",
    }


@router.post("/providers/disconnect")
def disconnect_hosting_provider(
    provider: str = "Vercel",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conn = (
        db.query(HostingConnection)
        .filter(HostingConnection.user_id == current_user.id, HostingConnection.provider == provider)
        .first()
    )
    if conn:
        db.delete(conn)
        db.commit()
    return {"status": "success", "message": f"{provider} account disconnected."}


@router.post("/deploy", response_model=DeploymentOut)
def trigger_deployment(
    data: CreateDeploymentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Submit a real GitHub-backed deployment to Vercel."""
    if data.provider != "Vercel":
        raise HTTPException(
            status_code=400,
            detail=f"{data.provider} is not configured yet. Please select Vercel for live deployment.",
        )

    _enforce_rate_limit(db, current_user.id)

    gh_account = db.query(GithubAccount).filter(GithubAccount.user_id == current_user.id).first()
    if not gh_account:
        raise HTTPException(status_code=400, detail="Connect your GitHub account before deploying a repository.")
    gh_token = decrypt_field(gh_account.access_token_enc)
    if not gh_token:
        raise HTTPException(status_code=401, detail="Stored GitHub token invalid. Please reconnect GitHub.")

    repo_detail = fetch_github_repo_detail(gh_token, data.repository_name)
    vercel_token, team_id = _resolve_vercel_credentials(db, current_user.id)

    git_source = {
        "type": "github",
        "repoId": repo_detail["id"],
        "ref": data.branch or repo_detail.get("default_branch") or "main",
    }

    v_resp = create_vercel_deployment(
        token=vercel_token,
        team_id=team_id,
        project_name=data.project_name,
        framework=data.framework,
        build_settings=data.build_settings,
        git_source=git_source,
    )

    mapped_status = map_vercel_state(v_resp.get("readyState") or v_resp.get("status"))
    v_url = v_resp.get("url")
    live_url = (v_url if v_url.startswith("https://") else f"https://{v_url}") if (v_url and mapped_status == "Ready") else None

    deployment = Deployment(
        user_id=current_user.id,
        project_id=data.project_id,
        project_name=data.project_name,
        repository_name=data.repository_name,
        branch=data.branch,
        framework=data.framework,
        provider="Vercel",
        source_type="github",
        provider_deployment_id=v_resp.get("id"),
        provider_project_id=v_resp.get("projectId"),
        provider_inspector_url=v_resp.get("inspectorUrl"),
        status=mapped_status,
        live_url=live_url,
        build_settings=data.build_settings or {},
    )
    db.add(deployment)
    db.flush()

    db.add(DeploymentLog(
        deployment_id=deployment.id,
        log_text=f"Submitted deployment {v_resp.get('id')} to Vercel for {data.repository_name}@{data.branch} (status: {mapped_status}).",
    ))
    db.commit()
    db.refresh(deployment)
    return _serialize_deployment(deployment)


@router.post("/deploy-files", response_model=DeploymentOut)
def trigger_file_deployment(
    data: DeployFilesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Submit validated student project files directly to Vercel's isolated build infrastructure."""
    if data.provider != "Vercel":
        raise HTTPException(
            status_code=400,
            detail=f"{data.provider} is not configured yet. Please select Vercel for live deployment.",
        )

    _enforce_rate_limit(db, current_user.id)
    file_dicts = [f.model_dump() for f in data.files]
    validate_uploaded_files(file_dicts)

    vercel_token, team_id = _resolve_vercel_credentials(db, current_user.id)
    v_resp = create_vercel_deployment(
        token=vercel_token,
        team_id=team_id,
        project_name=data.project_name,
        framework=data.framework,
        build_settings=data.build_settings,
        files=file_dicts,
    )

    mapped_status = map_vercel_state(v_resp.get("readyState") or v_resp.get("status"))
    v_url = v_resp.get("url")
    live_url = (v_url if v_url.startswith("https://") else f"https://{v_url}") if (v_url and mapped_status == "Ready") else None

    deployment = Deployment(
        user_id=current_user.id,
        project_id=data.project_id,
        project_name=data.project_name,
        repository_name=f"uploaded-files ({len(file_dicts)} files)",
        branch="upload",
        framework=data.framework,
        provider="Vercel",
        source_type="files",
        provider_deployment_id=v_resp.get("id"),
        provider_project_id=v_resp.get("projectId"),
        provider_inspector_url=v_resp.get("inspectorUrl"),
        status=mapped_status,
        live_url=live_url,
        build_settings=data.build_settings or {},
    )
    db.add(deployment)
    db.flush()
    db.add(DeploymentLog(
        deployment_id=deployment.id,
        log_text=f"Uploaded {len(file_dicts)} validated files to Vercel deployment {v_resp.get('id')} (status: {mapped_status}).",
    ))
    db.commit()
    db.refresh(deployment)
    return _serialize_deployment(deployment)


@router.get("/list", response_model=List[DeploymentOut])
def list_deployments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deployments = (
        db.query(Deployment)
        .options(selectinload(Deployment.logs))
        .filter(Deployment.user_id == current_user.id)
        .order_by(Deployment.created_at.desc())
        .all()
    )
    return [_serialize_deployment(d) for d in deployments]


@router.get("/{deployment_id}/sync", response_model=DeploymentOut)
def sync_deployment_status(
    deployment_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Poll real status & build logs from Vercel for an owned deployment."""
    d = (
        db.query(Deployment)
        .options(selectinload(Deployment.logs))
        .filter(Deployment.id == deployment_id, Deployment.user_id == current_user.id)
        .first()
    )
    if not d:
        raise HTTPException(status_code=404, detail="Deployment not found.")

    if d.provider == "Vercel" and d.provider_deployment_id:
        vercel_token, team_id = _resolve_vercel_credentials(db, current_user.id)
        d = _sync_deployment_from_vercel(db, d, vercel_token, team_id)

    return _serialize_deployment(d)


@router.post("/{deployment_id}/redeploy", response_model=DeploymentOut)
def redeploy_project(
    deployment_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Trigger a real redeployment on Vercel for an owned deployment."""
    orig = (
        db.query(Deployment)
        .filter(Deployment.id == deployment_id, Deployment.user_id == current_user.id)
        .first()
    )
    if not orig:
        raise HTTPException(status_code=404, detail="Deployment not found.")
    if orig.provider != "Vercel" or not orig.provider_deployment_id:
        raise HTTPException(status_code=400, detail="Only Vercel deployments with a provider deployment ID can be redeployed.")

    _enforce_rate_limit(db, current_user.id)
    vercel_token, team_id = _resolve_vercel_credentials(db, current_user.id)

    v_resp = create_vercel_deployment(
        token=vercel_token,
        team_id=team_id,
        project_name=orig.project_name,
        framework=orig.framework,
        build_settings=orig.build_settings or {},
        deployment_id_to_redeploy=orig.provider_deployment_id,
    )

    mapped_status = map_vercel_state(v_resp.get("readyState") or v_resp.get("status"))
    v_url = v_resp.get("url")
    live_url = (v_url if v_url.startswith("https://") else f"https://{v_url}") if (v_url and mapped_status == "Ready") else None

    new_dep = Deployment(
        user_id=current_user.id,
        project_id=orig.project_id,
        project_name=orig.project_name,
        repository_name=orig.repository_name,
        branch=orig.branch,
        framework=orig.framework,
        provider="Vercel",
        source_type=orig.source_type,
        provider_deployment_id=v_resp.get("id"),
        provider_project_id=v_resp.get("projectId"),
        provider_inspector_url=v_resp.get("inspectorUrl"),
        status=mapped_status,
        live_url=live_url,
        build_settings=orig.build_settings or {},
    )
    db.add(new_dep)
    db.flush()
    db.add(DeploymentLog(
        deployment_id=new_dep.id,
        log_text=f"Triggered redeployment {v_resp.get('id')} from {orig.provider_deployment_id} (status: {mapped_status}).",
    ))
    db.commit()
    db.refresh(new_dep)
    return _serialize_deployment(new_dep)


@router.delete("/{deployment_id}")
def delete_deployment(
    deployment_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete an owned deployment from Vercel (if connected) and local database."""
    d = (
        db.query(Deployment)
        .filter(Deployment.id == deployment_id, Deployment.user_id == current_user.id)
        .first()
    )
    if not d:
        raise HTTPException(status_code=404, detail="Deployment not found.")

    provider_msg = "Local deployment deleted."
    if d.provider == "Vercel" and d.provider_deployment_id:
        try:
            vercel_token, team_id = _resolve_vercel_credentials(db, current_user.id)
            ok, msg = delete_vercel_deployment(vercel_token, team_id, d.provider_deployment_id)
            provider_msg = msg if ok else f"Local deleted; provider note: {msg}"
        except HTTPException:
            pass

    db.delete(d)
    db.commit()
    return {"status": "success", "message": provider_msg}


@router.post("/webhooks/vercel")
async def vercel_deployment_webhook(
    request: Request,
    x_vercel_signature: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Receive signed Vercel deployment lifecycle webhooks."""
    raw_body = await request.body()
    if not verify_vercel_webhook_signature(raw_body, x_vercel_signature):
        raise HTTPException(status_code=401, detail="Invalid or unconfigured Vercel webhook signature.")

    payload = await request.json()
    event_type = payload.get("type", "")
    dep_data = (payload.get("payload") or {}).get("deployment") or {}
    provider_dep_id = dep_data.get("id")
    if not provider_dep_id:
        return {"received": True, "ignored": "no deployment id"}

    d = db.query(Deployment).filter(Deployment.provider_deployment_id == provider_dep_id).first()
    if not d:
        return {"received": True, "ignored": "unknown deployment"}

    if "succeeded" in event_type or "ready" in event_type:
        d.status = "Ready"
        url = dep_data.get("url")
        if url:
            d.live_url = url if url.startswith("https://") else f"https://{url}"
        d.error_message = None
    elif "error" in event_type:
        d.status = "Failed"
        d.error_message = sanitize_log_line(dep_data.get("errorMessage") or "Build failed on Vercel.")
    elif "canceled" in event_type:
        d.status = "Cancelled"
    elif "created" in event_type:
        d.status = "Building"

    db.add(DeploymentLog(deployment_id=d.id, log_text=f"Webhook event '{event_type}' -> status {d.status}."))
    db.commit()
    return {"received": True, "deployment_id": d.id, "status": d.status}
