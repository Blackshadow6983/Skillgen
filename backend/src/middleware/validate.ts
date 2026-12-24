import type { z } from "zod";
import { HttpError } from "./errorHandler.js";

/**
 * Validate input using Zod and throw a FastAPI-compatible 422 error payload
 * so frontend/src/services/api.ts extractErrorMessage formats field errors cleanly.
 */
export function parseBody<Output>(
  schema: z.ZodType<Output, z.ZodTypeDef, unknown>,
  input: unknown
): Output {
  const result = schema.safeParse(input);
  if (!result.success) {
    const detail = result.error.issues.map((issue) => ({
      loc: ["body", ...issue.path],
      msg: issue.message,
      type: issue.code,
    }));
    throw new HttpError(422, detail);
  }
  return result.data;
}
