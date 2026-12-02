from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    hash_password, verify_password, generate_otp, hash_otp, verify_otp,
    create_access_token, encrypt_field, decrypt_field, mask_sensitive_data
)
from app.core.email import send_otp_email
from app.models.user import (
    User, UserProfile, UserEducation, UserPurpose, EmailVerification, PasswordResetToken, get_effective_roles
)
from app.models.organization import Organization, Institute
from app.schemas.auth import (
    SignUpRequest, VerifyOtpRequest, ResendOtpRequest, SignInRequest,
    ForgotPasswordRequest, ResetPasswordRequest, AuthResponse, UserOut,
    UserProfileOut, UserEducationOut, OrganizationProfileOut, InstituteProfileOut
)
from app.api.deps import get_current_user

router = APIRouter()

def build_user_out(user: User, mask_sensitive: bool = False) -> UserOut:
    """Helper to convert User model to UserOut schema with dynamic AES-256 decryption or masking."""
    profile_out = None
    if user.profile:
        phone = mask_sensitive_data(user.profile.phone_number, "phone") if mask_sensitive else decrypt_field(user.profile.phone_number)
        dob = mask_sensitive_data(user.profile.date_of_birth, "dob") if mask_sensitive else decrypt_field(user.profile.date_of_birth)
        addr = mask_sensitive_data(user.profile.address, "address") if mask_sensitive else decrypt_field(user.profile.address)

        profile_out = UserProfileOut(
            full_name=user.profile.full_name,
            phone_number=phone,
            date_of_birth=dob,
            address=addr,
            avatar_url=user.profile.avatar_url,
            bio=user.profile.bio,
            reputation_points=user.profile.reputation_points,
            reputation_level=user.profile.reputation_level,
        )
    
    education_out = None
    if user.education:
        education_out = UserEducationOut(
            current_education=user.education.current_education,
            institution_name=user.education.institution_name,
            current_course_branch=user.education.current_course_branch,
            current_year_semester=user.education.current_year_semester,
        )
    
    purposes_out = [p.purpose for p in user.purposes] if user.purposes else []

    org_out = OrganizationProfileOut.model_validate(user.organization) if user.organization else None
    inst_out = InstituteProfileOut.model_validate(user.institute) if user.institute else None

    return UserOut(
        id=user.id,
        email=user.email,
        is_verified=user.is_verified,
        is_new_user=user.is_new_user,
        is_onboarded=user.is_onboarded,
        primary_purpose=user.primary_purpose,
        role=user.role,
        roles=get_effective_roles(user),
        profile=profile_out,
        education=education_out,
        organization=org_out,
        institute=inst_out,
        purposes=purposes_out,
    )

