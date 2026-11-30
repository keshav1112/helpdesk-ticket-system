import type { NextFunction, Request, Response } from "express";

/**
 * Restrict a route to users with one of the given roles.
 * Must run after `requireAuth` (which populates `res.locals.user`).
 * Fails closed: a missing user or role yields 403.
 */
export function requireRole(...roles: string[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const role = res.locals.user?.role;
    if (typeof role !== "string" || !roles.includes(role)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    next();
  };
}
