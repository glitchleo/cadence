import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ApiError, createApiClient } from "../src/lib/api-client.core.js";
import { shouldRetryQuery } from "../src/lib/query-client.js";

function createMockResponse({ status = 200, body = null, headers = {} } = {}) {
  const normalizedHeaders = new Headers(headers);
  const rawText =
    body === null || body === undefined
      ? ""
      : typeof body === "string"
        ? body
        : JSON.stringify(body);

  return {
    ok: status >= 200 && status < 300,
    status,
    headers: normalizedHeaders,
    async text() {
      return rawText;
    },
  };
}

describe("Centralized API Client (src/lib/api-client.core.js)", () => {
  it("1. builds URL with params, sends credentials include, and returns full envelope", async () => {
    let capturedUrl = null;
    let capturedInit = null;

    const client = createApiClient({
      baseUrl: "http://localhost:3000/api/v1/",
      fetchImpl: async (url, init) => {
        capturedUrl = url;
        capturedInit = init;
        return createMockResponse({
          status: 200,
          body: {
            success: true,
            data: { status: "ok", database: "connected" },
            meta: { requestId: "req-123" },
          },
        });
      },
    });

    const result = await client.get("/health", {
      params: { verbose: true, omitted: undefined, ignored: null },
    });

    assert.equal(
      capturedUrl,
      "http://localhost:3000/api/v1/health?verbose=true",
    );
    assert.equal(capturedInit.method, "GET");
    assert.equal(capturedInit.credentials, "include");
    assert.equal(capturedInit.headers.get("Accept"), "application/json");
    assert.equal(capturedInit.headers.get("Content-Type"), null);
    assert.deepEqual(result, {
      success: true,
      data: { status: "ok", database: "connected" },
      meta: { requestId: "req-123" },
    });
  });

  it("2. serializes JSON bodies on POST and attaches Content-Type application/json", async () => {
    let capturedInit = null;

    const client = createApiClient({
      baseUrl: "http://localhost:3000/api/v1",
      fetchImpl: async (_url, init) => {
        capturedInit = init;
        return createMockResponse({
          status: 201,
          body: { success: true, data: { id: "goal-1" }, meta: {} },
        });
      },
    });

    await client.post("/goals", { title: "Finish Stage 1" });

    assert.equal(capturedInit.method, "POST");
    assert.equal(capturedInit.headers.get("Content-Type"), "application/json");
    assert.equal(
      capturedInit.body,
      JSON.stringify({ title: "Finish Stage 1" }),
    );
  });

  it("3. returns null cleanly for 204 No Content responses", async () => {
    const client = createApiClient({
      baseUrl: "http://localhost:3000/api/v1",
      fetchImpl: async () => createMockResponse({ status: 204 }),
    });

    const result = await client.delete("/goals/goal-1");
    assert.equal(result, null);
  });

  it("4. converts Express error envelopes into structured ApiError instances", async () => {
    const client = createApiClient({
      baseUrl: "http://localhost:3000/api/v1",
      fetchImpl: async () =>
        createMockResponse({
          status: 409,
          headers: { "x-request-id": "req-header-fallback" },
          body: {
            success: false,
            error: {
              code: "WIP_LIMIT_REACHED",
              message: "Maximum 3 active goals allowed",
              details: { maxActiveGoals: 3 },
            },
            meta: { requestId: "req-409" },
          },
        }),
    });

    await assert.rejects(
      () => client.post("/goals", { title: "4th goal" }),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 409);
        assert.equal(err.code, "WIP_LIMIT_REACHED");
        assert.equal(err.message, "Maximum 3 active goals allowed");
        assert.deepEqual(err.details, { maxActiveGoals: 3 });
        assert.equal(err.requestId, "req-409");
        return true;
      },
    );
  });

  it("5. handles non-JSON upstream errors (e.g., proxy 502 HTML) cleanly", async () => {
    const client = createApiClient({
      baseUrl: "http://localhost:3000/api/v1",
      fetchImpl: async () =>
        createMockResponse({
          status: 502,
          headers: { "x-request-id": "req-502" },
          body: "<html><body>502 Bad Gateway</body></html>",
        }),
    });

    await assert.rejects(
      () => client.get("/health"),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 502);
        assert.equal(err.code, "INVALID_RESPONSE");
        assert.equal(err.requestId, "req-502");
        return true;
      },
    );
  });

  it("6. normalizes network failures into ApiError with NETWORK_ERROR", async () => {
    const client = createApiClient({
      baseUrl: "http://localhost:3000/api/v1",
      fetchImpl: async () => {
        throw new TypeError("Failed to fetch");
      },
    });

    await assert.rejects(
      () => client.get("/health"),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 0);
        assert.equal(err.code, "NETWORK_ERROR");
        return true;
      },
    );
  });

  it("7. aborts stalled requests and throws REQUEST_TIMEOUT when timeoutMs expires", async () => {
    const client = createApiClient({
      baseUrl: "http://localhost:3000/api/v1",
      defaultTimeoutMs: 30,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        }),
    });

    await assert.rejects(
      () => client.get("/slow"),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 0);
        assert.equal(err.code, "REQUEST_TIMEOUT");
        return true;
      },
    );
  });
});

describe("TanStack Query Retry Policy (src/lib/query-client.js)", () => {
  it("8. never retries 4xx or aborted errors, but retries 5xx/network errors once", () => {
    const err401 = new ApiError("Unauthorized", {
      status: 401,
      code: "UNAUTHORIZED",
    });
    const err404 = new ApiError("Not Found", {
      status: 404,
      code: "RESOURCE_NOT_FOUND",
    });
    const err409 = new ApiError("Conflict", {
      status: 409,
      code: "WIP_LIMIT_REACHED",
    });
    const errAborted = new ApiError("Cancelled", {
      status: 0,
      code: "REQUEST_ABORTED",
    });
    const err503 = new ApiError("DB Down", {
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });
    const errNetwork = new ApiError("Offline", {
      status: 0,
      code: "NETWORK_ERROR",
    });

    assert.equal(shouldRetryQuery(0, err401), false);
    assert.equal(shouldRetryQuery(0, err404), false);
    assert.equal(shouldRetryQuery(0, err409), false);
    assert.equal(shouldRetryQuery(0, errAborted), false);

    assert.equal(shouldRetryQuery(0, err503), true);
    assert.equal(shouldRetryQuery(1, err503), false);
    assert.equal(shouldRetryQuery(0, errNetwork), true);
    assert.equal(shouldRetryQuery(1, errNetwork), false);
  });
});
