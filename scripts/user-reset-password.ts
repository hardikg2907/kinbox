import "./load-env";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { closeDb } from "@/db/client";
import { env } from "@/lib/env";
import { describeError } from "@/lib/log";
import {
  UserResetError,
  assertNoCliArgs,
  formatDatabaseTarget,
  parseResetInput,
  resetOwnerPassword,
} from "./user-reset-password-core";

async function ask(question: string, hidden = false): Promise<string> {
  if (!stdin.isTTY) {
    throw new UserResetError(
      "Interactive input requires a terminal. Run this from a terminal or pass OWNER_EMAIL and OWNER_PASSWORD via environment variables.",
    );
  }
  const rl = createInterface({ input: stdin, output: stdout, terminal: true });
  try {
    if (hidden) {
      // Keep the password off the screen and out of terminal scrollback.
      const write = (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput;
      (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (s: string) => {
        if (s.startsWith(question)) write.call(rl, question);
      };
    }
    const answer = await rl.question(question);
    if (hidden) stdout.write("\n");
    return answer;
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  assertNoCliArgs(process.argv.slice(2));

  let databaseUrl: string;
  try {
    databaseUrl = env().DATABASE_URL;
  } catch (error) {
    throw new UserResetError(
      error instanceof Error ? error.message : "Invalid or missing environment variables.",
    );
  }

  // Names the target (host and database only, never credentials) so a password is
  // never reset in the local database by mistake when production was meant.
  const target = formatDatabaseTarget(databaseUrl);
  stdout.write(`Resetting a password in database "${target.database}" on ${target.host}.\n`);

  const nonInteractive =
    process.env.OWNER_EMAIL !== undefined && process.env.OWNER_PASSWORD !== undefined;

  const email = process.env.OWNER_EMAIL ?? (await ask("Email: "));
  const password = process.env.OWNER_PASSWORD ?? (await ask("New password (12+ characters): ", true));
  const confirmPassword =
    process.env.OWNER_PASSWORD !== undefined
      ? undefined
      : await ask("Confirm new password: ", true);

  const validated = parseResetInput({ email, password, confirmPassword });

  if (!nonInteractive) {
    const confirmation = (
      await ask(
        `Reset password for ${validated.email} on ${target.host}/${target.database} and sign out all active sessions? (y/N): `,
      )
    )
      .trim()
      .toLowerCase();
    if (confirmation !== "y" && confirmation !== "yes") {
      stdout.write("Cancelled. Password was not changed.\n");
      return;
    }
  }

  const result = await resetOwnerPassword(validated);
  const sessionNote =
    result.revokedSessions === 1
      ? "1 active session signed out."
      : `${result.revokedSessions} active sessions signed out.`;
  stdout.write(`Password updated for ${result.email}. ${sessionNote}\n`);
}

main()
  .catch((error: unknown) => {
    const message =
      error instanceof UserResetError
        ? error.message
        : `Password reset failed (${describeError(error)}).`;
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
