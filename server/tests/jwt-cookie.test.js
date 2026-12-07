import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import cookieParser from "cookie-parser";
import {
  JWT_CONFIG,
  signAccessToken,
  verifyAccessToken,
} from "../src/core/security/jwt.js";
import {
  getAuthCookieOptions,
  setAuthCookie,
  clearAuthCookie,
  extractAuthTokenFromRequest,
} from "../src/core/security/auth-cookie.js";
import { AppError } from "../src/core/errors/AppError.js";
import { env } from "../src/config/env.js";

function startServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
      });
    });
  });
}

function stopServer(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe("JWT Access Tokens (core/security/jwt.js)", () => {
  const userId = "550e8400-e29b-41d4-a716-446655440000";

  it("1. signs and verifies a valid HS256 JWT with minimal claims (sub, jti, iss, aud, exp)", () => {
    const token = signAccessToken(userId, { ttlSeconds: 3600 });
    const [headerB64, payloadB64] = token.split(".");
    const header = JSON.parse(
      Buffer.from(headerB64, "base64url").toString("utf8"),
    );
    const payload = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    );

    assert.equal(header.alg, JWT_CONFIG.ALGORITHM);
    assert.equal(payload.sub, userId);
    assert.equal(payload.iss, JWT_CONFIG.ISSUER);
    assert.equal(payload.aud, JWT_CONFIG.AUDIENCE);
    assert.equal(payload.exp - payload.iat, 3600);
    assert.equal(payload.password_hash, undefined);

    const verified = verifyAccessToken(token);
    assert.equal(verified.userId, userId);
    assert.equal(typeof verified.tokenId, "string");
  });

  it("2. rejects tampered tokens, wrong secrets, and alg:none forgeries with 401 AUTH_TOKEN_INVALID", () => {
    const validToken = signAccessToken(userId);
    const [h, p, s] = validToken.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ sub: "00000000-0000-0000-0000-000000000000" }),
    ).toString("base64url");
    const tamperedToken = `${h}.${tamperedPayload}.${s}`;

    assert.throws(
      () => verifyAccessToken(tamperedToken),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 401 &&
        err.errorCode === "AUTH_TOKEN_INVALID",
    );

    assert.throws(
      () =>
        verifyAccessToken(validToken, {
          secret: "a-completely-different-secret-over-32-chars",
        }),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 401 &&
        err.errorCode === "AUTH_TOKEN_INVALID",
    );

    const algNoneHeader = Buffer.from(
      JSON.stringify({ alg: "none", typ: "JWT" }),
    ).toString("base64url");
    const algNonePayload = Buffer.from(
      JSON.stringify({
        sub: userId,
        iss: JWT_CONFIG.ISSUER,
        aud: JWT_CONFIG.AUDIENCE,
      }),
    ).toString("base64url");

    assert.throws(
      () => verifyAccessToken(`${algNoneHeader}.${algNonePayload}.`),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 401 &&
        err.errorCode === "AUTH_TOKEN_INVALID",
    );
  });

  it("3. rejects expired tokens with 401 AUTH_TOKEN_EXPIRED and missing tokens with AUTH_TOKEN_MISSING", () => {
    const expiredToken = signAccessToken(userId, { ttlSeconds: -10 });

    assert.throws(
      () => verifyAccessToken(expiredToken),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 401 &&
        err.errorCode === "AUTH_TOKEN_EXPIRED",
    );

    for (const empty of [null, undefined, "", "   "]) {
      assert.throws(
        () => verifyAccessToken(empty),
        (err) =>
          err instanceof AppError &&
          err.statusCode === 401 &&
          err.errorCode === "AUTH_TOKEN_MISSING",
      );
    }
  });
});

describe("Auth Cookie Policy & HTTP Round-Trip (core/security/auth-cookie.js)", () => {
  const userId = "550e8400-e29b-41d4-a716-446655440000";
  let server;
  let baseUrl;

  before(async () => {
    const app = express();
    app.use(cookieParser());

    app.post("/test/login", (req, res) => {
      const token = signAccessToken(userId);
      setAuthCookie(res, token);
      res.status(200).json({ ok: true });
    });

    app.get("/test/me", (req, res) => {
      const token = extractAuthTokenFromRequest(req);
      const session = verifyAccessToken(token);
      res.status(200).json({ userId: session.userId });
    });

    app.post("/test/logout", (req, res) => {
      clearAuthCookie(res);
      res.status(200).json({ ok: true });
    });

    const started = await startServer(app);
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await stopServer(server);
  });

  it("4. enforces HttpOnly, SameSite=Lax, Path=/, and toggles Secure strictly for production", () => {
    const devOpts = getAuthCookieOptions({
      isProduction: false,
      ttlSeconds: 3600,
    });
    assert.deepEqual(devOpts, {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
      maxAge: 3_600_000,
    });

    const prodOpts = getAuthCookieOptions({
      isProduction: true,
      ttlSeconds: 3600,
    });
    assert.equal(prodOpts.httpOnly, true);
    assert.equal(prodOpts.secure, true);
    assert.equal(prodOpts.sameSite, "lax");
    assert.equal(prodOpts.path, "/");
    assert.equal(prodOpts.maxAge, 3_600_000);
  });

  it("5. sets HttpOnly SameSite=Lax cookie on login, verifies it on /me, and clears it on logout", async () => {
    const loginRes = await fetch(`${baseUrl}/test/login`, { method: "POST" });
    assert.equal(loginRes.status, 200);

    const setCookieHeader = loginRes.headers.get("set-cookie");
    assert.ok(setCookieHeader, "Expected Set-Cookie header on login");
    assert.match(setCookieHeader, new RegExp(`^${env.AUTH_COOKIE_NAME}=`));
    assert.match(setCookieHeader, /HttpOnly/i);
    assert.match(setCookieHeader, /SameSite=Lax/i);
    assert.match(setCookieHeader, /Path=\//i);
    assert.match(
      setCookieHeader,
      new RegExp(`Max-Age=${env.JWT_ACCESS_TTL_SECONDS}`, "i"),
    );

    const cookiePair = setCookieHeader.split(";")[0];

    const meRes = await fetch(`${baseUrl}/test/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.equal(meBody.userId, userId);

    const logoutRes = await fetch(`${baseUrl}/test/logout`, { method: "POST" });
    assert.equal(logoutRes.status, 200);

    const clearHeader = logoutRes.headers.get("set-cookie");
    assert.ok(clearHeader, "Expected Set-Cookie clear header on logout");
    assert.match(clearHeader, new RegExp(`^${env.AUTH_COOKIE_NAME}=;`));
    assert.match(clearHeader, /Expires=Thu, 01 Jan 1970 00:00:00 GMT/i);
    assert.match(clearHeader, /HttpOnly/i);
    assert.match(clearHeader, /SameSite=Lax/i);
  });
});
