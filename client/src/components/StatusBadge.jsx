const VARIANT_STYLES = {
  success: {
    backgroundColor: "#e6f4ea",
    color: "#137333",
  },
  warning: {
    backgroundColor: "#fef7e0",
    color: "#b06000",
  },
  error: {
    backgroundColor: "#fce8e6",
    color: "#c5221f",
  },
  neutral: {
    backgroundColor: "#f3f4f6",
    color: "#374151",
  },
};

export function StatusBadge({ label, variant = "success" }) {
  const palette = VARIANT_STYLES[variant] ?? VARIANT_STYLES.neutral;

  return (
    <span
      style={{
        display: "inline-block",
        padding: "0.25rem 0.65rem",
        borderRadius: "9999px",
        backgroundColor: palette.backgroundColor,
        color: palette.color,
        fontSize: "0.875rem",
        fontWeight: 600,
      }}
    >
      {label}
    </span>
  );
}
