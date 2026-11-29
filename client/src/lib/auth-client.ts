import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// No baseURL: requests go to the same origin and the Vite dev server proxies /api to the server.
export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields({
      user: { role: { type: "string" } },
    }),
  ],
});

export const { signIn, signOut, useSession } = authClient;
