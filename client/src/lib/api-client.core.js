export class ApiError extends Error {
  constructor(
    message,
    { status = 0, code = "API_ERROR", details = null, requestId = null } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

function buildUrl(baseUrl, endpoint, params) {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const normalizedEndpoint = endpoint.startsWith("/")
    ? endpoint
    : `/${endpoint}`;
  const url = new URL(`${normalizedBase}${normalizedEndpoint}`);

  if (params && typeof params === "object") {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function parseJsonSafely(rawText) {
  if (!rawText) {
    return null;
  }
  try {
    return JSON.parse(rawText);
  } catch {
    return null;
  }
}

export function createApiClient({
  baseUrl,
  fetchImpl = (...args) => globalThis.fetch(...args),
  defaultTimeoutMs = 15_000,
} = {}) {
  if (!baseUrl) {
    throw new Error("createApiClient requires a non-empty baseUrl");
  }

  async function request(endpoint, options = {}) {
    const {
      method = "GET",
      params,
      body,
      headers = {},
      signal: externalSignal,
      timeoutMs = defaultTimeoutMs,
      credentials = "include",
      ...restOptions
    } = options;

    const url = buildUrl(baseUrl, endpoint, params);
    const requestHeaders = new Headers({
      Accept: "application/json",
      ...headers,
    });

    let serializedBody = body;
    if (isPlainObject(body) || Array.isArray(body)) {
      if (!requestHeaders.has("Content-Type")) {
        requestHeaders.set("Content-Type", "application/json");
      }
      serializedBody = JSON.stringify(body);
    }

    const controller = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", onExternalAbort, {
          once: true,
        });
      }
    }

    const timeoutId =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : null;

    let response;
    try {
      response = await fetchImpl(url, {
        ...restOptions,
        method: method.toUpperCase(),
        headers: requestHeaders,
        body: serializedBody,
        credentials,
        signal: controller.signal,
      });
    } catch (err) {
      if (timedOut) {
        throw new ApiError(`Request timed out after ${timeoutMs}ms`, {
          status: 0,
          code: "REQUEST_TIMEOUT",
        });
      }

      if (err?.name === "AbortError" || externalSignal?.aborted) {
        throw new ApiError("Request was cancelled", {
          status: 0,
          code: "REQUEST_ABORTED",
        });
      }

      throw new ApiError("Unable to reach the server. Check your connection.", {
        status: 0,
        code: "NETWORK_ERROR",
      });
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }

    const headerRequestId = response.headers?.get("x-request-id") ?? null;

    if (response.status === 204) {
      return null;
    }

    const rawText = await response.text();
    const payload = parseJsonSafely(rawText);

    if (!response.ok) {
      const errorObj = payload?.error;
      const message =
        errorObj?.message || `Request failed with status ${response.status}`;
      const code =
        errorObj?.code ||
        (payload === null && rawText ? "INVALID_RESPONSE" : "HTTP_ERROR");

      throw new ApiError(message, {
        status: response.status,
        code,
        details: errorObj?.details ?? null,
        requestId: payload?.meta?.requestId ?? headerRequestId,
      });
    }

    if (payload === null && rawText) {
      throw new ApiError("Server returned an unexpected non-JSON response", {
        status: response.status,
        code: "INVALID_RESPONSE",
        requestId: headerRequestId,
      });
    }

    return payload;
  }

  request.get = (endpoint, options) =>
    request(endpoint, { ...options, method: "GET" });

  request.post = (endpoint, body, options) =>
    request(endpoint, { ...options, method: "POST", body });

  request.put = (endpoint, body, options) =>
    request(endpoint, { ...options, method: "PUT", body });

  request.patch = (endpoint, body, options) =>
    request(endpoint, { ...options, method: "PATCH", body });

  request.delete = (endpoint, options) =>
    request(endpoint, { ...options, method: "DELETE" });

  return request;
}
