import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <section>
      <h1 style={{ marginTop: 0 }}>404 — Page Not Found</h1>
      <p style={{ color: "#4b5563" }}>
        The route you requested does not exist in Cadence.
      </p>
      <Link
        to="/"
        style={{ textDecoration: "none", fontWeight: 500, color: "#4b5563" }}
      >
        Back to Home
      </Link>
    </section>
  );
}
