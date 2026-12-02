from typing import List, Optional, Literal
from pydantic import BaseModel, EmailStr, Field, model_validator


class SignUpRequest(BaseModel):
    # Role selection (public registration allows student, organization, or institute)
    role: Literal["student", "organization", "institute"] = "student"

    # Personal / Account Contact Info
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=100)
    phone_number: Optional[str] = Field(None, max_length=25)
    date_of_birth: Optional[str] = Field(None, max_length=20)
    address: Optional[str] = None

    # Student Educational Info
    current_education: Optional[str] = Field(
        None,
        description="Below 10th, 10th Pass, 11th / 12th, Diploma, Undergraduate, Postgraduate, PhD, Working Professional, Other",
    )
    institution_name: Optional[str] = None
    current_course_branch: Optional[str] = None
    current_year_semester: Optional[str] = None
    purposes: Optional[List[str]] = Field(default_factory=list)

    # Organization Registration Info
    company_name: Optional[str] = Field(None, max_length=200)
    industry: Optional[str] = Field(None, max_length=120)
    website: Optional[str] = Field(None, max_length=255)
    company_size: Optional[str] = Field(None, max_length=80)
    location: Optional[str] = Field(None, max_length=200)

    # Institute Registration Info
    institute_name: Optional[str] = Field(None, max_length=200)
    institute_type: Optional[str] = Field("College", max_length=100)
    accreditation: Optional[str] = Field(None, max_length=150)
    city_state: Optional[str] = Field(None, max_length=150)
    description: Optional[str] = None

    @model_validator(mode="after")
    def validate_role_fields(self):
        if self.role == "student" and not self.current_education:
            raise ValueError("current_education is required for student registration")
        if self.role == "organization" and not (self.company_name and self.company_name.strip()):
            raise ValueError("company_name is required for organization registration")
        if self.role == "institute" and not (self.institute_name and self.institute_name.strip()):
            raise ValueError("institute_name is required for institute registration")
        return self


class VerifyOtpRequest(BaseModel):
    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)


class ResendOtpRequest(BaseModel):
    email: EmailStr


class SignInRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=8, max_length=100)


class UserProfileOut(BaseModel):
    full_name: str
    phone_number: Optional[str] = None
    date_of_birth: Optional[str] = None
    address: Optional[str] = None
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    reputation_points: int = 10
    reputation_level: str = "Newcomer"

    class Config:
        from_attributes = True


class UserEducationOut(BaseModel):
    current_education: str
    institution_name: Optional[str] = None
    current_course_branch: Optional[str] = None
    current_year_semester: Optional[str] = None

    class Config:
        from_attributes = True


class OrganizationProfileOut(BaseModel):
    id: str
    company_name: str
    industry: Optional[str] = None
    website: Optional[str] = None
    company_size: Optional[str] = None
    description: Optional[str] = None
    contact_email: Optional[str] = None
    location: Optional[str] = None
    is_verified: bool = False
    verification_status: str = "pending"

    class Config:
        from_attributes = True


class InstituteProfileOut(BaseModel):
    id: str
    institute_name: str
    institute_type: str = "College"
    accreditation: Optional[str] = None
    website: Optional[str] = None
    city_state: Optional[str] = None
    description: Optional[str] = None
    is_verified: bool = False
    verification_status: str = "pending"

    class Config:
        from_attributes = True


class UserOut(BaseModel):
    id: str
    email: EmailStr
    is_verified: bool
    is_new_user: bool
    is_onboarded: bool
    primary_purpose: Optional[str] = None
    role: str
    roles: List[str] = []
    profile: Optional[UserProfileOut] = None
    education: Optional[UserEducationOut] = None
    organization: Optional[OrganizationProfileOut] = None
    institute: Optional[InstituteProfileOut] = None
    purposes: Optional[List[str]] = []

    class Config:
        from_attributes = True


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
