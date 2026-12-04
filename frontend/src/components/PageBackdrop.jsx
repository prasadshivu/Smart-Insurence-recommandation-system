// Illustrated, softly animated background for each page.
// Pure inline SVG + CSS (no image files, works offline). Motion is slow and
// subtle, and is disabled automatically for users who prefer reduced motion.

const THEMES = {
  overview: { from: "#eaf1ff", to: "#f4f6f9", a: "#3b82f6", b: "#22d3ee", ink: "#1d4ed8" },
  health: { from: "#fff1f4", to: "#f4f6f9", a: "#fb7185", b: "#2dd4bf", ink: "#e11d48" },
  recommendations: { from: "#f1efff", to: "#f4f6f9", a: "#818cf8", b: "#f59e0b", ink: "#4f46e5" },
  workflow: { from: "#e9faf5", to: "#f4f6f9", a: "#10b981", b: "#38bdf8", ink: "#0f766e" },
  advisor: { from: "#e8f3ff", to: "#f4f6f9", a: "#0ea5e9", b: "#8b5cf6", ink: "#0369a1" },
};

/* ---------------- scenes ---------------- */

function Pulse({ x, y, color, delay = 0, r = 60 }) {
  return (
    <circle
      cx={x}
      cy={y}
      r={r}
      fill="none"
      stroke={color}
      strokeWidth="2"
      className="bd-ring"
      style={{ animationDelay: `${delay}s` }}
    />
  );
}

function OverviewScene({ t }) {
  const skyline = [
    [40, 150], [110, 230], [180, 120], [250, 290], [320, 190], [390, 250], [460, 140], [540, 330],
    [620, 200], [700, 260], [780, 150], [860, 310], [940, 210], [1020, 270], [1100, 170],
  ];
  return (
    <>
      <g opacity="0.1" fill={t.ink}>
        {skyline.map(([x, h], i) => (
          <rect key={i} x={x} y={800 - h} width="58" height={h} rx="4" />
        ))}
      </g>
      <g opacity="0.07" fill={t.a}>
        {skyline.map(([x, h], i) => (
          <rect key={i} x={x + 28} y={800 - h - 40} width="46" height={h + 40} rx="4" />
        ))}
      </g>
      {/* shield with pulse rings */}
      <g transform="translate(930 520) scale(0.9)">
        <Pulse x={0} y={0} color={t.a} r={90} />
        <Pulse x={0} y={0} color={t.a} r={90} delay={1.7} />
        <Pulse x={0} y={0} color={t.b} r={90} delay={3.4} />
        <g className="bd-float">
          <path
            d="M0,-130 L105,-90 V12 C105,82 52,122 0,146 C-52,122 -105,82 -105,12 V-90 Z"
            fill={t.a}
            fillOpacity="0.1"
            stroke={t.ink}
            strokeOpacity="0.35"
            strokeWidth="3"
          />
          <path d="M-42,6 L-10,38 L48,-26" fill="none" stroke={t.ink} strokeOpacity="0.45" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
      {[[160, 180, 14], [300, 110, 9], [520, 200, 12], [700, 90, 8], [1100, 480, 11], [120, 520, 10]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? t.b : t.a} opacity="0.25" className="bd-float" style={{ animationDelay: `${i * 0.9}s` }} />
      ))}
    </>
  );
}

