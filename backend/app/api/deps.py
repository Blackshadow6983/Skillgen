from typing import Generator, Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/sign-in", auto_error=False)

def get_current_user(
    db: Session = Depends(get_db),
    token: Optional[str] = Depends(oauth2_scheme)
) -> User:
    """Dependency to retrieve authenticated user from JWT token."""
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    return user

def get_current_user_optional(
    db: Session = Depends(get_db),
    token: Optional[str] = Depends(oauth2_scheme)
) -> Optional[User]:
    """Dependency that returns authenticated user or None if unauthenticated."""
    if not token:
        return None
    payload = decode_access_token(token)
    if not payload:
        return None
    user_id = payload.get("sub")
    if not user_id:
        return None
    return db.query(User).filter(User.id == user_id, User.is_active == True).first()

def get_current_active_admin(
    current_user: User = Depends(get_current_user)
) -> User:
    """Dependency to ensure current user has administrator privileges."""
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrative privileges required to perform this action",
        )
    return current_user


def get_current_organization(
    current_user: User = Depends(get_current_user)
) -> User:
    """Dependency to ensure current user has organization role."""
    if current_user.role != "organization":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Organization account privileges required to perform this action",
        )
    return current_user


def get_current_institute(
    current_user: User = Depends(get_current_user)
) -> User:
    """Dependency to ensure current user has institute role."""
    if current_user.role != "institute":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Institute account privileges required to perform this action",
        )
    return current_user


def require_roles(*allowed_roles: str):
    """Reusable RBAC dependency factory restricting route access to specific roles."""
    from app.models.user import get_effective_roles
    def _role_checker(current_user: User = Depends(get_current_user)) -> User:
        user_roles = get_effective_roles(current_user)
        if not any(r in allowed_roles for r in user_roles):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access restricted to roles: {', '.join(allowed_roles)}",
            )
        return current_user
    return _role_checker


def get_approved_content_creator(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Ensure user holds approved Content Creator (CC) role and verified CreatorProfile."""
    from app.models.user import get_effective_roles
    from app.models.learning import CreatorProfile

    user_roles = get_effective_roles(current_user)
    creator = db.query(CreatorProfile).filter(CreatorProfile.user_id == current_user.id).first()
    if "content_creator" not in user_roles or not creator or not creator.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Approved Content Creator (CC) role required.",
        )
    return current_user, creator
