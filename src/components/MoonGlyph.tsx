// Draws the moon at a given sun-moon angle: 0 new, 90 first quarter, 180 full, 270 last quarter.
// The lit part is the outer limb on one side joined to the terminator, an ellipse arc.

export function moonPath(angleDeg: number, r: number, cx: number, cy: number): string {
  const a = ((angleDeg % 360) + 360) % 360;
  const waxing = a <= 180;
  const phase = waxing ? a : 360 - a; // 0 to 180
  const rx = Math.abs(Math.cos((phase * Math.PI) / 180)) * r;
  const crescent = phase < 90;
  const outerSweep = waxing ? 1 : 0;
  const terminatorSweep = waxing ? (crescent ? 0 : 1) : crescent ? 1 : 0;
  const top = `${cx} ${cy - r}`;
  const bottom = `${cx} ${cy + r}`;
  return `M ${top} A ${r} ${r} 0 0 ${outerSweep} ${bottom} A ${rx.toFixed(3)} ${r} 0 0 ${terminatorSweep} ${top} Z`;
}

export function MoonGlyph({ angle, size = 88 }: { angle: number; size?: number }) {
  const r = size / 2 - 3;
  const c = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Current moon phase">
      <circle cx={c} cy={c} r={r} fill="var(--moon-dark)" stroke="var(--line)" strokeWidth="1" />
      <path d={moonPath(angle, r, c, c)} fill="var(--accent)" />
    </svg>
  );
}
