import http from "node:http";
import { env } from "./config/env.js";
import { closeDbPool } from "./config/db.js";
import { logger } from "./core/logger.js";
import { createApp } from "./app.js";
import { registerGracefulShutdown } from "./core/lifecycle/graceful-shutdown.js";

const app = createApp();
const server = http.createServer(app);

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;
server.maxHeadersCount = 100;

server.on("error", (error) => {
  if (error.syscall !== "listen") {
    throw error;
  }

  if (error.code === "EACCES") {
    logger.fatal({ port: env.PORT }, "Port requires elevated privileges");
    process.exit(1);
  }

  if (error.code === "EADDRINUSE") {
    logger.fatal(
      { port: env.PORT },
      "Port is already in use by another process",
    );
    process.exit(1);
  }

  throw error;
});

server.on("clientError", (err, socket) => {
  logger.warn({ errCode: err.code }, "Malformed client HTTP request");
  if (socket.writable && !socket.destroyed) {
    socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
  } else {
    socket.destroy();
  }
});

const { shutdown } = registerGracefulShutdown(server, [closeDbPool]);

process.on("unhandledRejection", (reason) => {
  logger.fatal(
    { err: reason },
    "Unhandled Promise Rejection, initiating shutdown",
  );
  shutdown("UNHANDLED_REJECTION");
});

process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught Exception, initiating shutdown");
  shutdown("UNCAUGHT_EXCEPTION");
});

server.listen(env.PORT, env.HOST, () => {
  logger.info(
    { host: env.HOST, port: env.PORT, env: env.NODE_ENV, pid: process.pid },
    "Cadence API listening",
  );
});

export { server };
