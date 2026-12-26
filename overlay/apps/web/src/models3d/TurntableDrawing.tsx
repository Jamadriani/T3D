const TICKS = 48;

/** The empty turntable, drawn flat: what the first model will stand on. */
export function TurntableDrawing() {
  return (
    <svg
      viewBox="0 0 200 96"
      width={200}
      height={96}
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      className="text-muted-foreground"
    >
      <ellipse cx={88} cy={66} rx={72} ry={22} strokeOpacity={0.5} />
      {Array.from({ length: TICKS }, (_, index) => {
        const angle = (index / TICKS) * Math.PI * 2;
        const long = index % 4 === 0 ? 1.12 : 1.06;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        return (
          <line
            key={index}
            x1={88 + x * 72}
            y1={66 + y * 22}
            x2={88 + x * 72 * long}
            y2={66 + y * 22 * long}
            strokeOpacity={index % 4 === 0 ? 0.8 : 0.4}
          />
        );
      })}
      <path d="M180 6v60M176 6h8M176 66h8" strokeOpacity={0.6} />
      <path
        d="M88 18 118 30v28L88 72 58 58V30zM58 30l30 13 30-13M88 43v29"
        strokeDasharray="3 3"
        strokeOpacity={0.7}
        strokeLinejoin="round"
      />
    </svg>
  );
}
