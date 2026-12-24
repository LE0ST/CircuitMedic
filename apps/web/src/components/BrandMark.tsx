// LicenseRef-MITNC-1.1 | Concept C — Diagnostic Pulse C brand mark

export interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 24, className = 'brand-mark' }: BrandMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      <rect
        x="0.75"
        y="0.75"
        width="30.5"
        height="30.5"
        rx="7"
        fill="#155448"
        stroke="#DFB752"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />
      <path
        d="M 24.5 7 H 11.5 L 7 11.5 V 20.5 L 11.5 25 H 24.5"
        fill="none"
        stroke="#FBF8F1"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 10.5 16 H 13 L 15.2 19.6 L 17.8 9.8 L 20.6 21.8 L 22.8 16 H 25.5"
        fill="none"
        stroke="#FF6B52"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="26.2" cy="16" r="2.2" fill="#DFB752" />
    </svg>
  );
}
