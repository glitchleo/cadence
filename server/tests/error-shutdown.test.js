import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import express from "express";
import { createApp } from "../src/app.js";
import { AppError } from "../src/core/errors/AppError.js";
import {
  sendSuccess,
  sendCreated,
  sendPaginated,
  sendNoContent,
} from "../src/core/http/response.js";

function startTestServer(app) {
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

function stopTestServer(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe("Response Helpers, AppError & Global Error Handler", () => {
  let server;
  let baseUrl;

  before(async () => {
    const router = express.Router();

    router.get("/ok", (req, res) => {
      sendSuccess(req, res, { message: "hello" });
    });

    router.post("/created", (req, res) => {
      sendCreated(req, res, { id: "goal-1" }, "/api/v1/goals/goal-1");
    });

    router.get("/paginated", (req, res) => {
      sendPaginated(req, res, [{ id: 1 }, { id: 2 }], {
        currentPage: 1,
        perPage: 2,
        totalItems: 10,
        totalPages: 5,
      });
    });

    router.delete("/empty", (req, res) => {
      sendNoContent(res);
    });

    router.post("/echo", (req, res) => {
      res.sendSuccess({ echoed: req.body });
    });

    router.get("/operational-error", () => {
      throw AppError.conflict(
        "Maximum 3 active goals allowed",
        "WIP_LIMIT_REACHED",
        {
          maxActiveGoals: 3,
        },
      );
    });

    router.get("/async-crash", async () => {
      throw new Error("Unexpected database driver bug");
    });

    const app = createApp({
      dbHealthCheck: async () => ({ status: "connected", latencyMs: 1 }),
      router,
    });

    const started = await startTestServer(app);
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await stopTestServer(server);
  });

  it("1. formats sendSuccess, sendCreated, sendPaginated, and sendNoContent consistently", async () => {
    const okRes = await fetch(`${baseUrl}/api/v1/ok`);
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.success, true);
    assert.deepEqual(okBody.data, { message: "hello" });
    assert.equal(okBody.meta.requestId, okRes.headers.get("x-request-id"));
    assert.ok(okBody.meta.timestamp);

    const createdRes = await fetch(`${baseUrl}/api/v1/created`, {
      method: "POST",
    });
    assert.equal(createdRes.status, 201);
    assert.equal(createdRes.headers.get("location"), "/api/v1/goals/goal-1");
    const createdBody = await createdRes.json();
    assert.equal(createdBody.success, true);
    assert.deepEqual(createdBody.data, { id: "goal-1" });

    const pageRes = await fetch(`${baseUrl}/api/v1/paginated`);
    assert.equal(pageRes.status, 200);
    const pageBody = await pageRes.json();
    assert.equal(pageBody.success, true);
    assert.equal(pageBody.data.length, 2);
    assert.equal(pageBody.meta.pagination.totalPages, 5);

    const noContentRes = await fetch(`${baseUrl}/api/v1/empty`, {
      method: "DELETE",
    });
    assert.equal(noContentRes.status, 204);
    assert.equal(await noContentRes.text(), "");
  });

  it("2. formats operational AppError instances with status, code, details, and requestId", async () => {
    const res = await fetch(`${baseUrl}/api/v1/operational-error`);
    assert.equal(res.status, 409);

    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, "WIP_LIMIT_REACHED");
    assert.equal(body.error.message, "Maximum 3 active goals allowed");
    assert.deepEqual(body.error.details, { maxActiveGoals: 3 });
    assert.equal(body.meta.requestId, res.headers.get("x-request-id"));
  });

  it("3. catches unknown routes via 404 catch-all and returns standardized JSON", async () => {
    const res = await fetch(`${baseUrl}/api/v1/route-that-does-not-exist`);
    assert.equal(res.status, 404);

    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, "ROUTE_NOT_FOUND");
    assert.match(
      body.error.message,
      /GET \/api\/v1\/route-that-does-not-exist not found/,
    );
    assert.equal(body.meta.requestId, res.headers.get("x-request-id"));
  });

  it("4. normalizes malformed JSON (400) and >10kb payloads (413) into JSON envelopes", async () => {
    const badJsonRes = await fetch(`${baseUrl}/api/v1/echo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"broken": ',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.equal(badJsonBody.success, false);
    assert.equal(badJsonBody.error.code, "INVALID_JSON");

    const tooLargeRes = await fetch(`${baseUrl}/api/v1/echo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: "x".repeat(12_000) }),
    });
    assert.equal(tooLargeRes.status, 413);
    const tooLargeBody = await tooLargeRes.json();
    assert.equal(tooLargeBody.success, false);
    assert.equal(tooLargeBody.error.code, "PAYLOAD_TOO_LARGE");
  });

  it("5. catches unexpected 500 errors cleanly without crashing the server", async () => {
    const res = await fetch(`${baseUrl}/api/v1/async-crash`);
    assert.equal(res.status, 500);

    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, "INTERNAL_SERVER_ERROR");
  });
});

describe("Graceful Shutdown (SIGTERM / SIGINT)", () => {
  it("6. drains in-flight requests, runs DB pool cleanup, and exits with code 0 on SIGTERM", async () => {
    const childScript = `
      import http from 'node:http';
      import express from 'express';
      import { createApp } from './src/app.js';
      import { registerGracefulShutdown } from './src/core/lifecycle/graceful-shutdown.js';

      const router = express.Router();
      router.get('/slow', async (req, res) => {
        await new Promise((r) => setTimeout(r, 150));
        res.sendSuccess({ completed: true });
      });

      const app = createApp({
        dbHealthCheck: async () => ({ status: 'connected', latencyMs: 1 }),
        router,
      });
      const server = http.createServer(app);

      registerGracefulShutdown(server, [
        async () => {
          process.stdout.write('DB_POOL_CLOSED\\n');
        },
      ]);
    
      process.on('message', (msg) => {
        if (msg === 'SIGTERM') process.emit('SIGTERM', 'SIGTERM');
     });

      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        process.stdout.write('READY:' + port + '\\n');
      });
    `;

    const child = spawn(
      process.execPath,
      ["--input-type=module", "-e", childScript],
      {
        cwd: process.cwd(),
        stdio: ["ignore", "pipe", "pipe", "ipc"], // <-- add IPC channel
        env: {
          ...process.env,
          NODE_ENV: "test",
          LOG_LEVEL: "silent",
          DATABASE_URL:
            "postgresql://cadence:cadence_dev_pass@localhost:5432/cadence_dev",
        },
      },
    );

    let stdoutBuffer = "";
    const port = await new Promise((resolve, reject) => {
      child.stdout.on("data", (chunk) => {
        stdoutBuffer += chunk.toString();
        const match = stdoutBuffer.match(/READY:(\d+)/);
        if (match) {
          resolve(Number(match[1]));
        }
      });
      child.on("error", reject);
    });

    const inFlightPromise = fetch(`http://127.0.0.1:${port}/api/v1/slow`);
    await new Promise((r) => setTimeout(r, 40));

    if (process.platform === "win32") {
      child.send("SIGTERM");
    } else {
      child.kill("SIGTERM");
    }

    const slowRes = await inFlightPromise;
    assert.equal(slowRes.status, 200);
    const slowBody = await slowRes.json();
    assert.deepEqual(slowBody.data, { completed: true });

    const exitCode = await new Promise((resolve) => {
      child.on("exit", (code) => resolve(code));
    });

    assert.equal(exitCode, 0);
    assert.match(stdoutBuffer, /DB_POOL_CLOSED/);
  });
});
