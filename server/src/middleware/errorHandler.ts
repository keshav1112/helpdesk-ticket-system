import type { NextFunction, Request, Response } from "express";

// 4xx errors raised by middleware such as express.json() (body too large,
// malformed JSON). They carry `status` and `expose: true`; everything else
// is treated as a server error.
function clientErrorStatus(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  const { status, statusCode, expose } = err as {
    status?: unknown;
    statusCode?: unknown;
    expose?: unknown;
  };
  const code = typeof status === "number" ? status : statusCode;
  if (expose === true && typeof code === "number" && code >= 400 && code < 500) {
    return code;
  }
  return undefined;
}

/**
 * Global error handler. Register it with `app.use(errorHandler)` after all
 * routes; Express 5 forwards errors from async handlers here.
 * Client errors keep their status (413 "Payload too large", other 4xx
 * "Invalid input"); anything else is logged and answered with a 500.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) {
    console.error(err);
    next(err);
    return;
  }
  const clientStatus = clientErrorStatus(err);
  if (clientStatus) {
    res.status(clientStatus).json({
      error: clientStatus === 413 ? "Payload too large" : "Invalid input",
    });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
}
