import type { NextFunction, Request, Response } from "express";

export class HttpError extends Error {
  statusCode: number;
  detail: unknown;
  headers?: Record<string, string>;

  constructor(
    statusCode: number,
    detail: unknown,
    headers?: Record<string, string>
  ) {
    super(typeof detail === "string" ? detail : JSON.stringify(detail));
    this.statusCode = statusCode;
    this.detail = detail;
    this.headers = headers;
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    if (err.headers) {
      for (const [k, v] of Object.entries(err.headers)) {
        res.setHeader(k, v);
      }
    }
    res.status(err.statusCode).json({ detail: err.detail });
    return;
  }

  console.error(
    `Unhandled error on ${req.method} ${req.originalUrl}:`,
    err
  );
  res.status(500).json({
    detail: "An internal server error occurred. Please try again.",
    path: req.originalUrl,
  });
}
