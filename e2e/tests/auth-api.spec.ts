import { expect, test } from "@playwright/test";
import { admin, agent, apiSignIn, apiUrl, originHeaders } from "../fixtures/auth";

const me = (cookie: string) => ({ headers: { Cookie: cookie } });

test.describe("GET /api/me", () => {
  test("returns 401 without a session", async ({ request }) => {
    const res = await request.get(`${apiUrl}/api/me`);
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  test("returns 401 with a bogus session cookie", async ({ request }) => {
    const res = await request.get(`${apiUrl}/api/me`, {
      headers: { Cookie: "better-auth.session_token=bogus.value" },
    });
    expect(res.status()).toBe(401);
  });

  test("returns the admin user without secret fields", async ({ request }) => {
    const cookie = await apiSignIn(request, admin);
    const res = await request.get(`${apiUrl}/api/me`, me(cookie));
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ email: admin.email, role: "admin" });
    const text = JSON.stringify(body).toLowerCase();
    expect(text).not.toContain("password");
    expect(text).not.toContain(admin.password.toLowerCase());
    expect(body).not.toHaveProperty("token");
  });

  test("returns role agent for the agent user", async ({ request }) => {
    const cookie = await apiSignIn(request, agent);
    const res = await request.get(`${apiUrl}/api/me`, me(cookie));
    expect((await res.json()).role).toBe("agent");
  });
});

test.describe("POST /api/auth/sign-in/email", () => {
  test("wrong password returns 401", async ({ request }) => {
    const res = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
      headers: originHeaders,
      data: { email: admin.email, password: "wrong-password-123" },
    });
    expect(res.status()).toBe(401);
    expect(res.headers()["set-cookie"]).toBeUndefined();
  });

  test("unknown user and wrong password give identical responses", async ({ request }) => {
    const wrong = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
      headers: originHeaders,
      data: { email: admin.email, password: "wrong-password-123" },
    });
    const unknown = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
      headers: originHeaders,
      data: { email: "ghost@e2e.test", password: "wrong-password-123" },
    });
    expect(unknown.status()).toBe(wrong.status());
    expect(await unknown.json()).toEqual(await wrong.json());
  });

  for (const [name, data] of [
    ["empty object", {}],
    ["missing password", { email: "a@b.co" }],
    ["non-string fields", { email: 123, password: { $ne: null } }],
    ["invalid email", { email: "nope", password: "x" }],
  ] as const) {
    test(`malformed body (${name}) is a 4xx, not a 500`, async ({ request }) => {
      const res = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
        headers: originHeaders,
        data,
      });
      expect(res.status()).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
    });
  }

  test("invalid JSON body is not a 500", async ({ request }) => {
    const res = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
      headers: { ...originHeaders, "Content-Type": "application/json" },
      data: "{not json",
    });
    expect(res.status()).toBeLessThan(500);
    expect(res.status()).toBeGreaterThanOrEqual(400);
  });

  test.skip("cookie-bearing requests from an untrusted origin are rejected (CSRF)", () => {
    // Better Auth sets skipOriginCheck when NODE_ENV=test, so this cannot be verified here.
  });

  test("session cookie is HttpOnly with SameSite and Path=/", async ({ request }) => {
    const res = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
      headers: originHeaders,
      data: admin,
    });
    const cookies = res
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .map((h) => h.value);
    const session = cookies.find((c) => c.includes("session_token"));
    expect(session).toBeDefined();
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=(Lax|Strict)/i);
    expect(session).toMatch(/Path=\//i);
  });
});

