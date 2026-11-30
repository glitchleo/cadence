import { ApiError } from "./api-client.core.js";

export function formatUptime(uptimeSeconds) {
  if (
    typeof uptimeSeconds !== "number" ||
    Number.isNaN(uptimeSeconds) ||
    uptimeSeconds < 0
  ) {
    return "—";
  }

  const totalSeconds = Math.floor(uptimeSeconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

export function deriveHealthViewModel({ isPending, isError, data, error }) {
  if (isPending) {
    return {
      status: "loading",
      badgeLabel: "Checking System Status...",
      badgeVariant: "neutral",
      headline: "Connecting to Cadence API and PostgreSQL...",
      apiStatus: "Checking...",
      databaseStatus: "Checking...",
      latencyMs: null,
      uptimeFormatted: "—",
      requestId: null,
      checkedAt: null,
      errorCode: null,
      errorMessage: null,
      httpStatus: null,
    };
  }

  if (isError) {
    const isApiError = error instanceof ApiError;
    const httpStatus = isApiError ? error.status : 0;
    const errorCode = isApiError ? error.code : "UNKNOWN_ERROR";
    const errorMessage =
      error?.message || "Unable to verify backend health status.";
    const requestId = isApiError ? error.requestId : null;

    const isBackendReachable = httpStatus >= 500;
    const isShuttingDown = errorCode === "SERVER_SHUTTING_DOWN";

    return {
      status: "error",
      badgeLabel: isShuttingDown
        ? "API Shutting Down (503)"
        : isBackendReachable
          ? `Database Unavailable (${httpStatus})`
          : "API Unreachable",
      badgeVariant: isShuttingDown ? "warning" : "error",
      headline: isBackendReachable
        ? "Express API responded, but PostgreSQL is unavailable."
        : "Could not reach the Express API server.",
      apiStatus: isShuttingDown
        ? "Shutting Down"
        : isBackendReachable
          ? "Reachable (Degraded)"
          : "Unreachable",
      databaseStatus: isBackendReachable ? "Disconnected" : "Unknown",
      latencyMs: null,
      uptimeFormatted: "—",
      requestId,
      checkedAt: null,
      errorCode,
      errorMessage,
      httpStatus,
    };
  }

  const payload = data?.data ?? {};
  const meta = data?.meta ?? {};

  return {
    status: "connected",
    badgeLabel: "API & Database Connected",
    badgeVariant: "success",
    headline:
      "Walking skeleton verified end-to-end (React -> Express -> PostgreSQL).",
    apiStatus:
      payload.status === "ok"
        ? "OK (200)"
        : String(payload.status ?? "Unknown"),
    databaseStatus:
      payload.database === "connected"
        ? "Connected (SELECT 1)"
        : String(payload.database ?? "Unknown"),
    latencyMs: typeof payload.latencyMs === "number" ? payload.latencyMs : null,
    uptimeFormatted: formatUptime(payload.uptimeSeconds),
    requestId: meta.requestId ?? null,
    checkedAt: meta.timestamp ?? null,
    errorCode: null,
    errorMessage: null,
    httpStatus: 200,
  };
}
