const ROWS = [
  { key: "cpf", label: "Coverage Fit", weight: "w\u2081 \u00b7 0.35", sign: "+" },
  { key: "bms", label: "Benefits Match", weight: "w\u2082 \u00b7 0.25", sign: "+" },
  { key: "crs", label: "Claim Reliability", weight: "w\u2083 \u00b7 0.25", sign: "+" },
  { key: "pmc", label: "Premium Cost", weight: "w\u2084 \u00b7 0.15", sign: "\u2212" },
];

function ScoreDial({ value }) {
  const pct = Math.min(Math.max(value, 0), 100);
  const r = 26;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" className="shrink-0">
      <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="5" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="5"
        strokeLinecap="butt"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform="rotate(-90 32 32)"
      />
      <text x="32" y="36" textAnchor="middle" className="fill-white text-[13px] font-semibold">
        {Math.round(value)}
      </text>
    </svg>
  );
}

export default function ScoreLedger({ result, compact = false }) {
  return (
    <div className="bg-white border border-line rounded-md overflow-hidden shadow-card">
      <div className="px-5 py-3 flex items-center justify-between bg-brand">
        <div className="relative">
          <div className="text-sm font-medium text-white">Score Breakdown</div>
          {/* RS = Σ(weight × term) — kept as code comment only, not rendered */}
        </div>
        <ScoreDial value={result.irs_score} />
      </div>

      <div className="ticket-perf" />

      <div className="divide-y divide-line/70">
        {ROWS.map((row) => (
          <div key={row.key} className={`flex items-center justify-between px-5 ${compact ? "py-2" : "py-2.5"}`}>
            <div className="flex items-baseline gap-2.5">
              <span
                className={`text-sm w-3 text-center ${row.sign === "+" ? "text-brand" : "text-danger"}`}
              >
                {row.sign}
              </span>
              <span className="text-sm text-dark">{row.label}</span>
              {/* Weight labels (e.g. w₁ · 0.35) hidden — internal detail */}
            </div>
            <span className="text-sm text-dark tabular-nums">{result[row.key].toFixed(1)}</span>
          </div>
        ))}
      </div>

      <div className="ticket-perf" />

      <div className="px-5 py-4 flex items-center justify-between bg-brand-light">
        <span className="text-sm font-medium text-brand-dark">Insurance Recommendation Score</span>
        <span className="text-xl font-semibold text-brand-dark tabular-nums">{result.irs_score.toFixed(1)}</span>
      </div>
    </div>
  );
}
