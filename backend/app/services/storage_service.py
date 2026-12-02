import os
import uuid
from typing import Dict, Any
import httpx
from fastapi import HTTPException, UploadFile
from app.core.config import settings

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt", ".md", ".zip"}
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
LOCAL_UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads")


async def upload_learning_file(file: UploadFile, folder: str = "materials") -> Dict[str, Any]:
    """
    Validates file extension and size, then uploads to Supabase Storage
    (when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are configured) or local uploads/ fallback.
    """
    filename = file.filename or "resource.bin"
    ext = os.path.splitext(filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    content = await file.read()
    size_bytes = len(content)
    if size_bytes == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if size_bytes > MAX_FILE_SIZE_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds maximum allowed size of 10 MB.")

    safe_name = f"{uuid.uuid4().hex}{ext}"
    object_path = f"{folder}/{safe_name}"

    if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY:
        try:
            bucket = settings.SUPABASE_STORAGE_BUCKET or "skillgen-materials"
            upload_url = f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/{bucket}/{object_path}"
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    upload_url,
                    headers={
                        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                        "Content-Type": file.content_type or "application/octet-stream",
                    },
                    content=content,
                )
                if resp.status_code in (200, 201):
                    public_url = f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/public/{bucket}/{object_path}"
                    return {
                        "storage": "supabase",
                        "file_url": public_url,
                        "file_name": filename,
                        "file_size_bytes": size_bytes,
                    }
        except Exception:
            pass

    # Local fallback in development
    target_dir = os.path.join(LOCAL_UPLOAD_DIR, folder)
    os.makedirs(target_dir, exist_ok=True)
    target_path = os.path.join(target_dir, safe_name)
    with open(target_path, "wb") as f:
        f.write(content)

    return {
        "storage": "local_fallback",
        "file_url": f"/api/v1/learning/files/{folder}/{safe_name}",
        "file_name": filename,
        "file_size_bytes": size_bytes,
    }
