import { Router } from "express";
import { hashPassword } from "better-auth/crypto";
import { createUserSchema, updateUserSchema } from "core";
import { Role } from "../generated/prisma/client";
import { prisma } from "../lib/db";
import { parseBody } from "../lib/validate";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";

export const usersRouter = Router();

// Admin only. Explicit `select` so credentials and tokens are never returned.
usersRouter.get("/", requireAuth, requireRole("admin"), async (_req, res) => {
  const users = await prisma.user.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  res.json({ users });
});

// Admin only. Sign-up is disabled in Better Auth, so write the user + credential
// account directly (same approach as prisma/seed.ts). New users are always agents.
usersRouter.post("/", requireAuth, requireRole("admin"), async (req, res) => {
  const data = parseBody(createUserSchema, req, res);
  if (!data) return;
  const { name, email, password } = data;

  // Soft-deleted users keep their row (and email), so this also blocks reusing
  // a deleted user's email.
  if (
    await prisma.user.findUnique({ where: { email }, select: { id: true } })
  ) {
    res.status(409).json({ error: "A user with this email already exists" });
    return;
  }

  const hashedPassword = await hashPassword(password);
  const id = crypto.randomUUID();
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { id, name, email, emailVerified: true, role: Role.agent },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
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

// Admin only. Password is optional: only when provided is it changed (and the
// user's other sessions are revoked). Role is never editable here.
usersRouter.patch<{ id: string }>(
  "/:id",
  requireAuth,
  requireRole("admin"),
  async (req, res) => {
    const data = parseBody(updateUserSchema, req, res);
    if (!data) return;
    const { name, email, password } = data;
    const id = req.params.id;

    if (
      !(await prisma.user.findUnique({
        where: { id, deletedAt: null },
        select: { id: true },
      }))
    ) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const emailOwner = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (emailOwner && emailOwner.id !== id) {
      res.status(409).json({ error: "A user with this email already exists" });
      return;
    }

    const hashedPassword = password ? await hashPassword(password) : undefined;
    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { name, email },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });
      if (hashedPassword) {
        const { count } = await tx.account.updateMany({
          where: { userId: id, providerId: "credential" },
          data: { password: hashedPassword },
        });
        if (count === 0) {
          await tx.account.create({
            data: {
              id: crypto.randomUUID(),
              accountId: id,
              providerId: "credential",
              userId: id,
              password: hashedPassword,
            },
          });
        }
        // Sign the user out everywhere else, but keep the admin's own current session.
        await tx.session.deleteMany({
          where: { userId: id, id: { not: res.locals.session.id } },
        });
      }
      return updated;
    });
    res.json({ user });
  },
);

// Admin only. Soft delete: the row is kept with `deletedAt` set, hidden from the
// API, the user's sessions are revoked, and their tickets are unassigned.
// Sign-in is blocked by the session hook in lib/auth.ts. Admins can never be deleted (this also covers self-deletion).
usersRouter.delete<{ id: string }>(
  "/:id",
  requireAuth,
  requireRole("admin"),
  async (req, res) => {
    const id = req.params.id;
    const user = await prisma.user.findUnique({
      where: { id, deletedAt: null },
      select: { role: true },
    });
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    if (user.role === Role.admin) {
      res.status(403).json({ error: "Admin users cannot be deleted" });
      return;
    }

    // Soft delete keeps the row, so the FK's SetNull never fires: unassign
    // the user's tickets here so they go back to the unassigned pool.
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { deletedAt: new Date() } }),
      prisma.session.deleteMany({ where: { userId: id } }),
      prisma.ticket.updateMany({
        where: { assignedToId: id },
        data: { assignedToId: null },
      }),
    ]);
    res.status(204).end();
  },
);