test.describe("sign-up and role escalation", () => {
  test("sign-up endpoint is rejected and creates no user", async ({ request }) => {
    const email = "new-user@e2e.test";
    const res = await request.post(`${apiUrl}/api/auth/sign-up/email`, {
      headers: originHeaders,
      data: { email, password: "some-password-123", name: "New" },
    });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect(res.headers()["set-cookie"]).toBeUndefined();

    const login = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
      headers: originHeaders,
      data: { email, password: "some-password-123" },
    });
    expect(login.status()).toBe(401);
  });

  test("sign-up with role=admin does not create an admin", async ({ request }) => {
    const email = "sneaky@e2e.test";
    const res = await request.post(`${apiUrl}/api/auth/sign-up/email`, {
      headers: originHeaders,
      data: { email, password: "some-password-123", name: "Sneaky", role: "admin" },
    });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    const login = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
      headers: originHeaders,
      data: { email, password: "some-password-123" },
    });
    expect(login.status()).toBe(401);
  });

  test("agent cannot promote self via update-user", async ({ request }) => {
    const cookie = await apiSignIn(request, agent);
    const res = await request.post(`${apiUrl}/api/auth/update-user`, {
      headers: { ...originHeaders, Cookie: cookie },
      data: { role: "admin", name: "Agent" },
    });
    expect(res.status()).toBeLessThan(500);
    const body = await request.get(`${apiUrl}/api/me`, me(cookie));
    expect((await body.json()).role).toBe("agent");
  });

  test("role in the sign-in body does not elevate an agent", async ({ request }) => {
    const res = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
      headers: originHeaders,
      data: { ...agent, role: "admin" },
    });
    expect(res.status()).toBeLessThan(500);
    const cookie = res
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .map((h) => h.value.split(";")[0])
      .join("; ");
    const body = await request.get(`${apiUrl}/api/me`, me(cookie));
    expect((await body.json()).role).toBe("agent");
  });

  test("client-supplied role header or query does not elevate privileges", async ({ request }) => {
    const cookie = await apiSignIn(request, agent);
    const res = await request.get(`${apiUrl}/api/me?role=admin`, {
      headers: { Cookie: cookie, "X-User-Role": "admin", "X-Role": "admin" },
    });
    expect((await res.json()).role).toBe("agent");
  });
});

test.describe("sign out", () => {
  test("sign-out invalidates the session server-side", async ({ request }) => {
    const cookie = await apiSignIn(request, admin);
    expect((await request.get(`${apiUrl}/api/me`, me(cookie))).status()).toBe(200);

    const out = await request.post(`${apiUrl}/api/auth/sign-out`, {
      headers: { ...originHeaders, Cookie: cookie },
      data: {},
    });
    expect(out.status()).toBe(200);

    // Replaying the old cookie must fail.
    expect((await request.get(`${apiUrl}/api/me`, me(cookie))).status()).toBe(401);
  });

  test("signing out one session leaves another session of the same user valid", async ({ request }) => {
    const a = await apiSignIn(request, agent);
    const b = await apiSignIn(request, agent);
    await request.post(`${apiUrl}/api/auth/sign-out`, {
      headers: { ...originHeaders, Cookie: a },
      data: {},
    });
    expect((await request.get(`${apiUrl}/api/me`, me(a))).status()).toBe(401);
    expect((await request.get(`${apiUrl}/api/me`, me(b))).status()).toBe(200);
  });
});

test.describe("admin-only API routes: GET /api/users", () => {
  const url = `${apiUrl}/api/users`;

  test("returns 401 without a session", async ({ request }) => {
    const res = await request.get(url);
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  test("returns 403 for an agent", async ({ request }) => {
    const cookie = await apiSignIn(request, agent);
    const res = await request.get(url, me(cookie));
    expect(res.status()).toBe(403);
    expect(await res.json()).not.toHaveProperty("users");
  });

  test("returns 200 with the seeded admin and agent for an admin", async ({ request }) => {
    const cookie = await apiSignIn(request, admin);
    const res = await request.get(url, me(cookie));
    expect(res.status()).toBe(200);
    const { users } = await res.json();
    expect(users).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ email: admin.email, role: "admin" }),
        expect.objectContaining({ email: agent.email, role: "agent" }),
      ]),
    );
  });

  test("exposes only whitelisted fields and orders by createdAt ascending", async ({ request }) => {
    const cookie = await apiSignIn(request, admin);
    const { users } = await (await request.get(url, me(cookie))).json();
    expect(users.length).toBeGreaterThanOrEqual(2);
    for (const u of users) {
      expect(Object.keys(u).sort()).toEqual(["createdAt", "email", "id", "name", "role"]);
    }
    const times = users.map((u: { createdAt: string }) => Date.parse(u.createdAt));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });
});
