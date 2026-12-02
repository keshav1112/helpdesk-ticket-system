import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { testEnv } from "../env";
import { apiUrl } from "../fixtures/auth";

const url = `${apiUrl}/api/inbound-email`;
const secretHeader = { "X-Inbound-Secret": testEnv.inboundEmailSecret };

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    senderEmail: "customer@example.com",
    senderName: "Casey Customer",
    subject: "Where is my order?",
    text: "Hello, my order has not arrived yet.",
    messageId: `<${randomUUID()}@e2e.test>`,
    ...overrides,
  };
}

async function findTicket(id: number) {
  const client = new pg.Client({ connectionString: testEnv.databaseUrl });
  await client.connect();
  try {
    const { rows } = await client.query(
      `SELECT subject, body, "senderEmail", "senderName", status FROM ticket WHERE id = $1`,
      [id],
    );
    return rows[0];
  } finally {
    await client.end();
  }
}

test.describe("POST /api/inbound-email", () => {
  test("creates an open ticket from a valid email", async ({ request }) => {
    const res = await request.post(url, {
      headers: secretHeader,
      data: validBody({ senderEmail: "  Mixed.Case@Example.COM " }),
    });
    expect(res.status()).toBe(201);
    const { ticket } = await res.json();
    expect(Number.isInteger(ticket.id)).toBe(true);
    expect(ticket.status).toBe("open");
    expect(Number.isNaN(Date.parse(ticket.createdAt))).toBe(false);

    const row = await findTicket(ticket.id);
    expect(row).toMatchObject({
      senderEmail: "mixed.case@example.com",
      senderName: "Casey Customer",
      subject: "Where is my order?",
      status: "open",
    });
  });

  test("is idempotent for a repeated messageId", async ({ request }) => {
    const data = validBody();
    const first = await request.post(url, { headers: secretHeader, data });
    expect(first.status()).toBe(201);
    const second = await request.post(url, { headers: secretHeader, data });
    expect(second.status()).toBe(200);
    expect((await second.json()).ticket.id).toBe((await first.json()).ticket.id);
  });

  test("rejects a missing secret with 401", async ({ request }) => {
    const res = await request.post(url, { data: validBody() });
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  test("rejects a wrong secret with 401", async ({ request }) => {
    const res = await request.post(url, {
      headers: { "X-Inbound-Secret": "wrong-secret" },
      data: validBody(),
    });
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  const invalidBodies: Array<[string, Record<string, unknown>]> = [
    ["missing senderName", { senderName: undefined }],
    ["blank senderName", { senderName: "   " }],
    ["invalid senderEmail", { senderEmail: "not-an-email" }],
    ["missing text", { text: undefined }],
  ];
  for (const [title, overrides] of invalidBodies) {
    test(`rejects ${title} with 400`, async ({ request }) => {
      const res = await request.post(url, {
        headers: secretHeader,
        data: validBody(overrides),
      });
      expect(res.status()).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid input" });
    });
  }

  test("accepts an email without a subject", async ({ request }) => {
    const res = await request.post(url, {
      headers: secretHeader,
      data: validBody({ subject: undefined }),
    });
    expect(res.status()).toBe(201);
    const { ticket } = await res.json();
    expect((await findTicket(ticket.id)).subject).toBe("(no subject)");
  });
});