@router.post("/sign-up", status_code=status.HTTP_201_CREATED)
async def sign_up(data: SignUpRequest, db: Session = Depends(get_db)):
    """
    Step 1 of Registration: Validates data, creates unverified user,
    generates 6-digit OTP, stores OTP hash, and sends verification email.
    """
    existing_user = db.query(User).filter(User.email == data.email.lower()).first()
    if existing_user and existing_user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists. Please sign in.",
        )

    # If an unverified user exists from an incomplete signup, reuse or recreate
    if existing_user and not existing_user.is_verified:
        db.delete(existing_user)
        db.commit()

    # Create new User with selected role
    is_student = data.role == "student"
    new_user = User(
        email=data.email.lower(),
        hashed_password=hash_password(data.password),
        is_verified=False,
        is_new_user=is_student,
        is_onboarded=not is_student,
        role=data.role,
    )
    db.add(new_user)
    db.flush()

    # Create Profile with AES-256-GCM encrypted PII
    new_profile = UserProfile(
        user_id=new_user.id,
        full_name=data.full_name,
        phone_number=encrypt_field(data.phone_number),
        date_of_birth=encrypt_field(data.date_of_birth),
        address=encrypt_field(data.address),
        avatar_url=f"https://api.dicebear.com/7.x/bottts/svg?seed={data.email}",
        reputation_points=10,
        reputation_level="Newcomer",
    )
    db.add(new_profile)

    if data.role == "student":
        new_education = UserEducation(
            user_id=new_user.id,
            current_education=data.current_education or "Undergraduate",
            institution_name=data.institution_name,
            current_course_branch=data.current_course_branch,
            current_year_semester=data.current_year_semester,
        )
        db.add(new_education)

        if data.purposes:
            for p in data.purposes:
                db.add(UserPurpose(user_id=new_user.id, purpose=p))
    elif data.role == "organization":
        db.add(Organization(
            user_id=new_user.id,
            company_name=data.company_name.strip(),
            industry=data.industry,
            website=data.website,
            company_size=data.company_size,
            location=data.location,
            description=data.description,
            contact_email=data.email.lower(),
            is_verified=False,
            verification_status="pending",
        ))
    elif data.role == "institute":
        db.add(Institute(
            user_id=new_user.id,
            institute_name=data.institute_name.strip(),
            institute_type=data.institute_type or "College",
            accreditation=data.accreditation,
            website=data.website,
            city_state=data.city_state,
            description=data.description,
            is_verified=False,
            verification_status="pending",
        ))

    # Generate 6-digit OTP
    otp = generate_otp()
    otp_hashed = hash_otp(otp)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)

    # Invalidate old verifications for this email
    db.query(EmailVerification).filter(
        EmailVerification.email == data.email.lower(),
        EmailVerification.is_used == False
    ).delete()

    verification_record = EmailVerification(
        email=data.email.lower(),
        otp_hash=otp_hashed,
        attempts=0,
        max_attempts=settings.MAX_OTP_ATTEMPTS,
        is_used=False,
        expires_at=expires_at,
    )
    db.add(verification_record)
    db.commit()

    # Send verification email via Resend
    email_sent, email_msg, meta = await send_otp_email(data.email.lower(), otp, data.full_name)

    return {
        "status": "success",
        "message": email_msg,
        "email": data.email.lower(),
        "expires_in_minutes": settings.OTP_EXPIRE_MINUTES,
        "email_sent": email_sent,
        "dev_otp": meta.get("otp") if meta.get("dev_mode") else None
    }


@router.post("/verify-otp", response_model=AuthResponse)
def verify_otp_endpoint(data: VerifyOtpRequest, db: Session = Depends(get_db)):
    """
    Step 2 of Registration: Verifies 6-digit OTP hash, checks expiry and attempts,
    marks email as verified, generates access token and returns authenticated session.
    """
    verification = db.query(EmailVerification).filter(
        EmailVerification.email == data.email.lower(),
        EmailVerification.is_used == False
    ).order_by(EmailVerification.created_at.desc()).first()

    if not verification:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active verification code found for this email. Please request a new code.",
        )

    # Check maximum attempts
    if verification.attempts >= verification.max_attempts:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum verification attempts exceeded. Please request a new OTP code.",
        )

    # Check expiration (5 minutes)
    now = datetime.now(timezone.utc)
    # Ensure timezone aware comparison
    expires_at = verification.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
        
    if now > expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired. Please request a new code.",
        )

    # Verify OTP against stored hash
    is_valid = verify_otp(data.otp, verification.otp_hash)
    if not is_valid:
        verification.attempts += 1
        db.commit()
        remaining = verification.max_attempts - verification.attempts
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid verification code. {remaining} attempt(s) remaining.",
        )

    # Mark OTP as used (single-use)
    verification.is_used = True

    # Mark User as verified
    user = db.query(User).filter(User.email == data.email.lower()).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )
    user.is_verified = True
    db.commit()
    db.refresh(user)

    # Issue JWT token
    token = create_access_token(user.id)
    return AuthResponse(
        access_token=token,
        token_type="bearer",
        user=build_user_out(user)
    )


