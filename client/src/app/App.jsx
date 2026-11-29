import { StatusBadge } from "@/components/StatusBadge";
import { env } from "@/config/env";

export function App() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
      <h1>{env.VITE_APP_NAME}</h1>
      <p>Frontend configuration validated with Zod.</p>
      <p>
        <strong>Mode:</strong> {env.MODE} | <strong>API Base URL:</strong>{" "}
        {env.VITE_API_URL}
      </p>
      <StatusBadge label="Vite + @/ Alias + Zod Env Working" />
    </main>
  );
}
