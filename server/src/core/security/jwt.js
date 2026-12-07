import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { AppError } from "../errors/AppError.js";

export const JWT_CONFIG = Object.freeze({
  ALGORITHM: "HS256",
  ISSUER: "cadence-api",
  AUDIENCE: "cadence-client",
});

export function signAccessToken(
  userId,
  {
    secret = env.JWT_ACCESS_SECRET,
    ttlSeconds = env.JWT_ACCESS_TTL_SECONDS,
    tokenId = crypto.randomUUID(),
  } = {},
) {
  if (typeof userId !== "string" || userId.trim().length === 0) {
    throw new AppError(
      "Valid userId is required to sign access token",
      500,
      "AUTH_TOKEN_SIGN_ERROR",
    );
  }

  return jwt.sign(
    {
      sub: userId,
      jti: tokenId,
    },
    secret,
    {
      algorithm: JWT_CONFIG.ALGORITHM,
      issuer: JWT_CONFIG.ISSUER,
      audience: JWT_CONFIG.AUDIENCE,
      expiresIn: ttlSeconds,
    },
  );
}

export function verifyAccessToken(
  token,
  { secret = env.JWT_ACCESS_SECRET } = {},
) {
  if (typeof token !== "string" || token.trim().length === 0) {
    throw new AppError("Authentication required", 401, "AUTH_TOKEN_MISSING");
  }

  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: [JWT_CONFIG.ALGORITHM],
      issuer: JWT_CONFIG.ISSUER,
      audience: JWT_CONFIG.AUDIENCE,
    });

    if (
      !decoded ||
      typeof decoded !== "object" ||
      typeof decoded.sub !== "string" ||
      decoded.sub.trim().length === 0
    ) {
      throw new AppError(
        "Invalid authentication token",
        401,
        "AUTH_TOKEN_INVALID",
      );
    }

    return {
      userId: decoded.sub,
      tokenId: typeof decoded.jti === "string" ? decoded.jti : null,
      issuedAt: decoded.iat,
      expiresAt: decoded.exp,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }

    if (err?.name === "TokenExpiredError") {
      throw new AppError(
        "Session has expired. Please log in again.",
        401,
        "AUTH_TOKEN_EXPIRED",
      );
    }

    throw new AppError(
      "Invalid authentication token",
      401,
      "AUTH_TOKEN_INVALID",
    );
  }
}
