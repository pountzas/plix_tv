type PlixLogoProps = {
  className?: string;
};

export function PlixLogo({ className }: PlixLogoProps) {
  return (
    <svg
      className={className}
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="28" height="28" rx="8" fill="#C084FC" />
      <path
        d="M8 19V9h3.2c2.45 0 4 1.35 4 3.45 0 1.35-.7 2.35-1.85 2.85L17.5 19H14l-2.65-3.35H11.2V19H8zm3.2-6.15h.55c.95 0 1.5-.5 1.5-1.3s-.55-1.25-1.5-1.25h-.55v2.55z"
        fill="#0E0F13"
      />
    </svg>
  );
}