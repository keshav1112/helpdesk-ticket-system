import { hashPassword } from "better-auth/crypto";
import { Role } from "../src/generated/prisma/client";
import { prisma } from "../src/lib/db";

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in .env",
    );
  }

  // Signup is disabled, so write the user + credential account directly.
  // Idempotent: keeps an existing password, but repairs a missing role/account.
  const hashedPassword = await hashPassword(password);
  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email },
      update: { role: Role.admin },
      create: {
        id: crypto.randomUUID(),
        name: "Admin",
        email,
        emailVerified: true,
        role: Role.admin,
      },
    });

    const account = await tx.account.findFirst({
      where: { userId: user.id, providerId: "credential" },
    });
    if (account) return false;

    await tx.account.create({
      data: {
        id: crypto.randomUUID(),
        accountId: user.id,
        providerId: "credential",
        userId: user.id,
        password: hashedPassword,
      },
    });
    return true;
  });
  console.log(
    created
      ? `Admin user ${email} created.`
      : `Admin user ${email} already exists — left unchanged.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
