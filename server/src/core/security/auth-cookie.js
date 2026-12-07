import { env } from "../../config/env.js";

export function getAuthCookieOptions({
  isProduction = env.NODE_ENV === "production",
  ttlSeconds = env.JWT_ACCESS_TTL_SECONDS,
} = {}) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: ttlSeconds * 1000,
  };
}

export function setAuthCookie(
  res,
  token,
  {
    cookieName = env.AUTH_COOKIE_NAME,
    isProduction = env.NODE_ENV === "production",
    ttlSeconds = env.JWT_ACCESS_TTL_SECONDS,
  } = {},
) {
  const options = getAuthCookieOptions({ isProduction, ttlSeconds });
  res.cookie(cookieName, token, options);
}

export function clearAuthCookie(
  res,
  {
    cookieName = env.AUTH_COOKIE_NAME,
    isProduction = env.NODE_ENV === "production",
  } = {},
) {
  // Express requires matching path, httpOnly, secure, and sameSite
  // (without maxAge/expires) so browsers reliably delete the cookie.
  res.clearCookie(cookieName, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  });
}

export function extractAuthTokenFromRequest(
  req,
  { cookieName = env.AUTH_COOKIE_NAME } = {},
) {
  const rawToken = req?.cookies?.[cookieName];

  if (typeof rawToken !== "string") {
    return null;
  }

  const trimmed = rawToken.trim();
  return trimmed.length > 0 ? trimmed : null;
}
