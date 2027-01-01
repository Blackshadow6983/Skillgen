import { Router } from "express";
import { z } from "zod";
import { extractBearerToken, requireAuth } from "../middleware/auth.js";
import { settings } from "../config/env.js";
import { prisma } from "../config/db.js";
import { fastCache } from "../utils/cache.js";
import { sendOtpEmail } from "../utils/email.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import {
  createAccessToken,
  decodeAccessToken,
  encryptField,
  generateOtp,
  hashOtp,
  hashPassword,
  hashToken,
  verifyOtp,
  verifyPassword,
} from "../utils/security.js";
import { parseBody } from "../middleware/validate.js";
import { buildUserOut } from "../serializers/index.js";

const router = Router();

const RATE_WINDOW_MS = 15 * 60 * 1000;

function ipEmailKey(req: { ip?: string; socket?: { remoteAddress?: string }; body?: unknown }): string {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const body = req.body as { email?: unknown } | undefined;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  return email ? `${ip}:${email}` : ip;
}

const signUpLimiter = createRateLimiter({
  windowMs: RATE_WINDOW_MS,
  maxRequests: 10,
  keyPrefix: "auth_signup",
  message: "Too many sign-up attempts. Please try again in 15 minutes.",
});

const signInLimiter = createRateLimiter({
  windowMs: RATE_WINDOW_MS,
  maxRequests: 10,
  keyPrefix: "auth_signin",
  keyGenerator: ipEmailKey,
  message: "Too many failed sign-in attempts. Please try again in 15 minutes.",
});

const verifyOtpLimiter = createRateLimiter({
  windowMs: RATE_WINDOW_MS,
  maxRequests: 10,
  keyPrefix: "auth_verify_otp",
  keyGenerator: ipEmailKey,
  message: "Too many verification attempts. Please try again later.",
});

const otpRequestLimiter = createRateLimiter({
  windowMs: RATE_WINDOW_MS,
  maxRequests: 5,
  keyPrefix: "auth_otp_req",
  message: "Too many verification code requests. Please wait 15 minutes.",
});

const resetPasswordLimiter = createRateLimiter({
  windowMs: RATE_WINDOW_MS,
  maxRequests: 10,
  keyPrefix: "auth_reset_pwd",
  keyGenerator: ipEmailKey,
  message: "Too many password reset attempts. Please try again later.",
});

const userInclude = {
  user_profiles: true,
  user_education: true,
  user_purposes: true,
  organizations: true,
  institutes: true,
  user_roles: true,
};

const SignUpSchema = z
  .object({
    role: z.enum(["student", "organization", "institute"]).default("student"),
    full_name: z.string().min(2).max(150),
    email: z.string().email(),
    password: z.string().min(8).max(100),
    phone_number: z.string().max(25).optional().nullable(),
    date_of_birth: z.string().max(20).optional().nullable(),
    address: z.string().optional().nullable(),
    current_education: z.string().optional().nullable(),
    institution_name: z.string().optional().nullable(),
    current_course_branch: z.string().optional().nullable(),
    current_year_semester: z.string().optional().nullable(),
    purposes: z.array(z.string()).optional().default([]),
    company_name: z.string().max(200).optional().nullable(),
    industry: z.string().max(120).optional().nullable(),
    website: z.string().max(255).optional().nullable(),
    company_size: z.string().max(80).optional().nullable(),
    location: z.string().max(200).optional().nullable(),
    institute_name: z.string().max(200).optional().nullable(),
    institute_type: z.string().max(100).optional().default("College"),
    accreditation: z.string().max(150).optional().nullable(),
    city_state: z.string().max(150).optional().nullable(),
    description: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.role === "student" && !data.current_education) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["current_education"],
        message: "current_education is required for student registration",
      });
    }
    if (data.role === "organization" && !data.company_name?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["company_name"],
        message: "company_name is required for organization registration",
      });
    }
    if (data.role === "institute" && !data.institute_name?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["institute_name"],
        message: "institute_name is required for institute registration",
      });
    }
  });

const VerifyOtpSchema = z.object({
  email: z.string().email(),
  otp: z.string().length(6),
});

const ResendOtpSchema = z.object({
  email: z.string().email(),
});

const SignInSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

const ForgotPasswordSchema = z.object({
  email: z.string().email(),
});

const ResetPasswordSchema = z.object({
  email: z.string().email(),
  otp: z.string().length(6),
  new_password: z.string().min(8).max(100),
});

