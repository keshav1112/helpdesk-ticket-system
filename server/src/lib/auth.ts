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
  // Rate limiting is off outside production by default; enable it explicitly
  // so login brute-force protection doesn't depend on NODE_ENV.
  // In-memory storage (single instance). Behind a reverse proxy, also set
  // `advanced.ipAddress.ipAddressHeaders` to the header your proxy sets,
  // otherwise all clients share the proxy's IP.
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
});
