function PosterGrid({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  const cols = 4;
  const rows = 2;
  const gap = 6;
  const cellW = (width - gap * (cols - 1)) / cols;
  const cellH = (height - gap * (rows - 1)) / rows;
  const cells = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const shade = (row + col) % 3;
      const fill =
        shade === 0 ? "#6C727F" : shade === 1 ? "#565B66" : "#4A4F59";
      cells.push(
        <rect
          key={`${row}-${col}`}
          x={x + col * (cellW + gap)}
          y={y + row * (cellH + gap)}
          width={cellW}
          height={cellH}
          rx="4"
          fill={fill}
        />,
      );
    }
  }
  return <g>{cells}</g>;
}

export function ProductShowcase() {
  return (
    <div className="relative mx-auto w-full max-w-3xl" aria-hidden>
      <svg
        viewBox="0 0 720 420"
        className="h-auto w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="heroGlow" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#C084FC" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#C084FC" stopOpacity="0" />
          </linearGradient>
        </defs>
        <ellipse cx="360" cy="210" rx="280" ry="160" fill="url(#heroGlow)" />

        {/* Desktop window */}
        <g transform="translate(40 48)">
          <rect
            width="440"
            height="280"
            rx="12"
            fill="#17181E"
            stroke="#2E3039"
            strokeWidth="2"
          />
          <rect width="440" height="32" rx="12" fill="#1F2028" />
          <rect y="16" width="440" height="16" fill="#1F2028" />
          <circle cx="20" cy="16" r="5" fill="#6C727F" />
          <circle cx="36" cy="16" r="5" fill="#6C727F" />
          <circle cx="52" cy="16" r="5" fill="#6C727F" />
          <rect x="16" y="44" width="88" height="216" rx="6" fill="#1F2028" />
          <rect x="28" y="56" width="64" height="8" rx="2" fill="#6C727F" />
          <rect x="28" y="76" width="52" height="6" rx="2" fill="#565B66" />
          <rect x="28" y="92" width="56" height="6" rx="2" fill="#565B66" />
          <rect x="28" y="108" width="48" height="6" rx="2" fill="#565B66" />
          <PosterGrid x={120} y={52} width={300} height={200} />
        </g>

        {/* Phone */}
        <g transform="translate(500 72)">
          <rect
            width="180"
            height="320"
            rx="24"
            fill="#17181E"
            stroke="#2E3039"
            strokeWidth="2"
          />
          <rect x="62" y="12" width="56" height="6" rx="3" fill="#2E3039" />
          <rect x="16" y="36" width="148" height="24" rx="6" fill="#1F2028" />
          <rect x="24" y="44" width="64" height="8" rx="2" fill="#6C727F" />
          <PosterGrid x={16} y={72} width={148} height={180} />
          <rect x="52" y="292" width="76" height="4" rx="2" fill="#2E3039" />
        </g>
      </svg>
    </div>
  );
}