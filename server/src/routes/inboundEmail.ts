import { createHash, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { inboundEmailSchema } from "core";
import { TicketStatus } from "../generated/prisma/client";
import { prisma } from "../lib/db";
import { parseBody } from "../lib/validate";

// Provider-neutral webhook: a mail service (or, later, a SendGrid/Mailgun
// adapter) POSTs one parsed email as JSON and we turn it into a ticket.
// Auth is a shared secret in the X-Inbound-Secret header, not a session.

const INBOUND_EMAIL_SECRET = process.env.INBOUND_EMAIL_SECRET;
if (!INBOUND_EMAIL_SECRET) {
  throw new Error("INBOUND_EMAIL_SECRET is not set");
}

// Hash both sides so timingSafeEqual always compares equal-length buffers.
const secretDigest = createHash("sha256").update(INBOUND_EMAIL_SECRET).digest();
function isValidSecret(value: unknown): boolean {
  if (typeof value !== "string" || value.length === 0) return false;
  return timingSafeEqual(
    createHash("sha256").update(value).digest(),
    secretDigest,
  );
}

const ticketSelect = { id: true, status: true, createdAt: true } as const;

export const inboundEmailRouter = Router();

// Mounted before the global 100kb express.json(), so this larger limit applies.
// Sized for text + html (up to 500k characters each).
inboundEmailRouter.post(
  "/",
  express.json({ limit: "2mb" }),
  async (req, res) => {
    if (!isValidSecret(req.get("x-inbound-secret"))) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const data = parseBody(inboundEmailSchema, req, res);
    if (!data) return;
    const { senderEmail, senderName, subject, text, html, messageId } = data;

    // Providers retry deliveries; the same Message-ID must not create a
    // second ticket.
    if (messageId) {
      const existing = await prisma.ticket.findUnique({
        where: { messageId },
        select: ticketSelect,
      });
      if (existing) {
        res.status(200).json({ ticket: existing });
        return;
      }
    }

    const ticket = await prisma.ticket.create({
      data: {
        subject,
        body: text,
        bodyHtml: html || null,
        senderEmail,
        senderName,
        messageId,
        status: TicketStatus.open,
      },
      select: ticketSelect,
    });
    res.status(201).json({ ticket });
  },
);
