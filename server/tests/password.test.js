import { describe, it } from "node:test";
import assert from "node:assert/strict";
import argon2 from "argon2";
import {
  PASSWORD_CONSTRAINTS,
  PASSWORD_HASH_OPTIONS,
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
} from "../src/core/security/password.js";
import { AppError } from "../src/core/errors/AppError.js";

describe("Password Hashing (core/security/password.js)", () => {
  it("1. hashes a valid password into a PHC argon2id string compatible with users.password_hash", async () => {
    const plain = "Cadence!Focus2026";
    const hash = await hashPassword(plain);

    assert.equal(typeof hash, "string");
    assert.notEqual(hash, plain);
    assert.ok(hash.startsWith("$argon2id$v=19$"));
    assert.ok(
      hash.includes(
        `m=${PASSWORD_HASH_OPTIONS.memoryCost},t=${PASSWORD_HASH_OPTIONS.timeCost},p=${PASSWORD_HASH_OPTIONS.parallelism}`,
      ),
    );
    assert.ok(hash.length >= 20);
  });

  it("2. generates a unique random salt for identical passwords and verifies both", async () => {
    const plain = "same-password-twice";
    const hashA = await hashPassword(plain);
    const hashB = await hashPassword(plain);

    assert.notEqual(
      hashA,
      hashB,
      "Two hashes of the same password must never match",
    );
    assert.equal(await verifyPassword(hashA, plain), true);
    assert.equal(await verifyPassword(hashB, plain), true);
  });

  it("3. rejects wrong passwords and preserves leading/trailing spaces and Unicode", async () => {
    const passphrase = "  focus mode 🧠 2026  ";
    const hash = await hashPassword(passphrase);

    assert.equal(await verifyPassword(hash, passphrase), true);
    assert.equal(await verifyPassword(hash, passphrase.trim()), false);
    assert.equal(await verifyPassword(hash, "wrong-password"), false);
  });

  it("4. does not suffer from bcrypt 72-byte silent truncation (verifies up to 128 bytes)", async () => {
    const prefix = "a".repeat(80);
    const hash = await hashPassword(`${prefix}SECRET_A`);

    assert.equal(await verifyPassword(hash, `${prefix}SECRET_A`), true);
    assert.equal(await verifyPassword(hash, `${prefix}SECRET_B`), false);
  });

  it("5. rejects invalid password inputs on hashPassword with operational AppError 400", async () => {
    await assert.rejects(
      () => hashPassword(12345678),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 400 &&
        err.errorCode === "INVALID_PASSWORD_TYPE",
    );

    await assert.rejects(
      () => hashPassword(""),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 400 &&
        err.errorCode === "EMPTY_PASSWORD",
    );

    await assert.rejects(
      () => hashPassword("short7!"),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 400 &&
        err.errorCode === "PASSWORD_TOO_SHORT",
    );

    await assert.rejects(
      () => hashPassword("x".repeat(PASSWORD_CONSTRAINTS.MAX_BYTES + 1)),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 400 &&
        err.errorCode === "PASSWORD_TOO_LONG",
    );
  });

  it("6. returns false safely for null/missing user hashes and malformed hashes (timing guard)", async () => {
    assert.equal(await verifyPassword(null, "any-candidate-password"), false);
    assert.equal(
      await verifyPassword(undefined, "any-candidate-password"),
      false,
    );
    assert.equal(
      await verifyPassword(
        "$argon2id$corrupted-string",
        "any-candidate-password",
      ),
      false,
    );
    assert.equal(
      await verifyPassword("not-a-hash-at-all", "any-candidate-password"),
      false,
    );
    assert.equal(
      await verifyPassword("$argon2id$v=19$m=19456,t=2,p=1$bad", ""),
      false,
    );
  });

  it("7. detects when an older hash needs transparent rehashing after cost upgrades", async () => {
    const currentHash = await hashPassword("upgrade-check-pass");
    assert.equal(needsPasswordRehash(currentHash), false);

    const legacyWeakHash = await argon2.hash("upgrade-check-pass", {
      type: argon2.argon2id,
      memoryCost: 8_192,
      timeCost: 1,
      parallelism: 1,
    });

    assert.equal(needsPasswordRehash(legacyWeakHash), true);
    assert.equal(needsPasswordRehash("corrupted-hash"), true);
  });
});
