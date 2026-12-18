export function PairingStrip() {
  return (
    <div className="landing-card mt-10 flex flex-col gap-6 border-landing-accent/30 bg-landing-surface-raised/80 md:flex-row md:items-center md:justify-between">
      <div className="max-w-lg">
        <h3 className="text-lg font-semibold">Pair in seconds</h3>
        <p className="landing-muted mt-2">
          Open Devices on your phone, enter the PIN shown on the desktop app, and
          browse the same library everywhere on your LAN.
        </p>
      </div>
      <svg
        width="220"
        height="88"
        viewBox="0 0 220 88"
        className="shrink-0"
        aria-hidden
      >
        <rect width="220" height="88" rx="12" fill="#1F2028" stroke="#2E3039" />
        <text
          x="110"
          y="38"
          textAnchor="middle"
          fill="#9DA3AE"
          fontSize="11"
          fontFamily="system-ui,sans-serif"
        >
          Server PIN
        </text>
        <text
          x="110"
          y="62"
          textAnchor="middle"
          fill="#F3F4F6"
          fontSize="22"
          fontWeight="600"
          letterSpacing="6"
          fontFamily="system-ui,sans-serif"
        >
          4 8 2 9
        </text>
      </svg>
    </div>
  );
}