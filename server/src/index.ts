import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { prisma } from "./lib/db";
import { auth, TRUSTED_ORIGIN } from "./lib/auth";
import { requireAuth } from "./middleware/requireAuth";
import { usersRouter } from "./routes/users";
import { inboundEmailRouter } from "./routes/inboundEmail";

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.disable("x-powered-by");
app.use(
  helmet({
    // HSTS on localhost makes browsers force https for other local apps.
    strictTransportSecurity: process.env.NODE_ENV === "production",
  }),
);
app.use(cors({ origin: TRUSTED_ORIGIN, credentials: true }));

// Must be mounted before express.json()
app.all("/api/auth/{*any}", toNodeHandler(auth));

// Has its own larger JSON body limit, so it must also come before express.json().
app.use("/api/inbound-email", inboundEmailRouter);

app.use(express.json({ limit: "100kb" }));

app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});

app.get("/api/me", requireAuth, (_req, res) => {
  res.json(res.locals.user);
});

app.use("/api/users", usersRouter);

// Must be registered after all routes. Express 5 forwards async handler errors here.
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  console.error(err);
  if (res.headersSent) {
    next(err);
    return;
  }
  res.status(500).json({ error: "Internal server error" });
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
