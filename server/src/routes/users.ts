import { Router } from "express";
import { prisma } from "../lib/db";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";

export const usersRouter = Router();

// Admin only. Explicit `select` so credentials and tokens are never returned.
usersRouter.get("/", requireAuth, requireRole("admin"), async (_req, res) => {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  res.json({ users });
});
