import { EventEmitter } from "node:events";
import { Router } from "express";
import { z } from "zod";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { buildCommunityOut } from "../serializers/index.js";

const router = Router();
const channelEmitter = new EventEmitter();
channelEmitter.setMaxListeners(200);

const MessageCreateSchema = z.object({
  channel_id: z.string().optional().nullable(),
  message_text: z.string().optional().default(""),
  code_snippet: z.string().optional().nullable(),
  code_language: z.string().optional().nullable(),
  parent_id: z.string().optional().nullable(),
});

const MessageReactionSchema = z.object({
  message_id: z.string(),
  reaction_emoji: z.string(),
});

const ForumPostCreateSchema = z.object({
  community_id: z.string(),
  title: z.string().min(1),
  content: z.string().min(1),
  category: z.string().optional().default("Question"),
  tags: z.array(z.string()).optional().default([]),
});

const ForumCommentCreateSchema = z.object({
  content: z.string().min(1),
});

const MentorshipRequestCreateSchema = z.object({
  mentor_id: z.string(),
  topic: z.string().min(1),
  message: z.string().min(1),
});

router.get(
  "/list",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const category = req.query.category as string | undefined;
    const communities = await prisma.communities.findMany({
      where: category ? { category } : undefined,
      include: { community_channels: true },
    });

    const memberSet = new Set<string>();
    if (req.user) {
      const memberships = await prisma.community_members.findMany({
        where: { user_id: req.user.id },
        select: { community_id: true },
      });
      for (const m of memberships) memberSet.add(m.community_id);
    }

    res.json(
      communities.map((c) => buildCommunityOut(c, memberSet.has(c.id)))
    );
  })
);

router.post(
  "/:communityId/join",
  requireAuth,
  asyncHandler(async (req, res) => {
    const communityId = req.params.communityId;
    const community = await prisma.communities.findUnique({
      where: { id: communityId },
    });
    if (!community) throw new HttpError(404, "Community not found.");

    const member = await prisma.community_members.findFirst({
      where: { community_id: communityId, user_id: req.user!.id },
    });

    if (member) {
      const newCount = Math.max(0, community.member_count - 1);
      await prisma.$transaction([
        prisma.community_members.delete({ where: { id: member.id } }),
        prisma.communities.update({
          where: { id: communityId },
          data: { member_count: newCount },
        }),
      ]);
      res.json({ joined: false, member_count: newCount });
      return;
    }

    const newCount = community.member_count + 1;
    await prisma.$transaction(async (tx) => {
      await tx.community_members.create({
        data: {
          community_id: communityId,
          user_id: req.user!.id,
          role: "Member",
        },
      });
      await tx.communities.update({
        where: { id: communityId },
        data: { member_count: newCount },
      });
      await tx.user_profiles.updateMany({
        where: { user_id: req.user!.id },
        data: { reputation_points: { increment: 5 } },
      });
    });
    res.json({ joined: true, member_count: newCount });
  })
);

router.get(
  "/channels/:channelId/messages",
  asyncHandler(async (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    const afterRaw = req.query.after as string | undefined;
    const afterDate = afterRaw ? new Date(afterRaw) : null;
    const hasValidAfter = afterDate !== null && !Number.isNaN(afterDate.getTime());

    const messages = await prisma.community_messages.findMany({
      where: {
        channel_id: req.params.channelId,
        ...(hasValidAfter ? { created_at: { gt: afterDate! } } : {}),
      },
      orderBy: { created_at: "asc" },
      take: limit,
      include: { users: { include: { user_profiles: true } } },
    });

    res.json(
      messages.map((m) => ({
        id: m.id,
        channel_id: m.channel_id,
        user_id: m.user_id,
        user_name: m.users?.user_profiles?.full_name || "Student",
        user_avatar: m.users?.user_profiles?.avatar_url ?? null,
        user_reputation_level:
          m.users?.user_profiles?.reputation_level || "Newcomer",
        message_text: m.message_text,
        code_snippet: m.code_snippet ?? null,
        code_language: m.code_language ?? null,
        reactions:
          m.reactions && typeof m.reactions === "object" ? m.reactions : {},
        is_pinned: m.is_pinned,
        created_at: m.created_at,
        parent_id: m.parent_id ?? null,
      }))
    );
  })
);

