import { z } from "zod";
import { createAuth } from "@/lib/auth-config";

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

const resetInputSchema = z
  .object({
    email: z.string().trim().pipe(z.email().max(254)),
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH)
      .max(MAX_PASSWORD_LENGTH)
      .refine((value) => value.trim().length > 0, {
        message: "Password cannot be only spaces.",
      }),
  })
  .strict();

/** Controlled, safe-to-display error thrown for validation or lookup failures. */
export class UserResetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserResetError";
  }
}

export type ResetInput = {
  email: string;
  password: string;
};

export type ResetResult = {
  email: string;
  revokedSessions: number;
};

export type DatabaseTarget = {
  host: string;
  database: string;
};

/** Rejects CLI arguments so credentials are never passed via argv (visible in ps and shell history). */
export function assertNoCliArgs(argv: readonly string[]): void {
  if (argv.length > 0) {
    throw new UserResetError(
      "Do not pass email or password as command-line arguments. Run `pnpm user:reset-password` and enter them at the prompt.",
    );
  }
}

/** Extracts only host and database name from DATABASE_URL so credentials are never printed. */
export function formatDatabaseTarget(databaseUrl: string): DatabaseTarget {
  let target: URL;
  try {
    target = new URL(databaseUrl);
  } catch {
    throw new UserResetError("DATABASE_URL is not a valid URL.");
  }
  const database = target.pathname.replace(/^\/+/, "");
  if (!target.hostname || !database) {
    throw new UserResetError("DATABASE_URL must include a host and database name.");
  }
  return { host: target.hostname, database };
}

export function parseResetInput(raw: {
  email: string;
  password: string;
  confirmPassword?: string;
}): ResetInput {
  const parsed = resetInputSchema.safeParse({
    email: raw.email,
    password: raw.password,
  });
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))].join(", ");
    throw new UserResetError(`Check these values and try again: ${fields}`);
  }
  if (raw.confirmPassword !== undefined && raw.password !== raw.confirmPassword) {
    throw new UserResetError("Passwords do not match. Try again.");
  }
  return {
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
  };
}

/**
 * Replaces an existing Owner's credential password using Better Auth's hasher and
 * atomically revokes all active sessions for that account. Leaves the user row
 * and all Library data untouched.
 */
export async function resetOwnerPassword(raw: ResetInput): Promise<ResetResult> {
  const { email, password } = parseResetInput(raw);

  const ctx = await createAuth().$context;
  const existing = await ctx.internalAdapter.findUserByEmail(email);
  if (!existing?.user) {
    throw new UserResetError("No account found for that email.");
  }

  const userId = existing.user.id;
  const credentialAccount = await ctx.internalAdapter.findCredentialAccount(userId);
  if (!credentialAccount) {
    throw new UserResetError("This account has no email-and-password sign-in to reset.");
  }

  // Hash outside the database transaction so scrypt CPU work never holds a connection open.
  const hash = await ctx.password.hash(password);

  const revokedSessions = await ctx.adapter.transaction(async (trx) => {
    const deleted = await trx.deleteMany({
      model: "session",
      where: [{ field: "userId", value: userId }],
    });
    const updated = await trx.updateMany({
      model: "account",
      where: [
        { field: "userId", value: userId },
        { field: "providerId", value: "credential" },
        { field: "accountId", value: userId },
      ],
      update: {
        password: hash,
        updatedAt: new Date(),
      },
    });
    if (updated !== 1) {
      throw new UserResetError("Could not update the account password.");
    }
    return deleted;
  });

  return {
    email: existing.user.email,
    revokedSessions,
  };
}