@router.post("/resend-otp")
async def resend_otp(data: ResendOtpRequest, db: Session = Depends(get_db)):
    """
    Resends OTP with rate limiting and cooldown (30-60s).
    """
    user = db.query(User).filter(User.email == data.email.lower()).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No registration found for this email address.",
        )

    last_verification = db.query(EmailVerification).filter(
        EmailVerification.email == data.email.lower()
    ).order_by(EmailVerification.created_at.desc()).first()

    now = datetime.now(timezone.utc)
    if last_verification:
        created_at = last_verification.created_at
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        elapsed = (now - created_at).total_seconds()
        if elapsed < settings.OTP_RESEND_COOLDOWN_SECONDS:
            cooldown_remaining = int(settings.OTP_RESEND_COOLDOWN_SECONDS - elapsed)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {cooldown_remaining} seconds before requesting another verification code.",
            )

    # Invalidate previous unverified records
    db.query(EmailVerification).filter(
        EmailVerification.email == data.email.lower(),
        EmailVerification.is_used == False
    ).delete()

    otp = generate_otp()
    otp_hashed = hash_otp(otp)
    expires_at = now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)

    verification_record = EmailVerification(
        email=data.email.lower(),
        otp_hash=otp_hashed,
        attempts=0,
        max_attempts=settings.MAX_OTP_ATTEMPTS,
        is_used=False,
        expires_at=expires_at,
    )
    db.add(verification_record)
    db.commit()

    recipient_name = user.profile.full_name if user.profile else "Student"
    email_sent, email_msg, meta = await send_otp_email(data.email.lower(), otp, recipient_name)

    return {
        "status": "success",
        "message": email_msg,
        "cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
        "email_sent": email_sent,
        "dev_otp": meta.get("otp") if meta.get("dev_mode") else None
    }


@router.post("/sign-in", response_model=AuthResponse)
def sign_in(data: SignInRequest, db: Session = Depends(get_db)):
    """
    Sign in with email and password using Argon2 verification.
    """
    user = db.query(User).filter(User.email == data.email.lower()).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
        )

    if not verify_password(data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
        )

    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your email address has not been verified yet. Please complete verification.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Please contact support.",
        )

    token = create_access_token(user.id)
    return AuthResponse(
        access_token=token,
        token_type="bearer",
        user=build_user_out(user)
    )


@router.post("/forgot-password")
async def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """
    Sends a 6-digit password reset OTP to user email.
    """
    user = db.query(User).filter(User.email == data.email.lower()).first()
    if not user:
        # Don't leak email existence, return generic success
        return {"status": "success", "message": "If an account exists, a password reset code has been sent."}

    otp = generate_otp()
    otp_hashed = hash_otp(otp)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)

    db.query(PasswordResetToken).filter(
        PasswordResetToken.email == data.email.lower(),
        PasswordResetToken.is_used == False
    ).delete()

    reset_record = PasswordResetToken(
        email=data.email.lower(),
        token_hash=otp_hashed,
        expires_at=expires_at,
        is_used=False
    )
    db.add(reset_record)
    db.commit()

    recipient_name = user.profile.full_name if user.profile else "Student"
    email_sent, email_msg, meta = await send_otp_email(data.email.lower(), otp, recipient_name)

    return {
        "status": "success",
        "message": "If an account exists, a password reset code has been sent to your email.",
        "dev_otp": meta.get("otp") if meta.get("dev_mode") else None
    }


@router.post("/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    """
    Verifies reset OTP and updates user password with Argon2 hash.
    """
    reset_record = db.query(PasswordResetToken).filter(
        PasswordResetToken.email == data.email.lower(),
        PasswordResetToken.is_used == False
    ).order_by(PasswordResetToken.created_at.desc()).first()

    if not reset_record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active password reset request found. Please request a new one.",
        )

    now = datetime.now(timezone.utc)
    expires_at = reset_record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if now > expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset code has expired. Please request a new one.",
        )

    if not verify_otp(data.otp, reset_record.token_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reset verification code.",
        )

    user = db.query(User).filter(User.email == data.email.lower()).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    user.hashed_password = hash_password(data.new_password)
    reset_record.is_used = True
    db.commit()

    return {"status": "success", "message": "Password has been successfully updated. You may now sign in."}


@router.get("/me", response_model=UserOut)
def get_current_user_profile(current_user: User = Depends(get_current_user)):
    """
    Returns authenticated user's profile and credentials.
    """
    return build_user_out(current_user)