router.post(
  "/sign-up",
  signUpLimiter,
  asyncHandler(async (req, res) => {
    const data = parseBody(SignUpSchema, req.body);
    const emailLower = data.email.toLowerCase();

    const existingUser = await prisma.users.findUnique({
      where: { email: emailLower },
    });
    if (existingUser && existingUser.is_verified) {
      throw new HttpError(
        400,
        "An account with this email address already exists. Please sign in."
      );
    }

    if (existingUser && !existingUser.is_verified) {
      await prisma.users.delete({ where: { id: existingUser.id } });
    }

    const isStudent = data.role === "student";
    const hashedPassword = await hashPassword(data.password);
    const otp = generateOtp();
    const otpHashed = await hashOtp(otp);
    const expiresAt = new Date(
      Date.now() + settings.OTP_EXPIRE_MINUTES * 60 * 1000
    );

    await prisma.$transaction(async (tx) => {
      const newUser = await tx.users.create({
        data: {
          email: emailLower,
          hashed_password: hashedPassword,
          is_verified: false,
          is_new_user: isStudent,
          is_onboarded: !isStudent,
          role: data.role,
          is_active: true,
        },
      });

      await tx.user_profiles.create({
        data: {
          user_id: newUser.id,
          full_name: data.full_name,
          phone_number: encryptField(data.phone_number) ?? null,
          date_of_birth: encryptField(data.date_of_birth) ?? null,
          address: encryptField(data.address) ?? null,
          avatar_url: `https://api.dicebear.com/7.x/bottts/svg?seed=${data.email}`,
          reputation_points: 10,
          reputation_level: "Newcomer",
        },
      });

      if (data.role === "student") {
        await tx.user_education.create({
          data: {
            user_id: newUser.id,
            current_education: data.current_education || "Undergraduate",
            institution_name: data.institution_name ?? null,
            current_course_branch: data.current_course_branch ?? null,
            current_year_semester: data.current_year_semester ?? null,
          },
        });
        if (data.purposes && data.purposes.length > 0) {
          await tx.user_purposes.createMany({
            data: data.purposes.map((p) => ({
              user_id: newUser.id,
              purpose: p,
            })),
          });
        }
      } else if (data.role === "organization") {
        await tx.organizations.create({
          data: {
            user_id: newUser.id,
            company_name: (data.company_name || "").trim(),
            industry: data.industry ?? null,
            website: data.website ?? null,
            company_size: data.company_size ?? null,
            location: data.location ?? null,
            description: data.description ?? null,
            contact_email: emailLower,
            is_verified: false,
            verification_status: "pending",
          },
        });
      } else if (data.role === "institute") {
        await tx.institutes.create({
          data: {
            user_id: newUser.id,
            institute_name: (data.institute_name || "").trim(),
            institute_type: data.institute_type || "College",
            accreditation: data.accreditation ?? null,
            website: data.website ?? null,
            city_state: data.city_state ?? null,
            description: data.description ?? null,
            is_verified: false,
            verification_status: "pending",
          },
        });
      }

      await tx.email_verifications.deleteMany({
        where: { email: emailLower, is_used: false },
      });

      await tx.email_verifications.create({
        data: {
          email: emailLower,
          otp_hash: otpHashed,
          attempts: 0,
          max_attempts: settings.MAX_OTP_ATTEMPTS,
          is_used: false,
          expires_at: expiresAt,
        },
      });
    });

    const emailResult = await sendOtpEmail(emailLower, otp, data.full_name);
    const isProd = settings.APP_ENV.toLowerCase() === "production";
    if (!emailResult.success && isProd) {
      throw new HttpError(503, emailResult.message);
    }

    res.status(201).json({
      status: "success",
      message: emailResult.message,
      email: emailLower,
      expires_in_minutes: settings.OTP_EXPIRE_MINUTES,
      email_sent: emailResult.success,
      dev_otp:
        !isProd && emailResult.meta.dev_mode === true
          ? emailResult.meta.otp
          : null,
    });
  })
);

