import crypto from "node:crypto";
import argon2 from "argon2";
import { AppError } from "../errors/AppError.js";

export const PASSWORD_CONSTRAINTS = Object.freeze({
  MIN_LENGTH: 8,
  MAX_BYTES: 128,
});

export const PASSWORD_HASH_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 19_456, // 19 MiB — OWASP recommended baseline for web APIs
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
});

let dummyHashPromise = null;

function getDummyPasswordHash() {
  if (!dummyHashPromise) {
    const randomSecret = crypto.randomBytes(32).toString("hex");
    dummyHashPromise = argon2.hash(randomSecret, PASSWORD_HASH_OPTIONS);
  }
  return dummyHashPromise;
}

function assertValidPasswordInput(plainPassword) {
  if (typeof plainPassword !== "string") {
    throw new AppError(
      "Password must be a string",
      400,
      "INVALID_PASSWORD_TYPE",
    );
  }

  const byteLength = Buffer.byteLength(plainPassword, "utf8");

  if (byteLength === 0) {
    throw new AppError("Password cannot be empty", 400, "EMPTY_PASSWORD");
  }

  if (byteLength > PASSWORD_CONSTRAINTS.MAX_BYTES) {
    throw new AppError(
      `Password must not exceed ${PASSWORD_CONSTRAINTS.MAX_BYTES} bytes`,
      400,
      "PASSWORD_TOO_LONG",
    );
  }
}

export async function hashPassword(
  plainPassword,
  options = PASSWORD_HASH_OPTIONS,
) {
  assertValidPasswordInput(plainPassword);

  if (plainPassword.length < PASSWORD_CONSTRAINTS.MIN_LENGTH) {
    throw new AppError(
      `Password must be at least ${PASSWORD_CONSTRAINTS.MIN_LENGTH} characters`,
      400,
      "PASSWORD_TOO_SHORT",
    );
  }

  return argon2.hash(plainPassword, options);
}

export async function verifyPassword(storedHash, candidatePassword) {
  if (
    typeof candidatePassword !== "string" ||
    candidatePassword.length === 0 ||
    Buffer.byteLength(candidatePassword, "utf8") >
      PASSWORD_CONSTRAINTS.MAX_BYTES
  ) {
    return false;
  }

  const hasValidStoredHash =
    typeof storedHash === "string" && storedHash.startsWith("$argon2");

  if (!hasValidStoredHash) {
    // Burn equivalent Argon2id CPU/RAM even when the email does not exist
    // to prevent timing-based account enumeration on POST /api/v1/auth/login.
    const dummyHash = await getDummyPasswordHash();
    await argon2.verify(dummyHash, candidatePassword);
    return false;
  }

  try {
    return await argon2.verify(storedHash, candidatePassword);
  } catch {
    return false;
  }
}

export function needsPasswordRehash(
  storedHash,
  options = PASSWORD_HASH_OPTIONS,
) {
  if (typeof storedHash !== "string" || !storedHash.startsWith("$argon2")) {
    return true;
  }

  try {
    return argon2.needsRehash(storedHash, options);
  } catch {
    return true;
  }
}
