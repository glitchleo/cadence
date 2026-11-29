import { env } from "../../config/env.js";
import { AppError } from "../errors/AppError.js";
import { logger } from "../logger.js";

function normalizeError(err) {
  if (err instanceof AppError) {
    return err;
  }

  if (err.type === "entity.too.large" || err.status === 413) {
    return new AppError(
      `Request payload exceeds maximum allowed size (${env.BODY_LIMIT})`,
      413,
      "PAYLOAD_TOO_LARGE",
    );
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return new AppError("Malformed JSON in request body", 400, "INVALID_JSON");
  }

  if (err.code === "23505") {
    return new AppError(
      "Resource already exists with the provided unique value",
      409,
      "UNIQUE_VIOLATION",
    );
  }

  if (err.code === "22P02") {
    return new AppError(
      "Invalid identifier or parameter syntax",
      400,
      "INVALID_PARAMETER",
    );
  }

  return err;
}

export function notFoundHandler(req, res, next) {
  next(
    new AppError(
      `Route ${req.method} ${req.originalUrl} not found`,
      404,
      "ROUTE_NOT_FOUND",
    ),
  );
}

export function globalErrorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const normalized = normalizeError(err);
  const isOperational = Boolean(normalized.isOperational);
  const statusCode =
    Number.isInteger(normalized.statusCode) &&
    normalized.statusCode >= 400 &&
    normalized.statusCode <= 599
      ? normalized.statusCode
      : 500;

  const errorCode =
    isOperational && normalized.errorCode
      ? normalized.errorCode
      : "INTERNAL_SERVER_ERROR";

  const isProduction = env.NODE_ENV === "production";
  const publicMessage =
    statusCode >= 500 && isProduction && !isOperational
      ? "An unexpected internal error occurred"
      : normalized.message || "An unexpected internal error occurred";

  const activeLogger = req.log ?? logger;
  if (statusCode >= 500 || !isOperational) {
    activeLogger.error(
      { err, statusCode, errorCode, requestId: req.id ?? null },
      "Unhandled server error",
    );
  } else {
    activeLogger.warn(
      { statusCode, errorCode, requestId: req.id ?? null },
      publicMessage,
    );
  }

  const errorBody = {
    code: errorCode,
    message: publicMessage,
    ...(normalized.details ? { details: normalized.details } : {}),
    ...(!isProduction && err.stack ? { stack: err.stack } : {}),
  };

  return res.status(statusCode).json({
    success: false,
    error: errorBody,
    meta: {
      timestamp: new Date().toISOString(),
      requestId: req.id ?? null,
    },
  });
}