router.post(
  "/verify-otp",
  verifyOtpLimiter,
  asyncHandler(async (req, res) => {
    const data = parseBody(VerifyOtpSchema, req.body);
    const emailLower = data.email.toLowerCase();

    const verification = await prisma.email_verifications.findFirst({
      where: { email: emailLower, is_used: false },
      orderBy: { created_at: "desc" },
    });

    if (!verification) {
      throw new HttpError(
        400,
        "No active verification code found for this email. Please request a new code."
      );
    }

    if (verification.attempts >= verification.max_attempts) {
      throw new HttpError(
        400,
        "Maximum verification attempts exceeded. Please request a new OTP code."
      );
    }

    if (new Date() > verification.expires_at) {
      throw new HttpError(
        400,
        "Verification code has expired. Please request a new code."
      );
    }

    const isValid = await verifyOtp(data.otp, verification.otp_hash);
    if (!isValid) {
      const updated = await prisma.email_verifications.update({
        where: { id: verification.id },
        data: { attempts: { increment: 1 } },
      });
      const remaining = updated.max_attempts - updated.attempts;
      throw new HttpError(
        400,
        `Invalid verification code. ${remaining} attempt(s) remaining.`
      );
    }

    const user = await prisma.users.findUnique({ where: { email: emailLower } });
    if (!user) {
      throw new HttpError(404, "User account not found.");
    }

    const [, updatedUser] = await prisma.$transaction([
      prisma.email_verifications.update({
        where: { id: verification.id },
        data: { is_used: true },
      }),
      prisma.users.update({
        where: { id: user.id },
        data: { is_verified: true },
        include: userInclude,
      }),
    ]);

    const token = createAccessToken(updatedUser.id);
    res.json({
      access_token: token,
      token_type: "bearer",
      user: buildUserOut(updatedUser),
    });
  })
);

router.post(
  "/resend-otp",
  otpRequestLimiter,
  asyncHandler(async (req, res) => {
    const data = parseBody(ResendOtpSchema, req.body);
    const emailLower = data.email.toLowerCase();

    const user = await prisma.users.findUnique({
      where: { email: emailLower },
      include: { user_profiles: true },
    });
    if (!user) {
      throw new HttpError(404, "No registration found for this email address.");
    }

    const lastVerification = await prisma.email_verifications.findFirst({
      where: { email: emailLower },
      orderBy: { created_at: "desc" },
    });

    const now = new Date();
    if (lastVerification) {
      const elapsedSec =
        (now.getTime() - lastVerification.created_at.getTime()) / 1000;
      if (elapsedSec < settings.OTP_RESEND_COOLDOWN_SECONDS) {
        const cooldownRemaining = Math.floor(
          settings.OTP_RESEND_COOLDOWN_SECONDS - elapsedSec
        );
        throw new HttpError(
          429,
          `Please wait ${cooldownRemaining} seconds before requesting another verification code.`
        );
      }
    }

    const otp = generateOtp();
    const otpHashed = await hashOtp(otp);
    const expiresAt = new Date(
      now.getTime() + settings.OTP_EXPIRE_MINUTES * 60 * 1000
    );

    await prisma.$transaction([
      prisma.email_verifications.deleteMany({
        where: { email: emailLower, is_used: false },
      }),
      prisma.email_verifications.create({
        data: {
          email: emailLower,
          otp_hash: otpHashed,
          attempts: 0,
          max_attempts: settings.MAX_OTP_ATTEMPTS,
          is_used: false,
          expires_at: expiresAt,
        },
      }),
    ]);

    const recipientName = user.user_profiles?.full_name || "Student";
    const emailResult = await sendOtpEmail(emailLower, otp, recipientName);
    const isProd = settings.APP_ENV.toLowerCase() === "production";
    if (!emailResult.success && isProd) {
      throw new HttpError(503, emailResult.message);
    }

    res.json({
      status: "success",
      message: emailResult.message,
      cooldown_seconds: settings.OTP_RESEND_COOLDOWN_SECONDS,
      email_sent: emailResult.success,
      dev_otp:
        !isProd && emailResult.meta.dev_mode === true
          ? emailResult.meta.otp
          : null,
    });
  })
);

router.post(
  "/sign-in",
  signInLimiter,
  asyncHandler(async (req, res) => {
    const data = parseBody(SignInSchema, req.body);
    const emailLower = data.email.toLowerCase();

    const user = await prisma.users.findUnique({
      where: { email: emailLower },
      include: userInclude,
    });
    if (!user) {
      throw new HttpError(401, "Incorrect email or password.");
    }

    const ok = await verifyPassword(data.password, user.hashed_password);
    if (!ok) {
      throw new HttpError(401, "Incorrect email or password.");
    }

    if (!user.is_verified) {
      throw new HttpError(
        403,
        "Your email address has not been verified yet. Please complete verification."
      );
    }

    if (!user.is_active) {
      throw new HttpError(
        403,
        "This account has been deactivated. Please contact support."
      );
    }

    const token = createAccessToken(user.id);
    res.json({
      access_token: token,
      token_type: "bearer",
      user: buildUserOut(user),
    });
  })
);

