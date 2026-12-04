export default function RiskRing({ label, value, size = 88 }) {
  const pct = Math.round(value * 100);
  const color = pct >= 60 ? "#C62828" : pct >= 30 ? "#C2610C" : "#15803D";
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEF0F4" strokeWidth="8" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="butt"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
         
        />
        <text
          x="50%"
          y="50%"
          dominantBaseline="middle"
          textAnchor="middle"
          className="font-semibold"
          style={{ fontSize: size * 0.22, fill: "#1F2937" }}
        >
          {pct}%
        </text>
      </svg>
      <span className="text-xs text-muted text-center leading-tight">{label}</span>
    </div>
  );
}
