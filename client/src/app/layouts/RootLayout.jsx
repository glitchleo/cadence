import { NavLink, Outlet } from "react-router";
import { env } from "@/config/env";

const navLinkStyle = ({ isActive }) => ({
  textDecoration: "none",
  fontWeight: isActive ? 700 : 500,
  color: isActive ? "#111827" : "#4b5563",
  borderBottom: isActive ? "2px solid #111827" : "2px solid transparent",
  paddingBottom: "0.25rem",
});

export function RootLayout() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "1rem 2rem",
          borderBottom: "1px solid #e5e7eb",
          backgroundColor: "#f9fafb",
        }}
      >
        <strong style={{ fontSize: "1.125rem", letterSpacing: "-0.01em" }}>
          {env.VITE_APP_NAME}
        </strong>

        <nav
          aria-label="Main navigation"
          style={{ display: "flex", gap: "1.25rem" }}
        >
          <NavLink end style={navLinkStyle} to="/">
            Home
          </NavLink>
        </nav>
      </header>

      <main
        style={{
          flex: 1,
          width: "100%",
          maxWidth: "960px",
          margin: "0 auto",
          padding: "2rem",
        }}
      >
        <Outlet />
      </main>
    </div>
  );
}
