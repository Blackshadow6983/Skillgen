import type { NextFunction, Request, Response } from "express";
import type { creator_profiles, user_roles, users } from "@prisma/client";
import { prisma } from "../config/db.js";
import { HttpError } from "../middleware/errorHandler.js";
import { fastCache } from "../utils/cache.js";
import { decodeAccessToken, hashToken } from "../utils/security.js";

export type UserWithRoles = users & {
  user_roles?: user_roles[];
};

declare global {
  namespace Express {
    interface Request {
      user?: UserWithRoles;
      creatorProfile?: creator_profiles;
    }
  }
}

export function getEffectiveRoles(user: UserWithRoles): string[] {
  const roles: string[] = [];
  if (user.role) roles.push(user.role);
  for (const ur of user.user_roles || []) {
    if (ur.role && !roles.includes(ur.role)) {
      roles.push(ur.role);
    }
  }
  return roles;
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth) return null;
  const parts = auth.split(" ");
  if (parts.length === 2 && parts[0].toLowerCase() === "bearer") {
    return parts[1].trim() || null;
  }
  return null;
}

async function isTokenRevoked(token: string, expSeconds?: number): Promise<boolean> {
  const tokenHash = hashToken(token);
  const cacheKey = `revoked:${tokenHash}`;
  if (fastCache.get<boolean>(cacheKey) === true) {
    return true;
  }
  try {
    if (typeof prisma.revoked_tokens?.findUnique === "function") {
      const row = await prisma.revoked_tokens.findUnique({
        where: { token_hash: tokenHash },
      });
      if (row) {
        const remaining = expSeconds
          ? Math.max(60, expSeconds - Math.floor(Date.now() / 1000))
          : 3600;
        fastCache.set(cacheKey, true, remaining);
        return true;
      }
    }
  } catch {
    // Do not crash auth if table unavailable in isolated mock tests
  }
  return false;
}

export async function getCurrentUserFromReq(
  req: Request
): Promise<UserWithRoles> {
  const token = extractBearerToken(req);
  if (!token) {
    throw new HttpError(401, "Authentication credentials were not provided", {
      "WWW-Authenticate": "Bearer",
    });
  }
  const payload = decodeAccessToken(token);
  const userId = payload?.sub;
  if (!userId) {
    throw new HttpError(401, "Invalid or expired access token", {
      "WWW-Authenticate": "Bearer",
    });
  }
  const [user, revoked] = await Promise.all([
    prisma.users.findFirst({
      where: { id: String(userId), is_active: true },
      include: { user_roles: true },
    }),
    isTokenRevoked(token, typeof payload.exp === "number" ? payload.exp : undefined),
  ]);
  if (revoked) {
    throw new HttpError(401, "Session has been signed out. Please sign in again.", {
      "WWW-Authenticate": "Bearer",
    });
  }
  if (!user) {
    throw new HttpError(401, "User not found or inactive", {
      "WWW-Authenticate": "Bearer",
    });
  }
  return user;
}

export async function getCurrentUserOptionalFromReq(
  req: Request
): Promise<UserWithRoles | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  const payload = decodeAccessToken(token);
  const userId = payload?.sub;
  if (!userId) return null;
  const [user, revoked] = await Promise.all([
    prisma.users.findFirst({
      where: { id: String(userId), is_active: true },
      include: { user_roles: true },
    }),
    isTokenRevoked(token, typeof payload.exp === "number" ? payload.exp : undefined),
  ]);
  if (revoked) return null;
  return user;
}

export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  getCurrentUserFromReq(req)
    .then((u) => {
      req.user = u;
      next();
    })
    .catch(next);
}

export function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  getCurrentUserOptionalFromReq(req)
    .then((u) => {
      if (u) req.user = u;
      next();
    })
    .catch(next);
}

export function requireRoles(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    getCurrentUserFromReq(req)
      .then((user) => {
        const userRoles = getEffectiveRoles(user);
        if (!allowedRoles.some((r) => userRoles.includes(r))) {
          throw new HttpError(
            403,
            `Access restricted to roles: ${allowedRoles.join(", ")}`
          );
        }
        req.user = user;
        next();
      })
      .catch(next);
  };
}

export function requireAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  getCurrentUserFromReq(req)
    .then((user) => {
      if (user.role !== "admin") {
        throw new HttpError(
          403,
          "Administrative privileges required to perform this action"
        );
      }
      req.user = user;
      next();
    })
    .catch(next);
}

export function requireOrganization(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  getCurrentUserFromReq(req)
    .then((user) => {
      if (user.role !== "organization") {
        throw new HttpError(
          403,
          "Organization account privileges required to perform this action"
        );
      }
      req.user = user;
      next();
    })
    .catch(next);
}

export function requireInstitute(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  getCurrentUserFromReq(req)
    .then((user) => {
      if (user.role !== "institute") {
        throw new HttpError(
          403,
          "Institute account privileges required to perform this action"
        );
      }
      req.user = user;
      next();
    })
    .catch(next);
}

export function requireApprovedContentCreator(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  getCurrentUserFromReq(req)
    .then(async (user) => {
      const userRoles = getEffectiveRoles(user);
      const creator = await prisma.creator_profiles.findFirst({
        where: { user_id: user.id },
      });
      if (
        !userRoles.includes("content_creator") ||
        !creator ||
        !creator.is_verified
      ) {
        throw new HttpError(403, "Approved Content Creator (CC) role required.");
      }
      req.user = user;
      req.creatorProfile = creator;
      next();
    })
    .catch(next);
}
