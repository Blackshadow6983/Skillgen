from typing import List, Optional, Dict
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.user import User
from app.models.community import (
    Community, CommunityMember, CommunityChannel, CommunityMessage,
    CommunityPost, CommunityComment, MentorshipProfile, MentorshipRequest
)
from app.schemas.community import (
    CommunityOut, ChannelOut, MessageCreate, MessageOut, MessageReaction,
    ForumPostCreate, ForumPostOut, ForumCommentCreate, ForumCommentOut,
    MentorProfileOut, MentorshipRequestCreate, MentorshipRequestOut
)
from app.api.deps import get_current_user, get_current_user_optional

router = APIRouter()

def build_community_out(c: Community, is_member: bool) -> CommunityOut:
    return CommunityOut(
        id=c.id,
        name=c.name,
        slug=c.slug,
        description=c.description,
        category=c.category,
        logo_url=c.logo_url,
        banner_url=c.banner_url,
        member_count=c.member_count,
        is_official=c.is_official,
        is_member=is_member,
        channels=[
            ChannelOut(
                id=ch.id,
                name=ch.name,
                channel_type=ch.channel_type,
                description=ch.description,
                is_private=ch.is_private
            )
            for ch in c.channels
        ]
    )

@router.get("/list", response_model=List[CommunityOut])
def list_communities(
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """List student communities with membership status and channel metadata."""
    query = db.query(Community)
    if category:
        query = query.filter(Community.category == category)
    communities = query.all()

    user_membership_ids = set()
    if current_user:
        memberships = db.query(CommunityMember.community_id).filter(
            CommunityMember.user_id == current_user.id
        ).all()
        user_membership_ids = {m[0] for m in memberships}

    return [build_community_out(c, c.id in user_membership_ids) for c in communities]

@router.post("/{community_id}/join")
def toggle_community_join(
    community_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Join or leave a community."""
    community = db.query(Community).filter(Community.id == community_id).first()
    if not community:
        raise HTTPException(status_code=404, detail="Community not found.")

    member = db.query(CommunityMember).filter(
        CommunityMember.community_id == community_id,
        CommunityMember.user_id == current_user.id
    ).first()

    if member:
        db.delete(member)
        community.member_count = max(0, community.member_count - 1)
        db.commit()
        return {"joined": False, "member_count": community.member_count}
    else:
        new_member = CommunityMember(
            community_id=community_id,
            user_id=current_user.id,
            role="Member"
        )
        db.add(new_member)
        community.member_count += 1
        # Award 5 reputation points for joining a community
        if current_user.profile:
            current_user.profile.reputation_points += 5
        db.commit()
        return {"joined": True, "member_count": community.member_count}

@router.get("/channels/{channel_id}/messages", response_model=List[MessageOut])
def get_channel_messages(
    channel_id: str,
    limit: int = 50,
    db: Session = Depends(get_db)
):
    """Retrieve chat history for a community channel."""
    messages = db.query(CommunityMessage).filter(
        CommunityMessage.channel_id == channel_id
    ).order_by(CommunityMessage.created_at.asc()).limit(limit).all()

    out = []
    for m in messages:
        sender_name = m.user.profile.full_name if (m.user and m.user.profile) else "Student"
        avatar = m.user.profile.avatar_url if (m.user and m.user.profile) else None
        rep_lvl = m.user.profile.reputation_level if (m.user and m.user.profile) else "Newcomer"
        out.append(MessageOut(
            id=m.id,
            channel_id=m.channel_id,
            user_id=m.user_id,
            user_name=sender_name,
            user_avatar=avatar,
            user_reputation_level=rep_lvl,
            message_text=m.message_text,
            code_snippet=m.code_snippet,
            code_language=m.code_language,
            reactions=m.reactions or {},
            is_pinned=m.is_pinned,
            created_at=m.created_at,
            parent_id=m.parent_id
        ))
    return out

@router.post("/channels/{channel_id}/messages", response_model=MessageOut)
def send_channel_message(
    channel_id: str,
    data: MessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Post message into community channel with code snippet support."""
    channel = db.query(CommunityChannel).filter(CommunityChannel.id == channel_id).first()
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found.")
    if data.channel_id and data.channel_id != channel_id:
        raise HTTPException(status_code=400, detail="Selected channel does not match request.")

    membership = db.query(CommunityMember).filter(
        CommunityMember.community_id == channel.community_id,
        CommunityMember.user_id == current_user.id,
    ).first()
    if not membership:
        raise HTTPException(
            status_code=403,
            detail="You must join this community before sending messages.",
        )

    cleaned_text = (data.message_text or "").strip()
    cleaned_code = (data.code_snippet or "").strip() or None
    if not cleaned_text and not cleaned_code:
        raise HTTPException(status_code=400, detail="Please enter a message.")

    msg = CommunityMessage(
        channel_id=channel_id,
        user_id=current_user.id,
        message_text=cleaned_text,
        code_snippet=cleaned_code,
        code_language=data.code_language,
        parent_id=data.parent_id,
        reactions={}
    )
    db.add(msg)
    # Increment reputation for active chatting
    if current_user.profile:
        current_user.profile.reputation_points += 2
        if current_user.profile.reputation_points > 50 and current_user.profile.reputation_level == "Newcomer":
            current_user.profile.reputation_level = "Active Member"
    db.commit()
    db.refresh(msg)

    sender_name = current_user.profile.full_name if current_user.profile else "Student"
    avatar = current_user.profile.avatar_url if current_user.profile else None
    rep_lvl = current_user.profile.reputation_level if current_user.profile else "Newcomer"

    return MessageOut(
        id=msg.id,
        channel_id=msg.channel_id,
        user_id=msg.user_id,
        user_name=sender_name,
        user_avatar=avatar,
        user_reputation_level=rep_lvl,
        message_text=msg.message_text,
        code_snippet=msg.code_snippet,
        code_language=msg.code_language,
        reactions={},
        is_pinned=False,
        created_at=msg.created_at,
        parent_id=msg.parent_id
    )

@router.post("/messages/react")
def react_to_message(
    data: MessageReaction,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Add or toggle reaction emoji on a message."""
    msg = db.query(CommunityMessage).filter(CommunityMessage.id == data.message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found.")

    reactions = dict(msg.reactions or {})
    emoji = data.reaction_emoji
    user_list = reactions.get(emoji, [])

    if current_user.id in user_list:
        user_list.remove(current_user.id)
        if not user_list:
            reactions.pop(emoji, None)
        else:
            reactions[emoji] = user_list
    else:
        user_list.append(current_user.id)
        reactions[emoji] = user_list

    msg.reactions = reactions
    db.commit()
    return {"status": "success", "reactions": msg.reactions}

# --- Discussion Forum Endpoints ---

@router.get("/{community_id}/posts", response_model=List[ForumPostOut])
def list_forum_posts(community_id: str, db: Session = Depends(get_db)):
    """List discussion forum questions and posts for a community."""
    posts = db.query(CommunityPost).filter(
        CommunityPost.community_id == community_id
    ).order_by(CommunityPost.created_at.desc()).all()

    out = []
    for p in posts:
        user_name = p.user.profile.full_name if (p.user and p.user.profile) else "Student"
        avatar = p.user.profile.avatar_url if (p.user and p.user.profile) else None
        rep = p.user.profile.reputation_level if (p.user and p.user.profile) else "Newcomer"
        out.append(ForumPostOut(
            id=p.id,
            community_id=p.community_id,
            user_id=p.user_id,
            user_name=user_name,
            user_avatar=avatar,
            user_reputation_level=rep,
            title=p.title,
            content=p.content,
            category=p.category,
            tags=p.tags or [],
            upvotes=p.upvotes,
            is_solved=p.is_solved,
            best_answer_id=p.best_answer_id,
            created_at=p.created_at,
            comment_count=len(p.comments)
        ))
    return out

@router.post("/posts", response_model=ForumPostOut)
def create_forum_post(
    data: ForumPostCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Create a new discussion question or forum thread."""
    post = CommunityPost(
        community_id=data.community_id,
        user_id=current_user.id,
        title=data.title,
        content=data.content,
        category=data.category,
        tags=data.tags or [],
        upvotes=1
    )
    db.add(post)
    if current_user.profile:
        current_user.profile.reputation_points += 5
    db.commit()
    db.refresh(post)

    user_name = current_user.profile.full_name if current_user.profile else "Student"
    avatar = current_user.profile.avatar_url if current_user.profile else None
    rep = current_user.profile.reputation_level if current_user.profile else "Newcomer"

    return ForumPostOut(
        id=post.id,
        community_id=post.community_id,
        user_id=post.user_id,
        user_name=user_name,
        user_avatar=avatar,
        user_reputation_level=rep,
        title=post.title,
        content=post.content,
        category=post.category,
        tags=post.tags or [],
        upvotes=post.upvotes,
        is_solved=post.is_solved,
        created_at=post.created_at,
        comment_count=0
    )

@router.get("/posts/{post_id}", response_model=ForumPostOut)
def get_forum_post_detail(post_id: str, db: Session = Depends(get_db)):
    """Get discussion post detail with all answers and comments."""
    p = db.query(CommunityPost).filter(CommunityPost.id == post_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Post not found.")

    user_name = p.user.profile.full_name if (p.user and p.user.profile) else "Student"
    avatar = p.user.profile.avatar_url if (p.user and p.user.profile) else None
    rep = p.user.profile.reputation_level if (p.user and p.user.profile) else "Newcomer"

    comments_out = []
    for c in p.comments:
        c_name = c.user.profile.full_name if (c.user and c.user.profile) else "Student"
        c_avatar = c.user.profile.avatar_url if (c.user and c.user.profile) else None
        c_rep = c.user.profile.reputation_level if (c.user and c.user.profile) else "Newcomer"
        comments_out.append(ForumCommentOut(
            id=c.id,
            post_id=c.post_id,
            user_id=c.user_id,
            user_name=c_name,
            user_avatar=c_avatar,
            user_reputation_level=c_rep,
            content=c.content,
            upvotes=c.upvotes,
            is_best_answer=c.is_best_answer,
            created_at=c.created_at
        ))

    return ForumPostOut(
        id=p.id,
        community_id=p.community_id,
        user_id=p.user_id,
        user_name=user_name,
        user_avatar=avatar,
        user_reputation_level=rep,
        title=p.title,
        content=p.content,
        category=p.category,
        tags=p.tags or [],
        upvotes=p.upvotes,
        is_solved=p.is_solved,
        best_answer_id=p.best_answer_id,
        created_at=p.created_at,
        comment_count=len(comments_out),
        comments=comments_out
    )

@router.post("/posts/{post_id}/comments", response_model=ForumCommentOut)
def add_forum_comment(
    post_id: str,
    data: ForumCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Add an answer or comment to a discussion question."""
    post = db.query(CommunityPost).filter(CommunityPost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found.")

    comment = CommunityComment(
        post_id=post_id,
        user_id=current_user.id,
        content=data.content,
        upvotes=1
    )
    db.add(comment)
    if current_user.profile:
        current_user.profile.reputation_points += 5
    db.commit()
    db.refresh(comment)

    c_name = current_user.profile.full_name if current_user.profile else "Student"
    c_avatar = current_user.profile.avatar_url if current_user.profile else None
    c_rep = current_user.profile.reputation_level if current_user.profile else "Newcomer"

    return ForumCommentOut(
        id=comment.id,
        post_id=comment.post_id,
        user_id=comment.user_id,
        user_name=c_name,
        user_avatar=c_avatar,
        user_reputation_level=c_rep,
        content=comment.content,
        upvotes=comment.upvotes,
        is_best_answer=False,
        created_at=comment.created_at
    )

@router.post("/posts/{post_id}/upvote")
def upvote_post(post_id: str, db: Session = Depends(get_db)):
    """Upvote a forum question."""
    post = db.query(CommunityPost).filter(CommunityPost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found.")
    post.upvotes += 1
    db.commit()
    return {"upvotes": post.upvotes}

@router.post("/comments/{comment_id}/best-answer")
def mark_best_answer(
    comment_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Mark a response as Best Answer (awards 25 reputation points)."""
    comment = db.query(CommunityComment).filter(CommunityComment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found.")

    comment.is_best_answer = True
    post = comment.post
    post.is_solved = True
    post.best_answer_id = comment.id

    # Award 25 reputation points to author of answer
    if comment.user and comment.user.profile:
        comment.user.profile.reputation_points += 25
        if comment.user.profile.reputation_points > 150:
            comment.user.profile.reputation_level = "Contributor"

    db.commit()
    return {"status": "success", "message": "Marked as best answer and reputation awarded"}

# --- Mentorship System Endpoints ---

@router.get("/mentors", response_model=List[MentorProfileOut])
def list_mentors(db: Session = Depends(get_db)):
    """List verified student mentors."""
    mentors = db.query(MentorshipProfile).all()
    out = []
    for m in mentors:
        name = m.user.profile.full_name if (m.user and m.user.profile) else "Mentor"
        avatar = m.user.profile.avatar_url if (m.user and m.user.profile) else None
        out.append(MentorProfileOut(
            id=m.id,
            user_id=m.user_id,
            full_name=name,
            avatar_url=avatar,
            headline=m.headline,
            expertise=m.expertise or [],
            experience_years=m.experience_years,
            linkedin_url=m.linkedin_url,
            github_url=m.github_url,
            available_slots=m.available_slots,
            is_verified=m.is_verified,
            rating=m.rating
        ))
    return out

@router.post("/mentors/request", response_model=MentorshipRequestOut)
def request_mentorship(
    data: MentorshipRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Submit a guidance request to an experienced student mentor."""
    mentor = db.query(MentorshipProfile).filter(MentorshipProfile.id == data.mentor_id).first()
    if not mentor:
        raise HTTPException(status_code=404, detail="Mentor not found.")

    req = MentorshipRequest(
        mentor_id=data.mentor_id,
        student_id=current_user.id,
        topic=data.topic,
        message=data.message,
        status="pending"
    )
    db.add(req)
    db.commit()
    db.refresh(req)

    mentor_name = mentor.user.profile.full_name if mentor.user.profile else "Mentor"
    student_name = current_user.profile.full_name if current_user.profile else "Student"

    return MentorshipRequestOut(
        id=req.id,
        mentor_id=req.mentor_id,
        mentor_name=mentor_name,
        student_id=req.student_id,
        student_name=student_name,
        topic=req.topic,
        message=req.message,
        status=req.status,
        created_at=req.created_at
    )

@router.get("/mentorship/my-requests", response_model=List[MentorshipRequestOut])
def get_my_mentorship_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """List student's active mentorship requests."""
    requests = db.query(MentorshipRequest).filter(
        MentorshipRequest.student_id == current_user.id
    ).all()
    out = []
    for r in requests:
        m_name = r.mentor.user.profile.full_name if (r.mentor and r.mentor.user and r.mentor.user.profile) else "Mentor"
        s_name = current_user.profile.full_name if current_user.profile else "Student"
        out.append(MentorshipRequestOut(
            id=r.id,
            mentor_id=r.mentor_id,
            mentor_name=m_name,
            student_id=r.student_id,
            student_name=s_name,
            topic=r.topic,
            message=r.message,
            status=r.status,
            created_at=r.created_at
        ))
    return out
