import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { Role } from "../generated/prisma/client";
import { prisma } from "./db";

export const TRUSTED_ORIGIN = process.env.TRUSTED_ORIGIN;
if (!TRUSTED_ORIGIN) {
  throw new Error("TRUSTED_ORIGIN is not set");
}

export const auth = betterAuth({
  basePath: "/api/auth",
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true, disableSignUp: true },
  user: {
    additionalFields: {
      role: {
        type: [Role.admin, Role.agent],
        // The column is non-null with a default, so every user has a role.
        required: true,
        defaultValue: Role.agent,
        input: false, // never settable from client input
      },
      // Soft delete marker (see DELETE /api/users/:id). Registered so it's
      // typed on session.user; never settable through Better Auth endpoints.
      deletedAt: {
        type: "date",
        required: false,
        input: false,
      },
    },
  },
  trustedOrigins: [TRUSTED_ORIGIN],
  databaseHooks: {
    session: {
      create: {
        // Soft-deleted users cannot sign in. Same message as a wrong password,
        // so sign-in doesn't reveal that the account exists.
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { deletedAt: true },
          });
          if (!user || user.deletedAt) {
            throw new APIError("UNAUTHORIZED", {
              message: "Invalid email or password",
            });
          }
        },
      },
    },
  },
  // Login brute-force protection. In-memory storage (single instance). Behind a reverse proxy, also set
  // `advanced.ipAddress.ipAddressHeaders` to the header your proxy sets,
  // otherwise all clients share the proxy's IP.
  rateLimit: {
    // Only enforced in production; dev and the Playwright suite (NODE_ENV=test)
    // log in repeatedly.
    enabled: process.env.NODE_ENV === "production",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
});
