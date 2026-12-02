from typing import List, Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel

class UserMiniProfile(BaseModel):
    id: str
    full_name: str
    avatar_url: Optional[str] = None
    role: str
    reputation_level: str
    reputation_points: int

class ChannelOut(BaseModel):
    id: str
    name: str
    channel_type: str
    description: Optional[str] = None
    is_private: bool

    class Config:
        from_attributes = True

class CommunityOut(BaseModel):
    id: str
    name: str
    slug: str
    description: str
    category: str
    logo_url: Optional[str] = None
    banner_url: Optional[str] = None
    member_count: int
    is_official: bool
    is_member: Optional[bool] = False
    channels: List[ChannelOut] = []

    class Config:
        from_attributes = True

class MessageCreate(BaseModel):
    channel_id: Optional[str] = None
    message_text: str = ""
    code_snippet: Optional[str] = None
    code_language: Optional[str] = None
    parent_id: Optional[str] = None

class MessageReaction(BaseModel):
    message_id: str
    reaction_emoji: str

class MessageOut(BaseModel):
    id: str
    channel_id: str
    user_id: str
    user_name: str
    user_avatar: Optional[str] = None
    user_reputation_level: str
    message_text: str
    code_snippet: Optional[str] = None
    code_language: Optional[str] = None
    reactions: Dict[str, List[str]] = {}
    is_pinned: bool
    created_at: datetime
    parent_id: Optional[str] = None

class ForumPostCreate(BaseModel):
    community_id: str
    title: str
    content: str
    category: str = "Question"
    tags: List[str] = []

class ForumCommentCreate(BaseModel):
    post_id: str
    content: str

class ForumCommentOut(BaseModel):
    id: str
    post_id: str
    user_id: str
    user_name: str
    user_avatar: Optional[str] = None
    user_reputation_level: str
    content: str
    upvotes: int
    is_best_answer: bool
    created_at: datetime

class ForumPostOut(BaseModel):
    id: str
    community_id: str
    user_id: str
    user_name: str
    user_avatar: Optional[str] = None
    user_reputation_level: str
    title: str
    content: str
    category: str
    tags: List[str]
    upvotes: int
    is_solved: bool
    best_answer_id: Optional[str] = None
    created_at: datetime
    comment_count: int = 0
    comments: List[ForumCommentOut] = []

class MentorProfileOut(BaseModel):
    id: str
    user_id: str
    full_name: str
    avatar_url: Optional[str] = None
    headline: str
    expertise: List[str]
    experience_years: int
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    available_slots: int
    is_verified: bool
    rating: str

class MentorshipRequestCreate(BaseModel):
    mentor_id: str
    topic: str
    message: str

class MentorshipRequestOut(BaseModel):
    id: str
    mentor_id: str
    mentor_name: str
    student_id: str
    student_name: str
    topic: str
    message: str
    status: str
    created_at: datetime