router.get("/channels/:channelId/stream", (req, res) => {
  const channelId = req.params.channelId;
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ channel_id: channelId })}\n\n`);

  const onMessage = (payload: unknown) => {
    res.write(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
  };
  const eventName = `channel:${channelId}`;
  channelEmitter.on(eventName, onMessage);

  const heartbeat = setInterval(() => {
    res.write(": keepalive\n\n");
  }, 25_000);

  req.on("close", () => {
    clearInterval(heartbeat);
    channelEmitter.off(eventName, onMessage);
    res.end();
  });
});

router.post(
  "/channels/:channelId/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const channelId = req.params.channelId;
    const data = parseBody(MessageCreateSchema, req.body);

    const channel = await prisma.community_channels.findUnique({
      where: { id: channelId },
    });
    if (!channel) throw new HttpError(404, "Channel not found.");
    if (data.channel_id && data.channel_id !== channelId) {
      throw new HttpError(400, "Selected channel does not match request.");
    }

    const membership = await prisma.community_members.findFirst({
      where: {
        community_id: channel.community_id,
        user_id: req.user!.id,
      },
    });
    if (!membership) {
      throw new HttpError(
        403,
        "You must join this community before sending messages."
      );
    }

    const cleanedText = (data.message_text || "").trim();
    const cleanedCode = (data.code_snippet || "").trim() || null;
    if (!cleanedText && !cleanedCode) {
      throw new HttpError(400, "Please enter a message.");
    }

    const msg = await prisma.community_messages.create({
      data: {
        channel_id: channelId,
        user_id: req.user!.id,
        message_text: cleanedText,
        code_snippet: cleanedCode,
        code_language: data.code_language ?? null,
        parent_id: data.parent_id ?? null,
        attachments: [],
        reactions: {},
        is_pinned: false,
      },
    });

    const profile = await prisma.user_profiles.findUnique({
      where: { user_id: req.user!.id },
    });
    if (profile) {
      const nextPts = profile.reputation_points + 2;
      await prisma.user_profiles.update({
        where: { id: profile.id },
        data: {
          reputation_points: nextPts,
          reputation_level:
            nextPts > 50 && profile.reputation_level === "Newcomer"
              ? "Active Member"
              : profile.reputation_level,
        },
      });
    }

    const outMsg = {
      id: msg.id,
      channel_id: msg.channel_id,
      user_id: msg.user_id,
      user_name: profile?.full_name || "Student",
      user_avatar: profile?.avatar_url ?? null,
      user_reputation_level: profile?.reputation_level || "Newcomer",
      message_text: msg.message_text,
      code_snippet: msg.code_snippet ?? null,
      code_language: msg.code_language ?? null,
      reactions: {},
      is_pinned: false,
      created_at: msg.created_at,
      parent_id: msg.parent_id ?? null,
    };
    channelEmitter.emit(`channel:${channelId}`, outMsg);
    res.json(outMsg);
  })
);

router.post(
  "/messages/react",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(MessageReactionSchema, req.body);
    const msg = await prisma.community_messages.findUnique({
      where: { id: data.message_id },
    });
    if (!msg) throw new HttpError(404, "Message not found.");

    const reactions: Record<string, string[]> =
      msg.reactions && typeof msg.reactions === "object"
        ? { ...(msg.reactions as Record<string, string[]>) }
        : {};
    const emoji = data.reaction_emoji;
    const list = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
    const idx = list.indexOf(req.user!.id);
    if (idx >= 0) {
      list.splice(idx, 1);
      if (list.length === 0) delete reactions[emoji];
      else reactions[emoji] = list;
    } else {
      list.push(req.user!.id);
      reactions[emoji] = list;
    }

    const updated = await prisma.community_messages.update({
      where: { id: msg.id },
      data: { reactions },
    });
    res.json({ status: "success", reactions: updated.reactions });
  })
);

router.get(
  "/:communityId/posts",
  asyncHandler(async (req, res) => {
    const posts = await prisma.community_posts.findMany({
      where: { community_id: req.params.communityId },
      orderBy: { created_at: "desc" },
      include: {
        users: { include: { user_profiles: true } },
        _count: { select: { community_comments: true } },
      },
    });

    res.json(
      posts.map((p) => ({
        id: p.id,
        community_id: p.community_id,
        user_id: p.user_id,
        user_name: p.users?.user_profiles?.full_name || "Student",
        user_avatar: p.users?.user_profiles?.avatar_url ?? null,
        user_reputation_level:
          p.users?.user_profiles?.reputation_level || "Newcomer",
        title: p.title,
        content: p.content,
        category: p.category,
        tags: Array.isArray(p.tags) ? p.tags : [],
        upvotes: p.upvotes,
        is_solved: p.is_solved,
        best_answer_id: p.best_answer_id ?? null,
        created_at: p.created_at,
        comment_count: p._count.community_comments,
      }))
    );
  })
);

router.post(
  "/posts",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(ForumPostCreateSchema, req.body);
    const post = await prisma.community_posts.create({
      data: {
        community_id: data.community_id,
        user_id: req.user!.id,
        title: data.title,
        content: data.content,
        category: data.category,
        tags: data.tags || [],
        upvotes: 1,
        is_solved: false,
      },
    });
    await prisma.user_profiles.updateMany({
      where: { user_id: req.user!.id },
      data: { reputation_points: { increment: 5 } },
    });
    const profile = await prisma.user_profiles.findUnique({
      where: { user_id: req.user!.id },
    });
    res.json({
      id: post.id,
      community_id: post.community_id,
      user_id: post.user_id,
      user_name: profile?.full_name || "Student",
      user_avatar: profile?.avatar_url ?? null,
      user_reputation_level: profile?.reputation_level || "Newcomer",
      title: post.title,
      content: post.content,
      category: post.category,
      tags: Array.isArray(post.tags) ? post.tags : [],
      upvotes: post.upvotes,
      is_solved: post.is_solved,
      created_at: post.created_at,
      comment_count: 0,
    });
  })
);

router.get(
  "/posts/:postId",
  asyncHandler(async (req, res) => {
    const p = await prisma.community_posts.findUnique({
      where: { id: req.params.postId },
      include: {
        users: { include: { user_profiles: true } },
        community_comments: {
          include: { users: { include: { user_profiles: true } } },
          orderBy: { created_at: "asc" },
        },
      },
    });
    if (!p) throw new HttpError(404, "Post not found.");

    const commentsOut = p.community_comments.map((c) => ({
      id: c.id,
      post_id: c.post_id,
      user_id: c.user_id,
      user_name: c.users?.user_profiles?.full_name || "Student",
      user_avatar: c.users?.user_profiles?.avatar_url ?? null,
      user_reputation_level:
        c.users?.user_profiles?.reputation_level || "Newcomer",
      content: c.content,
      upvotes: c.upvotes,
      is_best_answer: c.is_best_answer,
      created_at: c.created_at,
    }));

    res.json({
      id: p.id,
      community_id: p.community_id,
      user_id: p.user_id,
      user_name: p.users?.user_profiles?.full_name || "Student",
      user_avatar: p.users?.user_profiles?.avatar_url ?? null,
      user_reputation_level:
        p.users?.user_profiles?.reputation_level || "Newcomer",
      title: p.title,
      content: p.content,
      category: p.category,
      tags: Array.isArray(p.tags) ? p.tags : [],
      upvotes: p.upvotes,
      is_solved: p.is_solved,
      best_answer_id: p.best_answer_id ?? null,
      created_at: p.created_at,
      comment_count: commentsOut.length,
      comments: commentsOut,
    });
  })
);

router.post(
  "/posts/:postId/comments",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(ForumCommentCreateSchema, req.body);
    const post = await prisma.community_posts.findUnique({
      where: { id: req.params.postId },
    });
    if (!post) throw new HttpError(404, "Post not found.");

    const comment = await prisma.community_comments.create({
      data: {
        post_id: post.id,
        user_id: req.user!.id,
        content: data.content,
        upvotes: 1,
        is_best_answer: false,
      },
    });
    await prisma.user_profiles.updateMany({
      where: { user_id: req.user!.id },
      data: { reputation_points: { increment: 5 } },
    });
    const profile = await prisma.user_profiles.findUnique({
      where: { user_id: req.user!.id },
    });

    res.json({
      id: comment.id,
      post_id: comment.post_id,
      user_id: comment.user_id,
      user_name: profile?.full_name || "Student",
      user_avatar: profile?.avatar_url ?? null,
      user_reputation_level: profile?.reputation_level || "Newcomer",
      content: comment.content,
      upvotes: comment.upvotes,
      is_best_answer: false,
      created_at: comment.created_at,
    });
  })
);

router.post(
  "/posts/:postId/upvote",
  asyncHandler(async (req, res) => {
    const post = await prisma.community_posts.findUnique({
      where: { id: req.params.postId },
    });
    if (!post) throw new HttpError(404, "Post not found.");
    const updated = await prisma.community_posts.update({
      where: { id: post.id },
      data: { upvotes: { increment: 1 } },
    });
    res.json({ upvotes: updated.upvotes });
  })
);

router.post(
  "/comments/:commentId/best-answer",
  requireAuth,
  asyncHandler(async (req, res) => {
    const comment = await prisma.community_comments.findUnique({
      where: { id: req.params.commentId },
    });
    if (!comment) throw new HttpError(404, "Comment not found.");

    await prisma.$transaction(async (tx) => {
      await tx.community_comments.update({
        where: { id: comment.id },
        data: { is_best_answer: true },
      });
      await tx.community_posts.update({
        where: { id: comment.post_id },
        data: { is_solved: true, best_answer_id: comment.id },
      });
      const prof = await tx.user_profiles.findUnique({
        where: { user_id: comment.user_id },
      });
      if (prof) {
        const nextPts = prof.reputation_points + 25;
        await tx.user_profiles.update({
          where: { id: prof.id },
          data: {
            reputation_points: nextPts,
            reputation_level:
              nextPts > 150 ? "Contributor" : prof.reputation_level,
          },
        });
      }
    });
    res.json({
      status: "success",
      message: "Marked as best answer and reputation awarded",
    });
  })
);

router.get(
  "/mentors",
  asyncHandler(async (_req, res) => {
    const mentors = await prisma.mentorship_profiles.findMany({
      include: { users: { include: { user_profiles: true } } },
    });
    res.json(
      mentors.map((m) => ({
        id: m.id,
        user_id: m.user_id,
        full_name: m.users?.user_profiles?.full_name || "Mentor",
        avatar_url: m.users?.user_profiles?.avatar_url ?? null,
        headline: m.headline,
        expertise: Array.isArray(m.expertise) ? m.expertise : [],
        experience_years: m.experience_years,
        linkedin_url: m.linkedin_url ?? null,
        github_url: m.github_url ?? null,
        available_slots: m.available_slots,
        is_verified: m.is_verified,
        rating: m.rating,
      }))
    );
  })
);

router.post(
  "/mentors/request",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(MentorshipRequestCreateSchema, req.body);
    const mentor = await prisma.mentorship_profiles.findUnique({
      where: { id: data.mentor_id },
      include: { users: { include: { user_profiles: true } } },
    });
    if (!mentor) throw new HttpError(404, "Mentor not found.");

    const reqRec = await prisma.mentorship_requests.create({
      data: {
        mentor_id: data.mentor_id,
        student_id: req.user!.id,
        topic: data.topic,
        message: data.message,
        status: "pending",
      },
    });
    const studentProf = await prisma.user_profiles.findUnique({
      where: { user_id: req.user!.id },
    });

    res.json({
      id: reqRec.id,
      mentor_id: reqRec.mentor_id,
      mentor_name: mentor.users?.user_profiles?.full_name || "Mentor",
      student_id: reqRec.student_id,
      student_name: studentProf?.full_name || "Student",
      topic: reqRec.topic,
      message: reqRec.message,
      status: reqRec.status,
      created_at: reqRec.created_at,
    });
  })
);

router.get(
  "/mentorship/my-requests",
  requireAuth,
  asyncHandler(async (req, res) => {
    const requests = await prisma.mentorship_requests.findMany({
      where: { student_id: req.user!.id },
      include: {
        mentorship_profiles: {
          include: { users: { include: { user_profiles: true } } },
        },
      },
    });
    const studentProf = await prisma.user_profiles.findUnique({
      where: { user_id: req.user!.id },
    });

    res.json(
      requests.map((r) => ({
        id: r.id,
        mentor_id: r.mentor_id,
        mentor_name:
          r.mentorship_profiles?.users?.user_profiles?.full_name || "Mentor",
        student_id: r.student_id,
        student_name: studentProf?.full_name || "Student",
        topic: r.topic,
        message: r.message,
        status: r.status,
        created_at: r.created_at,
      }))
    );
  })
);

export default router;
