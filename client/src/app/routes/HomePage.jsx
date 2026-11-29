import { StatusBadge } from "@/components/StatusBadge";
import { env } from "@/config/env";

export function HomePage() {
  return (
    <section>
      <h1 style={{ marginTop: 0 }}>{env.VITE_APP_NAME}</h1>
      <p style={{ color: "#4b5563" }}>
        Application shell initialized with centralized API client, TanStack
        Query, and React Router v7.
      </p>

      <div
        style={{
          marginTop: "1.5rem",
          padding: "1.25rem",
          border: "1px solid #e5e7eb",
          borderRadius: "0.5rem",
          backgroundColor: "#f9fafb",
        }}
      >
        <StatusBadge label="Router & Query Shell Ready" />
        <p
          style={{
            marginBottom: 0,
            marginTop: "0.75rem",
            fontSize: "0.875rem",
            color: "#374151",
          }}
        >
          Target API Base URL: <code>{env.VITE_API_URL}</code>
        </p>
      </div>
    </section>
  );
}