router.post(
  "/forgot-password",
  otpRequestLimiter,
  asyncHandler(async (req, res) => {
    const data = parseBody(ForgotPasswordSchema, req.body);
    const emailLower = data.email.toLowerCase();

    const user = await prisma.users.findUnique({
      where: { email: emailLower },
      include: { user_profiles: true },
    });
    if (!user) {
      res.json({
        status: "success",
        message: "If an account exists, a password reset code has been sent.",
      });
      return;
    }

    const otp = generateOtp();
    const otpHashed = await hashOtp(otp);
    const expiresAt = new Date(
      Date.now() + settings.OTP_EXPIRE_MINUTES * 60 * 1000
    );

    await prisma.$transaction([
      prisma.password_reset_tokens.deleteMany({
        where: { email: emailLower, is_used: false },
      }),
      prisma.password_reset_tokens.create({
        data: {
          email: emailLower,
          token_hash: otpHashed,
          expires_at: expiresAt,
          is_used: false,
        },
      }),
    ]);

    const recipientName = user.user_profiles?.full_name || "Student";
    const emailResult = await sendOtpEmail(emailLower, otp, recipientName);
    const isProd = settings.APP_ENV.toLowerCase() === "production";
    if (!emailResult.success && isProd) {
      throw new HttpError(503, emailResult.message);
    }

    res.json({
      status: "success",
      message:
        "If an account exists, a password reset code has been sent to your email.",
      dev_otp:
        !isProd && emailResult.meta.dev_mode === true
          ? emailResult.meta.otp
          : null,
    });
  })
);

router.post(
  "/reset-password",
  resetPasswordLimiter,
  asyncHandler(async (req, res) => {
    const data = parseBody(ResetPasswordSchema, req.body);
    const emailLower = data.email.toLowerCase();

    const resetRecord = await prisma.password_reset_tokens.findFirst({
      where: { email: emailLower, is_used: false },
      orderBy: { created_at: "desc" },
    });

    if (!resetRecord) {
      throw new HttpError(
        400,
        "No active password reset request found. Please request a new one."
      );
    }

    if (new Date() > resetRecord.expires_at) {
      throw new HttpError(
        400,
        "Password reset code has expired. Please request a new one."
      );
    }

    const valid = await verifyOtp(data.otp, resetRecord.token_hash);
    if (!valid) {
      throw new HttpError(400, "Invalid reset verification code.");
    }

    const user = await prisma.users.findUnique({ where: { email: emailLower } });
    if (!user) {
      throw new HttpError(404, "User not found.");
    }

    const newHash = await hashPassword(data.new_password);
    await prisma.$transaction([
      prisma.users.update({
        where: { id: user.id },
        data: { hashed_password: newHash },
      }),
      prisma.password_reset_tokens.update({
        where: { id: resetRecord.id },
        data: { is_used: true },
      }),
    ]);

    const bearer = extractBearerToken(req);
    await revokeRawTokenIfValid(bearer);

    res.json({
      status: "success",
      message:
        "Password has been successfully updated. You may now sign in.",
    });
  })
);

async function revokeRawTokenIfValid(token: string | null): Promise<void> {
  if (!token) return;
  const payload = decodeAccessToken(token);
  if (!payload?.sub) return;

  const tokenHash = hashToken(token);
  const expMs =
    typeof payload.exp === "number"
      ? payload.exp * 1000
      : Date.now() + settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60 * 1000;
  const expiresAt = new Date(expMs);
  const remainingSec = Math.max(60, Math.ceil((expMs - Date.now()) / 1000));

  fastCache.set(`revoked:${tokenHash}`, true, remainingSec);

  if (typeof prisma.revoked_tokens?.upsert === "function") {
    await prisma.revoked_tokens.upsert({
      where: { token_hash: tokenHash },
      update: { expires_at: expiresAt },
      create: {
        token_hash: tokenHash,
        user_id: String(payload.sub),
        expires_at: expiresAt,
      },
    });
  }
  if (typeof prisma.revoked_tokens?.deleteMany === "function") {
    await prisma.revoked_tokens
      .deleteMany({ where: { expires_at: { lt: new Date() } } })
      .catch(() => {});
  }
}

router.post(
  "/sign-out",
  asyncHandler(async (req, res) => {
    const token = extractBearerToken(req);
    await revokeRawTokenIfValid(token);
    res.json({
      status: "success",
      message: "Signed out successfully.",
    });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const fullUser = await prisma.users.findUnique({
      where: { id: req.user!.id },
      include: userInclude,
    });
    if (!fullUser) throw new HttpError(401, "User not found");
    res.json(buildUserOut(fullUser));
  })
);

export default router;
