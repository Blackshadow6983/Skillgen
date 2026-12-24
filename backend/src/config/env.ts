import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

function parseAllowedOrigins(raw: string | undefined): string[] {
  const fallback = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
  ];
  if (!raw || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      // fall through to comma split
    }
  }
  return trimmed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const DEV_DEFAULT_SECRET_KEY =
  "skillgen_super_secret_jwt_key_change_in_production_32bytes_min!";
const DEV_DEFAULT_ENCRYPTION_KEY =
  "skillgen_aes_gcm_256_field_encryption_key_change_in_prod_32b!";

export function resolveRuntimeSecrets(env: NodeJS.ProcessEnv): {
  secretKey: string;
  encryptionKey: string;
  isProduction: boolean;
} {
  const appEnv = (env.APP_ENV || env.NODE_ENV || "development").toLowerCase();
  const isProduction = appEnv === "production";

  const rawSecret = env.SECRET_KEY || env.JWT_SECRET_KEY || "";
  const rawEncryption = env.ENCRYPTION_KEY || env.FIELD_ENCRYPTION_KEY || "";

  if (isProduction) {
    if (
      !rawSecret ||
      rawSecret === DEV_DEFAULT_SECRET_KEY ||
      rawSecret.length < 32
    ) {
      throw new Error(
        "Production startup blocked: SECRET_KEY (or JWT_SECRET_KEY) must be set to a strong non-default secret (>=32 characters)."
      );
    }
    if (
      !rawEncryption ||
      rawEncryption === DEV_DEFAULT_ENCRYPTION_KEY ||
      rawEncryption.length < 32
    ) {
      throw new Error(
        "Production startup blocked: ENCRYPTION_KEY (or FIELD_ENCRYPTION_KEY) must be set to a strong non-default secret (>=32 characters)."
      );
    }
    if (!env.DATABASE_URL) {
      throw new Error(
        "Production startup blocked: DATABASE_URL must be configured."
      );
    }
  }

  return {
    secretKey: rawSecret || DEV_DEFAULT_SECRET_KEY,
    encryptionKey: rawEncryption || DEV_DEFAULT_ENCRYPTION_KEY,
    isProduction,
  };
}

const runtimeSecrets = resolveRuntimeSecrets(process.env);

export const settings = {
  APP_NAME: process.env.APP_NAME || "SkillGen API",
  APP_ENV: process.env.APP_ENV || "development",
  API_V1_PREFIX: process.env.API_V1_PREFIX || "/api/v1",
  PORT: Number(process.env.PORT || 8000),
  SECRET_KEY: runtimeSecrets.secretKey,
  ENCRYPTION_KEY: runtimeSecrets.encryptionKey,
  ALGORITHM: (process.env.ALGORITHM || "HS256") as "HS256",
  ACCESS_TOKEN_EXPIRE_MINUTES: Number(
    process.env.ACCESS_TOKEN_EXPIRE_MINUTES || 60 * 24
  ),
  ALLOWED_ORIGINS: parseAllowedOrigins(process.env.ALLOWED_ORIGINS),

  DATABASE_URL: process.env.DATABASE_URL || "",

  RESEND_API_KEY: process.env.RESEND_API_KEY || "",
  RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev",
  OTP_EXPIRE_MINUTES: Number(process.env.OTP_EXPIRE_MINUTES || 5),
  OTP_RESEND_COOLDOWN_SECONDS: Number(
    process.env.OTP_RESEND_COOLDOWN_SECONDS || 45
  ),
  MAX_OTP_ATTEMPTS: Number(process.env.MAX_OTP_ATTEMPTS || 5),

  SUPABASE_URL: process.env.SUPABASE_URL || "",
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || "",
  SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || "",
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  SUPABASE_JWKS_URL: process.env.SUPABASE_JWKS_URL || "",
  SUPABASE_STORAGE_BUCKET:
    process.env.SUPABASE_STORAGE_BUCKET || "skillgen-materials",

  GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID || "",
  GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET || "",
  GITHUB_REDIRECT_URI:
    process.env.GITHUB_REDIRECT_URI ||
    "http://localhost:5173/auth/github/callback",
  VERCEL_API_TOKEN: process.env.VERCEL_API_TOKEN || "",
  VERCEL_TEAM_ID: process.env.VERCEL_TEAM_ID || "",
  VERCEL_WEBHOOK_SECRET: process.env.VERCEL_WEBHOOK_SECRET || "",
  NETLIFY_API_TOKEN: process.env.NETLIFY_API_TOKEN || "",
  RENDER_API_KEY: process.env.RENDER_API_KEY || "",

  AI_PROVIDER: (process.env.AI_PROVIDER || "gemini").toLowerCase(),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || "",
  PROJECT_AI_DAILY_LIMIT: Number(process.env.PROJECT_AI_DAILY_LIMIT || 20),
};
