import type { Request, Response } from "express";
import type { z } from "zod";

/**
 * Validate `req.body` against a zod schema (normally one from "core").
 * Returns the parsed data, or sends 400 `{ error: "Invalid input" }` and
 * returns `undefined`, in which case the handler must just return:
 *
 *   const data = parseBody(createUserSchema, req, res);
 *   if (!data) return;
 */
export function parseBody<T extends z.ZodType>(
  schema: T,
  req: Request,
  res: Response,
): z.output<T> | undefined {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return undefined;
  }
  return parsed.data;
}
