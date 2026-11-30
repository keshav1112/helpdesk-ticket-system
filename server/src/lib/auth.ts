import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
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
        type: ["admin", "agent"],
        required: false,
        defaultValue: "agent",
        input: false, // never settable from client input
      },
    },
  },
  trustedOrigins: [TRUSTED_ORIGIN],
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
