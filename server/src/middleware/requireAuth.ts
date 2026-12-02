import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth";

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });
  // Deleted users' sessions are revoked on delete; this is a backstop.
  if (!session || session.user.deletedAt) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  res.locals.session = session.session;
  res.locals.user = session.user;
  next();
}
