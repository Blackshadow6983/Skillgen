from typing import List, Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field


class GithubConnectRequest(BaseModel):
    personal_access_token: Optional[str] = None
    code: Optional[str] = None


class HostingProviderConnectRequest(BaseModel):
    provider: str = "Vercel"  # Vercel, Netlify, Render
    access_token: str = Field(..., min_length=8)
    team_id: Optional[str] = None


class GithubRepoOut(BaseModel):
    id: int
    name: str
    full_name: str
    html_url: str
    description: Optional[str] = None
    default_branch: str = "main"
    language: Optional[str] = None
    private: bool = False
    detected_framework: str = "React / Vite"


class CreateDeploymentRequest(BaseModel):
    project_id: Optional[str] = None
    project_name: str = Field(..., min_length=2, max_length=150)
    repository_name: str = Field(..., min_length=1, max_length=200)
    branch: str = "main"
    framework: str = "React / Vite"
    provider: str = "Vercel"  # Vercel, Netlify, Render
    source_type: str = "github"  # github, files
    build_settings: Dict[str, Any] = {}


class DeploymentFileItem(BaseModel):
    file: str = Field(..., min_length=1, max_length=300)
    data: str  # base64 or utf-8 text
    encoding: str = "utf-8"  # utf-8 or base64


class DeployFilesRequest(BaseModel):
    project_id: Optional[str] = None
    project_name: str = Field(..., min_length=2, max_length=150)
    framework: str = "Static HTML / JavaScript"
    provider: str = "Vercel"
    build_settings: Dict[str, Any] = {}
    files: List[DeploymentFileItem] = Field(..., min_length=1, max_length=100)


class DeploymentLogOut(BaseModel):
    id: str
    log_text: str
    timestamp: datetime


class DeploymentOut(BaseModel):
    id: str
    project_id: Optional[str] = None
    project_name: str
    repository_name: str
    branch: str
    framework: str
    provider: str
    source_type: str = "github"
    provider_deployment_id: Optional[str] = None
    provider_inspector_url: Optional[str] = None
    status: str
    live_url: Optional[str] = None
    error_message: Optional[str] = None
    build_settings: Dict[str, Any]
    created_at: datetime
    updated_at: datetime
    logs: List[DeploymentLogOut] = []

    class Config:
        from_attributes = True
