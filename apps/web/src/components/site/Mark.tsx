/** The Turnstile mark: a gate seen from above, a ring with three arms 120 degrees apart. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <circle cx="12" cy="12" r="10.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M12 12V4.6" />
        <path d="M12 12l6.4 3.7" />
        <path d="M12 12l-6.4 3.7" />
      </g>
      <circle cx="12" cy="12" r="1.7" fill="currentColor" />
    </svg>
  );
}
