import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api-client.core.js";

export function shouldRetryQuery(failureCount, error) {
  if (error instanceof ApiError) {
    if (error.code === "REQUEST_ABORTED") {
      return false;
    }

    if (error.status >= 400 && error.status < 500) {
      return false;
    }
  }

  return failureCount < 1;
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetryQuery,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}
