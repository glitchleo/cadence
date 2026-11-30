import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../src/lib/api-client.core.js";
import {
  deriveHealthViewModel,
  formatUptime,
} from "../src/lib/health-status.js";

describe("Health Status View Model (src/lib/health-status.js)", () => {
  it("1. returns loading state while initial request is pending", () => {
    const view = deriveHealthViewModel({
      isPending: true,
      isError: false,
      data: undefined,
      error: null,
    });

    assert.equal(view.status, "loading");
    assert.equal(view.badgeVariant, "neutral");
    assert.match(view.badgeLabel, /Checking/i);
  });

  it("2. formats healthy 200 Express envelope with API, Postgres, latency, uptime, and requestId", () => {
    const view = deriveHealthViewModel({
      isPending: false,
      isError: false,
      data: {
        success: true,
        data: {
          status: "ok",
          database: "connected",
          latencyMs: 2.45,
          uptimeSeconds: 3665,
        },
        meta: {
          timestamp: "2026-11-29T18:00:00.000Z",
          requestId: "req-abc-123",
        },
      },
      error: null,
    });

    assert.equal(view.status, "connected");
    assert.equal(view.badgeVariant, "success");
    assert.equal(view.badgeLabel, "API & Database Connected");
    assert.equal(view.apiStatus, "OK (200)");
    assert.equal(view.databaseStatus, "Connected (SELECT 1)");
    assert.equal(view.latencyMs, 2.45);
    assert.equal(view.uptimeFormatted, "1h 1m 5s");
    assert.equal(view.requestId, "req-abc-123");
    assert.equal(view.checkedAt, "2026-11-29T18:00:00.000Z");
  });

  it("3. distinguishes 503 database-down errors from an offline API", () => {
    const dbDownError = new ApiError("Database health check failed", {
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      requestId: "req-503",
    });

    const view = deriveHealthViewModel({
      isPending: false,
      isError: true,
      data: undefined,
      error: dbDownError,
    });

    assert.equal(view.status, "error");
    assert.equal(view.badgeVariant, "error");
    assert.equal(view.badgeLabel, "Database Unavailable (503)");
    assert.equal(view.apiStatus, "Reachable (Degraded)");
    assert.equal(view.databaseStatus, "Disconnected");
    assert.equal(view.errorCode, "SERVICE_UNAVAILABLE");
    assert.equal(view.httpStatus, 503);
    assert.equal(view.requestId, "req-503");
  });

  it("4. handles API shutting down (503 SERVER_SHUTTING_DOWN) with warning variant", () => {
    const shutdownError = new ApiError("Server is shutting down", {
      status: 503,
      code: "SERVER_SHUTTING_DOWN",
      requestId: "req-drain",
    });

    const view = deriveHealthViewModel({
      isPending: false,
      isError: true,
      data: undefined,
      error: shutdownError,
    });

    assert.equal(view.status, "error");
    assert.equal(view.badgeVariant, "warning");
    assert.equal(view.apiStatus, "Shutting Down");
  });

  it("5. handles network failures when Express API itself is offline", () => {
    const offlineError = new ApiError(
      "Unable to reach the server. Check your connection.",
      {
        status: 0,
        code: "NETWORK_ERROR",
      },
    );

    const view = deriveHealthViewModel({
      isPending: false,
      isError: true,
      data: undefined,
      error: offlineError,
    });

    assert.equal(view.status, "error");
    assert.equal(view.badgeLabel, "API Unreachable");
    assert.equal(view.apiStatus, "Unreachable");
    assert.equal(view.databaseStatus, "Unknown");
    assert.equal(view.httpStatus, 0);
  });

  it("6. formats uptime durations cleanly across seconds, minutes, and hours", () => {
    assert.equal(formatUptime(45), "45s");
    assert.equal(formatUptime(125), "2m 5s");
    assert.equal(formatUptime(7322), "2h 2m 2s");
    assert.equal(formatUptime(null), "—");
  });
});
