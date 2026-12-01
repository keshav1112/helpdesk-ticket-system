import { Router } from "express";
import { hashPassword } from "better-auth/crypto";
import { createUserSchema } from "core";
import { Role } from "../generated/prisma/client";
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

// Admin only. Sign-up is disabled in Better Auth, so write the user + credential
// account directly (same approach as prisma/seed.ts). New users are always agents.
usersRouter.post("/", requireAuth, requireRole("admin"), async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  const { name, email, password } = parsed.data;

  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    res.status(409).json({ error: "A user with this email already exists" });
    return;
  }

  const hashedPassword = await hashPassword(password);
  const id = crypto.randomUUID();
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { id, name, email, emailVerified: true, role: Role.agent },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    await tx.account.create({
      data: {
        id: crypto.randomUUID(),
        accountId: id,
        providerId: "credential",
        userId: id,
        password: hashedPassword,
      },
    });
    return created;
  });
  res.status(201).json({ user });
});
