import { env } from "@/config/env";
import { ApiError, createApiClient } from "./api-client.core.js";

export const apiClient = createApiClient({
  baseUrl: env.VITE_API_URL,
});

export { ApiError, createApiClient };
