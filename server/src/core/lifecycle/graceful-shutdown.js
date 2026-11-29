import { env } from "../../config/env.js";
import { logger } from "../logger.js";

let shuttingDown = false;

export function isServerShuttingDown() {
  return shuttingDown;
}

export function resetShutdownStateForTests() {
  shuttingDown = false;
}

export function registerGracefulShutdown(
  server,
  cleanupTasks = [],
  { timeoutMs = env.SHUTDOWN_TIMEOUT_MS, exitFn = process.exit } = {},
) {
  async function shutdown(signal) {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;

    logger.info(
      { signal, pid: process.pid, timeoutMs },
      "Shutdown signal received, draining active connections",
    );

    const forceExitTimer = setTimeout(() => {
      logger.error(
        { timeoutMs },
        "Graceful shutdown timed out, forcing remaining connections closed",
      );
      if (typeof server.closeAllConnections === "function") {
        server.closeAllConnections();
      }
      exitFn(1);
    }, timeoutMs);

    forceExitTimer.unref();

    if (typeof server.closeIdleConnections === "function") {
      server.closeIdleConnections();
    }

    try {
      await new Promise((resolve, reject) => {
        server.close((err) => {
          if (err && err.code !== "ERR_SERVER_NOT_RUNNING") {
            return reject(err);
          }
          resolve();
        });
      });

      logger.info(
        "HTTP server stopped accepting requests and drained in-flight work",
      );

      const cleanupResults = await Promise.allSettled(
        cleanupTasks.map((task) => Promise.resolve().then(() => task())),
      );

      for (const result of cleanupResults) {
        if (result.status === "rejected") {
          logger.error(
            { err: result.reason },
            "Resource cleanup task failed during graceful shutdown",
          );
        }
      }

      clearTimeout(forceExitTimer);
      logger.info("Database pool and resources closed cleanly, exiting");
      exitFn(0);
    } catch (err) {
      clearTimeout(forceExitTimer);
      logger.fatal({ err }, "Unexpected failure during graceful shutdown");
      exitFn(1);
    }
  }

  const onSigterm = () => shutdown("SIGTERM");
  const onSigint = () => shutdown("SIGINT");

  process.on("SIGTERM", onSigterm);
  process.on("SIGINT", onSigint);

  return {
    shutdown,
    unregister() {
      process.off("SIGTERM", onSigterm);
      process.off("SIGINT", onSigint);
    },
  };
}
