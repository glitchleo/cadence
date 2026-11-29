export class AppError extends Error {
  constructor(
    message,
    statusCode = 500,
    errorCode = "INTERNAL_SERVER_ERROR",
    details = null,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    this.isOperational = true;

    if (typeof Error.captureStackTrace === "function") {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  static badRequest(message, errorCode = "BAD_REQUEST", details = null) {
    return new AppError(message, 400, errorCode, details);
  }

  static unauthorized(
    message = "Authentication required",
    errorCode = "UNAUTHORIZED",
  ) {
    return new AppError(message, 401, errorCode);
  }

  static forbidden(
    message = "Insufficient permissions",
    errorCode = "FORBIDDEN",
  ) {
    return new AppError(message, 403, errorCode);
  }

  static notFound(
    message = "Resource not found",
    errorCode = "RESOURCE_NOT_FOUND",
  ) {
    return new AppError(message, 404, errorCode);
  }

  static conflict(message, errorCode = "CONFLICT", details = null) {
    return new AppError(message, 409, errorCode, details);
  }
}
