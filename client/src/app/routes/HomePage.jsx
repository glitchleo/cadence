import { useQuery } from "@tanstack/react-query";
import { StatusBadge } from "@/components/StatusBadge";
import { env } from "@/config/env";
import { apiClient } from "@/lib/api-client";
import { deriveHealthViewModel } from "@/lib/health-status";

const rowStyle = {
  display: "flex",
  justifyContent: "space-between",
  gap: "1rem",
  padding: "0.6rem 0",
  borderBottom: "1px solid #e5e7eb",
  fontSize: "0.9375rem",
};

const labelStyle = {
  color: "#4b5563",
  fontWeight: 500,
};

const valueStyle = {
  color: "#111827",
  fontWeight: 600,
  textAlign: "right",
};

export function HomePage() {
  const { data, error, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["system", "health"],
    queryFn: ({ signal }) => apiClient.get("/health", { signal }),
    staleTime: 0,
    retry: false,
  });

  const view = deriveHealthViewModel({ isPending, isError, data, error });

  return (
    <section aria-live="polite">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "1rem",
          marginBottom: "0.5rem",
        }}
      >
        <h1 style={{ margin: 0 }}>{env.VITE_APP_NAME} — System Health</h1>
        <StatusBadge label={view.badgeLabel} variant={view.badgeVariant} />
      </div>

      <p style={{ color: "#4b5563", marginTop: 0 }}>{view.headline}</p>

      <div
        style={{
          marginTop: "1.5rem",
          padding: "1.25rem 1.5rem",
          border: "1px solid #e5e7eb",
          borderRadius: "0.5rem",
          backgroundColor: "#f9fafb",
        }}
      >
        <div style={rowStyle}>
          <span style={labelStyle}>Target API Endpoint</span>
          <code style={valueStyle}>{env.VITE_API_URL}/health</code>
        </div>

        <div style={rowStyle}>
          <span style={labelStyle}>Express API</span>
          <span style={valueStyle}>{view.apiStatus}</span>
        </div>

        <div style={rowStyle}>
          <span style={labelStyle}>PostgreSQL</span>
          <span style={valueStyle}>{view.databaseStatus}</span>
        </div>

        {view.latencyMs !== null ? (
          <div style={rowStyle}>
            <span style={labelStyle}>DB Query Latency</span>
            <span style={valueStyle}>{view.latencyMs} ms</span>
          </div>
        ) : null}

        {view.status === "connected" ? (
          <div style={rowStyle}>
            <span style={labelStyle}>API Uptime</span>
            <span style={valueStyle}>{view.uptimeFormatted}</span>
          </div>
        ) : null}

        {view.requestId ? (
          <div style={rowStyle}>
            <span style={labelStyle}>Trace Request ID</span>
            <code style={valueStyle}>{view.requestId}</code>
          </div>
        ) : null}

        {view.checkedAt ? (
          <div style={{ ...rowStyle, borderBottom: "none" }}>
            <span style={labelStyle}>Server Timestamp</span>
            <code style={valueStyle}>{view.checkedAt}</code>
          </div>
        ) : null}

        {view.status === "error" ? (
          <div
            role="alert"
            style={{
              marginTop: "1rem",
              padding: "0.875rem 1rem",
              borderRadius: "0.375rem",
              backgroundColor: "#fce8e6",
              color: "#991b1b",
              fontSize: "0.875rem",
            }}
          >
            <strong>
              {view.errorCode}
              {view.httpStatus ? ` (HTTP ${view.httpStatus})` : ""}
            </strong>
            <p style={{ margin: "0.35rem 0 0" }}>{view.errorMessage}</p>
          </div>
        ) : null}

        <div style={{ marginTop: "1.25rem" }}>
          <button
            type="button"
            disabled={isFetching}
            onClick={() => refetch()}
            style={{
              padding: "0.5rem 1rem",
              borderRadius: "0.375rem",
              border: "1px solid #111827",
              backgroundColor: isFetching ? "#e5e7eb" : "#111827",
              color: isFetching ? "#6b7280" : "#ffffff",
              fontWeight: 600,
              cursor: isFetching ? "not-allowed" : "pointer",
            }}
          >
            {isFetching ? "Checking..." : "Re-check Status"}
          </button>
        </div>
      </div>
    </section>
  );
}
