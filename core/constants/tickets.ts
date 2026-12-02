import { z } from "zod";

// Mirror the `TicketStatus` and `TicketCategory` enums in
// server/prisma/schema.prisma; keep them in sync.
export const ticketStatusSchema = z.enum(["open", "resolved", "closed"]);
export const TicketStatus = ticketStatusSchema.enum;
export type TicketStatus = z.infer<typeof ticketStatusSchema>;

export const ticketCategorySchema = z.enum([
  "general_question",
  "technical_question",
  "refund_request",
]);
export const TicketCategory = ticketCategorySchema.enum;
export type TicketCategory = z.infer<typeof ticketCategorySchema>;
