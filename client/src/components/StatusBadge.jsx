export function StatusBadge({ label }) {
  return (
    <span
      style={{
        display: "inline-block",
        padding: "0.25rem 0.65rem",
        borderRadius: "9999px",
        backgroundColor: "#e6f4ea",
        color: "#137333",
        fontSize: "0.875rem",
        fontWeight: 600,
      }}
    >
      {label}
    </span>
  );
}
