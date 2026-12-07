import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { checkDbHealth } from "./config/db.js";
import { requestIdTracer } from "./core/middleware/request-id.js";
import { pinoHttpLogger } from "./core/logger.js";
import { createHealthHandler } from "./core/health/health.route.js";
import { corsMiddleware } from "./core/middleware/cors.js";
import { responseEnvelopeMiddleware } from "./core/http/response.js";
import {
  notFoundHandler,
  globalErrorHandler,
} from "./core/middleware/error-handler.js";

export function createApp({
  dbHealthCheck = checkDbHealth,
  router = null,
} = {}) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);
  app.set("etag", "strong");

  app.use(requestIdTracer);
  app.use(pinoHttpLogger);

  const healthHandler = createHealthHandler(dbHealthCheck);
  app.options("/api/v1/health", corsMiddleware);
  app.get("/api/v1/health", corsMiddleware, healthHandler);

  app.use(helmet());
  app.use(corsMiddleware);
  app.use(express.json({ limit: env.BODY_LIMIT }));
  app.use(cookieParser());

  app.use(responseEnvelopeMiddleware);

  if (router) {
    app.use("/api/v1", router);
  }

  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}
