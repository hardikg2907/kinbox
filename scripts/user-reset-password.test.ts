import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db } from "@/db/client";
import { account, entries, session } from "@/db/schema";
import { createAuth } from "@/lib/auth-config";
import { entryRow, insertEntry, resetDatabase } from "@/test/db";
import { OWNER_A, OWNER_B } from "@/test/mocks";
import {
  UserResetError,
  assertNoCliArgs,
  formatDatabaseTarget,
  parseResetInput,
  resetOwnerPassword,
} from "./user-reset-password-core";

const DB_SCHEME = "postgresql://";

describe("assertNoCliArgs", () => {
  it("allows empty argv", () => {
    expect(() => assertNoCliArgs([])).not.toThrow();
  });

  it("rejects any CLI argument so credentials cannot leak via argv", () => {
    expect(() => assertNoCliArgs(["owner@example.test"])).toThrow(UserResetError);
    expect(() => assertNoCliArgs(["--password", "secret"])).toThrow(UserResetError);
  });
});

describe("formatDatabaseTarget", () => {
  it("extracts host and database name without credentials or query params", () => {
    const url = `${DB_SCHEME}owner:password@ep-example.neon.tech:5432/kinbox?sslmode=require`;
    expect(formatDatabaseTarget(url)).toEqual({
      host: "ep-example.neon.tech",
      database: "kinbox",
    });
  });

  it("rejects a URL missing a database name", () => {
    expect(() => formatDatabaseTarget(`${DB_SCHEME}owner:password@localhost:5432/`)).toThrow(
      UserResetError,
    );
  });
});

describe("parseResetInput", () => {
  it("trims and lowercases email and validates password bounds", () => {
    expect(
      parseResetInput({
        email: "  Owner@Example.TEST ",
        password: "valid-long-password-123",
        confirmPassword: "valid-long-password-123",
      }),
    ).toEqual({
      email: "owner@example.test",
      password: "valid-long-password-123",
    });
  });

  it("rejects short, overly long, or whitespace-only passwords", () => {
    expect(() =>
      parseResetInput({ email: "owner@example.test", password: "too-short" }),
    ).toThrow(/password/);
    expect(() =>
      parseResetInput({ email: "owner@example.test", password: "a".repeat(129) }),
    ).toThrow(/password/);
    expect(() =>
      parseResetInput({ email: "owner@example.test", password: " ".repeat(16) }),
    ).toThrow(/password/);
  });

  it("rejects invalid emails and mismatched confirmations", () => {
    expect(() =>
      parseResetInput({ email: "not-an-email", password: "valid-long-password-123" }),
    ).toThrow(/email/);
    expect(() =>
      parseResetInput({
        email: "owner@example.test",
        password: "valid-long-password-123",
        confirmPassword: "different-password-123",
      }),
    ).toThrow("Passwords do not match. Try again.");
  });
});

async function seedCredentialUser(userId: string, password: string): Promise<void> {
  const ctx = await createAuth().$context;
  const hash = await ctx.password.hash(password);
  await ctx.internalAdapter.linkAccount({
    userId,
    providerId: "credential",
    accountId: userId,
    password: hash,
  });
}

async function seedSession(userId: string, token: string): Promise<void> {
  const now = new Date();
  await db().insert(session).values({
    id: `sess-${token}`,
    userId,
    token,
    expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    createdAt: now,
    updatedAt: now,
  });
}

describe("resetOwnerPassword", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("replaces the password, revokes active sessions, and preserves Library data and other accounts", async () => {
    const oldPassword = "old-owner-password-1234";
    const newPassword = "new-owner-password-5678";
    const otherPassword = "other-owner-password-9999";

    await seedCredentialUser(OWNER_A.id, oldPassword);
    await seedCredentialUser(OWNER_B.id, otherPassword);
    await seedSession(OWNER_A.id, "token-a-1");
    await seedSession(OWNER_A.id, "token-a-2");
    await seedSession(OWNER_B.id, "token-b-1");

    const { entryId } = await insertEntry({ owner: OWNER_A, status: "watching", name: "Severance" });

    const result = await resetOwnerPassword({
      email: `  ${OWNER_A.id.toUpperCase()}@EXAMPLE.TEST `,
      password: newPassword,
    });

    expect(result).toEqual({
      email: `${OWNER_A.id}@example.test`,
      revokedSessions: 2,
    });

    const ctx = await createAuth().$context;
    const [ownerAAccount] = await db()
      .select()
      .from(account)
      .where(eq(account.userId, OWNER_A.id));
    expect(ownerAAccount?.password).toBeTruthy();
    expect(
      await ctx.password.verify({ hash: ownerAAccount!.password!, password: oldPassword }),
    ).toBe(false);
    expect(
      await ctx.password.verify({ hash: ownerAAccount!.password!, password: newPassword }),
    ).toBe(true);

    // Owner A's sessions are revoked; Owner B's session and password are untouched.
    const ownerASessions = await db()
      .select()
      .from(session)
      .where(eq(session.userId, OWNER_A.id));
    const ownerBSessions = await db()
      .select()
      .from(session)
      .where(eq(session.userId, OWNER_B.id));
    expect(ownerASessions).toHaveLength(0);
    expect(ownerBSessions).toHaveLength(1);

    // End-to-end Better Auth sign-in rejects the old password and accepts the new one.
    const auth = createAuth();
    await expect(
      auth.api.signInEmail({
        body: { email: `${OWNER_A.id}@example.test`, password: oldPassword },
      }),
    ).rejects.toThrow();
    const signedIn = await auth.api.signInEmail({
      body: { email: `${OWNER_A.id}@example.test`, password: newPassword },
    });
    expect(signedIn.user.id).toBe(OWNER_A.id);

    const [ownerBAccount] = await db()
      .select()
      .from(account)
      .where(eq(account.userId, OWNER_B.id));
    expect(
      await ctx.password.verify({ hash: ownerBAccount!.password!, password: otherPassword }),
    ).toBe(true);

    // Owner A's Library data is completely preserved.
    expect(await entryRow(entryId)).not.toBeNull();
    const allOwnerAEntries = await db()
      .select()
      .from(entries)
      .where(eq(entries.userId, OWNER_A.id));
    expect(allOwnerAEntries).toHaveLength(1);
  });

  it("rejects an unknown email without touching existing accounts or sessions", async () => {
    await seedCredentialUser(OWNER_A.id, "old-owner-password-1234");
    await seedSession(OWNER_A.id, "token-a-1");

    await expect(
      resetOwnerPassword({
        email: "missing@example.test",
        password: "new-owner-password-5678",
      }),
    ).rejects.toThrow("No account found for that email.");

    const sessions = await db().select().from(session).where(eq(session.userId, OWNER_A.id));
    expect(sessions).toHaveLength(1);
  });

  it("rejects an account with no credential provider without deleting its sessions", async () => {
    await seedSession(OWNER_A.id, "token-a-1");

    await expect(
      resetOwnerPassword({
        email: `${OWNER_A.id}@example.test`,
        password: "new-owner-password-5678",
      }),
    ).rejects.toThrow("This account has no email-and-password sign-in to reset.");

    const sessions = await db().select().from(session).where(eq(session.userId, OWNER_A.id));
    expect(sessions).toHaveLength(1);
  });
});
