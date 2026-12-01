export function AromaticMark({
  size = 28,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M16 3.4 27 9.7v12.6L16 28.6 5 22.3V9.7L16 3.4Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle
        cx="16"
        cy="16"
        r="5.6"
        stroke="currentColor"
        strokeWidth="1.35"
        opacity="0.72"
      />
      <circle cx="27" cy="9.7" r="2.1" fill="var(--accent-signal)" />
    </svg>
  );
}
