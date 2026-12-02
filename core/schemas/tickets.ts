import { z } from "zod";

// Payload of POST /api/inbound-email: one parsed email. A future SendGrid or
// Mailgun adapter maps its provider's payload into this shape.
export const inboundEmailSchema = z.object({
  senderEmail: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Sender email is required")
    .pipe(z.email("Enter a valid sender email address")),
  senderName: z
    .string()
    .trim()
    .min(1, "Sender name is required")
    .max(200, "Sender name must be at most 200 characters"),
  subject: z
    .string()
    .trim()
    .max(998, "Subject must be at most 998 characters") // RFC 5322 line limit
    .optional()
    .transform((value) => value || "(no subject)"),
  text: z
    .string()
    .min(1, "Email body is required")
    .max(500_000, "Email body must be at most 500,000 characters"),
  // Optional HTML part of the email, stored as-is. Never render it unsanitized.
  html: z
    .string()
    .max(500_000, "HTML body must be at most 500,000 characters")
    .optional(),
  messageId: z
    .string()
    .trim()
    .min(1, "Message-ID must not be empty")
    .max(998, "Message-ID must be at most 998 characters")
    .optional(),
});

// What callers send (subject may be omitted).
export type InboundEmailInput = z.input<typeof inboundEmailSchema>;
// After parsing (subject is always a string).
export type InboundEmail = z.output<typeof inboundEmailSchema>;