function HealthScene({ t }) {
  const crosses = [[140, 700, 0], [320, 760, 3], [560, 730, 6], [820, 770, 2], [1020, 720, 8], [1130, 760, 5]];
  return (
    <>
      {/* ECG trace */}
      <path
        d="M0 400 H260 l28 -10 28 10 H340 l26 -60 36 150 34 -190 30 120 22 -20 H620 l28 -10 28 10 H760 l26 -60 36 150 34 -190 30 120 22 -20 H1200"
        fill="none"
        stroke={t.a}
        strokeOpacity="0.45"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="bd-ecg"
      />
      <path
        d="M0 400 H260 l28 -10 28 10 H340 l26 -60 36 150 34 -190 30 120 22 -20 H620 l28 -10 28 10 H760 l26 -60 36 150 34 -190 30 120 22 -20 H1200"
        fill="none"
        stroke={t.a}
        strokeOpacity="0.08"
        strokeWidth="4"
      />
      {/* heart */}
      <g transform="translate(980 190)">
        <Pulse x={0} y={0} color={t.a} r={70} />
        <Pulse x={0} y={0} color={t.a} r={70} delay={2.2} />
        <path
          className="bd-beat"
          d="M0 70 C-120 -10 -80 -90 -30 -70 C-10 -62 0 -45 0 -45 C0 -45 10 -62 30 -70 C80 -90 120 -10 0 70 Z"
          fill={t.a}
          fillOpacity="0.14"
          stroke={t.ink}
          strokeOpacity="0.3"
          strokeWidth="3"
        />
      </g>
      {/* DNA helix */}
      <g transform="translate(110 120)" opacity="0.3">
        {Array.from({ length: 9 }).map((_, i) => {
          const y = i * 38;
          const dx = Math.sin(i * 0.8) * 34;
          return (
            <g key={i} className="bd-float" style={{ animationDelay: `${i * 0.25}s` }}>
              <line x1={-dx} y1={y} x2={dx} y2={y} stroke={t.ink} strokeWidth="2" />
              <circle cx={-dx} cy={y} r="6" fill={t.a} />
              <circle cx={dx} cy={y} r="6" fill={t.b} />
            </g>
          );
        })}
      </g>
      {/* rising medical crosses */}
      {crosses.map(([x, y, d], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g className="bd-rise" style={{ animationDelay: `${d}s` }} opacity="0.35">
            <rect x="-4" y="-14" width="8" height="28" rx="2" fill={i % 2 ? t.b : t.a} />
            <rect x="-14" y="-4" width="28" height="8" rx="2" fill={i % 2 ? t.b : t.a} />
          </g>
        </g>
      ))}
    </>
  );
}

function RecommendationsScene({ t }) {
  const bars = [90, 150, 120, 220, 180, 300, 250, 360];
  return (
    <>
      {/* rising bars */}
      <g transform="translate(700 800)">
        {bars.map((h, i) => (
          <rect
            key={i}
            x={i * 58}
            y={-h}
            width="40"
            height={h}
            rx="8"
            fill={i % 3 === 0 ? t.b : t.a}
            fillOpacity="0.16"
            className="bd-grow"
            style={{ animationDelay: `${i * 0.35}s` }}
          />
        ))}
      </g>
      {/* score ring */}
      <g transform="translate(220 230)">
        <circle r="120" fill="none" stroke={t.a} strokeOpacity="0.12" strokeWidth="22" />
        <circle r="120" fill="none" stroke={t.ink} strokeOpacity="0.28" strokeWidth="22" strokeLinecap="round" strokeDasharray="520 760" transform="rotate(-90)" />
        <g className="bd-spin">
          <circle r="160" fill="none" stroke={t.a} strokeOpacity="0.25" strokeWidth="2" strokeDasharray="4 14" />
          <circle cx="160" cy="0" r="8" fill={t.b} opacity="0.6" />
        </g>
        <text textAnchor="middle" y="16" fontSize="54" fontWeight="600" fill={t.ink} opacity="0.2">
          IRS
        </text>
      </g>
      {/* stars */}
      {[[560, 140, 1], [860, 120, 0.8], [1080, 260, 1.1], [480, 400, 0.7], [1120, 520, 0.9]].map(([x, y, s], i) => (
        <path
          key={i}
          transform={`translate(${x} ${y}) scale(${s})`}
          d="M0,-22 L6,-7 L22,-6 L10,4 L14,20 L0,11 L-14,20 L-10,4 L-22,-6 L-6,-7 Z"
          fill={t.b}
          fillOpacity="0.35"
          className="bd-pop"
          style={{ animationDelay: `${i * 0.7}s` }}
        />
      ))}
      <path d="M40 700 C240 640 360 700 560 560 S900 520 1160 300" fill="none" stroke={t.ink} strokeOpacity="0.14" strokeWidth="3" className="bd-flow" />
    </>
  );
}

