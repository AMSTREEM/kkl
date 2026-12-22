interface FormaMarkProps {
  className?: string;
}

/**
 * Original 3-stroke architectural Folio monogram for FORMA.
 */
export function FormaMark({ className = 'w-5 h-5' }: FormaMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <line x1="9.5" y1="3" x2="9.5" y2="21" stroke="currentColor" strokeWidth="1.6" />
      <line x1="9.5" y1="10.5" x2="21" y2="10.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
