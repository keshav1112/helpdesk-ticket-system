import { z } from "zod";

// Mirrors the `Role` enum in server/prisma/schema.prisma; keep them in sync.
export const roleSchema = z.enum(["admin", "agent"]);
export const Role = roleSchema.enum;
export type Role = z.infer<typeof roleSchema>;

export const createUserSchema = z.object({
  name: z.string().trim().min(3, "Name must be at least 3 characters"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email is required")
    .pipe(z.email("Enter a valid email address")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters"),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

// Same as create, but the password is optional: empty or omitted means
// "keep the current password"; otherwise the create rules apply.
export const updateUserSchema = createUserSchema.extend({
  password: z
    .string()
    .max(128, "Password must be at most 128 characters")
    .refine((value) => value === "" || value.length >= 8, {
      error: "Password must be at least 8 characters",
    })
    .optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;