function WorkflowScene({ t }) {
  const Doc = ({ x, y, rot, delay, tint }) => (
    <g transform={`translate(${x} ${y})`}>
      <g className="bd-float-slow" style={{ "--rot": `${rot}deg`, animationDelay: `${delay}s` }}>
        <rect x="-70" y="-90" width="140" height="180" rx="14" fill="#fff" fillOpacity="0.55" stroke={tint} strokeOpacity="0.35" strokeWidth="2.5" />
        <rect x="-46" y="-62" width="60" height="9" rx="4" fill={tint} fillOpacity="0.35" />
        {[-34, -10, 14, 38].map((ly, i) => (
          <rect key={i} x="-46" y={ly} width={92 - (i % 2) * 24} height="7" rx="3.5" fill={tint} fillOpacity="0.16" />
        ))}
        <circle cx="38" cy="66" r="14" fill={tint} fillOpacity="0.2" />
        <path d="M31 66 l5 5 l9 -10" fill="none" stroke={tint} strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </g>
  );
  return (
    <>
      <path d="M120 640 C320 520 420 700 640 560 S960 420 1120 250" fill="none" stroke={t.ink} strokeOpacity="0.22" strokeWidth="3" className="bd-flow" />
      <Doc x={170} y={190} rot={-8} delay={0} tint={t.ink} />
      <Doc x={1010} y={190} rot={7} delay={2} tint={t.a} />
      <Doc x={1080} y={600} rot={-5} delay={4} tint={t.b} />
      {[[420, 140], [700, 90], [330, 640], [820, 700], [1150, 400]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g className="bd-pop" style={{ animationDelay: `${i * 0.8}s` }}>
            <circle r="20" fill={t.a} fillOpacity="0.14" />
            <path d="M-8 0 l6 6 l11 -12" fill="none" stroke={t.ink} strokeOpacity="0.4" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      ))}
    </>
  );
}

function AdvisorScene({ t }) {
  const Bubble = ({ x, y, w, color, delay, tail = "left" }) => (
    <g transform={`translate(${x} ${y})`}>
      <g className="bd-float-slow" style={{ animationDelay: `${delay}s` }}>
        <rect width={w} height="70" rx="22" fill={color} fillOpacity="0.14" stroke={color} strokeOpacity="0.3" strokeWidth="2" />
        <path d={tail === "left" ? "M24 68 L12 92 L50 68 Z" : `M${w - 24} 68 L${w - 12} 92 L${w - 50} 68 Z`} fill={color} fillOpacity="0.14" stroke={color} strokeOpacity="0.3" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="32" cy="35" r="5" fill={color} fillOpacity="0.5" className="bd-pop" />
        <circle cx="52" cy="35" r="5" fill={color} fillOpacity="0.5" className="bd-pop" style={{ animationDelay: "0.4s" }} />
        <circle cx="72" cy="35" r="5" fill={color} fillOpacity="0.5" className="bd-pop" style={{ animationDelay: "0.8s" }} />
      </g>
    </g>
  );
  const waves = Array.from({ length: 36 });
  return (
    <>
      <Bubble x={90} y={130} w={200} color={t.a} delay={0} />
      <Bubble x={930} y={190} w={220} color={t.b} delay={2.5} tail="right" />
      <Bubble x={1010} y={520} w={150} color={t.a} delay={5} tail="right" />
      {/* mic */}
      <g transform="translate(1000 360)" opacity="0.9">
        <Pulse x={0} y={0} color={t.a} r={50} />
        <Pulse x={0} y={0} color={t.b} r={50} delay={2.4} />
        <g fill="none" stroke={t.ink} strokeOpacity="0.3" strokeWidth="4" strokeLinecap="round">
          <rect x="-18" y="-46" width="36" height="64" rx="18" fill={t.a} fillOpacity="0.12" />
          <path d="M-34 0 C-34 36 34 36 34 0 M0 36 V58 M-18 58 H18" />
        </g>
      </g>
      {/* sound waves */}
      <g transform="translate(70 800)">
        {waves.map((_, i) => {
          const h = 40 + Math.abs(Math.sin(i * 0.7)) * 130;
          return (
            <rect
              key={i}
              x={i * 32}
              y={-h}
              width="12"
              height={h}
              rx="6"
              fill={i % 3 === 0 ? t.b : t.a}
              fillOpacity="0.17"
              className="bd-wave"
              style={{ animationDelay: `${(i % 12) * 0.13}s` }}
            />
          );
        })}
      </g>
    </>
  );
}

const SCENES = {
  overview: OverviewScene,
  health: HealthScene,
  recommendations: RecommendationsScene,
  workflow: WorkflowScene,
  advisor: AdvisorScene,
};

export default function PageBackdrop({ variant = "overview" }) {
  const t = THEMES[variant] || THEMES.overview;
  const Scene = SCENES[variant] || OverviewScene;
  return (
    <div className="backdrop" aria-hidden="true" style={{ background: `linear-gradient(160deg, ${t.from} 0%, ${t.to} 70%)` }}>
      <div className="backdrop-blob" style={{ width: 380, height: 380, background: t.a, top: "-8%", left: "8%" }} />
      <div className="backdrop-blob" style={{ width: 320, height: 320, background: t.b, bottom: "-6%", right: "12%", animationDelay: "-6s" }} />
      <svg className="backdrop-art" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
        <Scene t={t} />
      </svg>
    </div>
  );
}
