import type { NextFunction, Request, Response } from "express";
import { HttpError } from "./errorHandler.js";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  message?: string;
  keyGenerator?: (req: Request) => string;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

function pruneExpired(now: number): void {
  if (rateLimitStore.size < 2000) return;
  for (const [key, entry] of rateLimitStore.entries()) {
    if (entry.resetAt <= now) {
      rateLimitStore.delete(key);
    }
  }
}

export function clearRateLimitStore(prefix?: string): void {
  if (!prefix) {
    rateLimitStore.clear();
    return;
  }
  for (const key of rateLimitStore.keys()) {
    if (key.startsWith(`${prefix}:`)) {
      rateLimitStore.delete(key);
    }
  }
}

export function createRateLimiter(options: RateLimiterOptions) {
  const {
    windowMs,
    maxRequests,
    keyPrefix,
    message = "Too many requests. Please try again later.",
    keyGenerator,
  } = options;

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    pruneExpired(now);

    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const subject = keyGenerator ? keyGenerator(req) : ip;
    const key = `${keyPrefix}:${subject}`;

    const existing = rateLimitStore.get(key);
    if (!existing || existing.resetAt <= now) {
      const entry: RateLimitEntry = { count: 1, resetAt: now + windowMs };
      rateLimitStore.set(key, entry);
      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", String(Math.max(0, maxRequests - 1)));
      res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      );
      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", "0");
      res.setHeader("X-RateLimit-Reset", String(Math.ceil(existing.resetAt / 1000)));
      next(
        new HttpError(429, message, {
          "Retry-After": String(retryAfterSec),
        })
      );
      return;
    }

    existing.count += 1;
    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader(
      "X-RateLimit-Remaining",
      String(Math.max(0, maxRequests - existing.count))
    );
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(existing.resetAt / 1000)));
    next();
  };
}
