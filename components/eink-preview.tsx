import { PANEL, bookTop, dotX, paceText, type DisplayPayload } from "@/lib/display";

const B = "#111", Wh = "#fff";

function Line({ y, value, total }: { y: number; value: number; total: number }) {
  const { LINE_X0: x0, LINE_X1: x1 } = PANEL;
  const dx = dotX(x0, x1, value, total);
  return (
    <g>
      <rect x={x0} y={y - 2} width={x1 - x0} height={5} fill={B} />
      <circle cx={x0} cy={y} r={5} fill={Wh} stroke={B} strokeWidth={3} />
      <circle cx={x1} cy={y} r={5} fill={Wh} stroke={B} strokeWidth={3} />
      <circle cx={dx} cy={y} r={PANEL.HALO_R} fill={Wh} />
      <circle cx={dx} cy={y} r={PANEL.DOT_R} fill={B} />
    </g>
  );
}

/** What the ESP32 desk display draws for this payload: same geometry as the firmware, rendered as SVG. */
export function EinkPreview({ p }: { p: DisplayPayload }) {
  const { W, H, MARGIN: M } = PANEL;
  const g = p.goal;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[400px] rounded-md border-[10px] border-[#d9d9d4] bg-white" role="img" aria-label="Preview of the e-ink desk display" fontFamily="Helvetica, Arial, sans-serif" style={{ boxShadow: "0 0 0 1px var(--line-muted)" }}>
      <rect x={M} y={22} width={18} height={5} fill={B} />
      <circle cx={M + 24} cy={24} r={5} fill={Wh} stroke={B} strokeWidth={3} />
      <text x={M + 38} y={30} fontSize={17} fontWeight={700} fill={B}>Now reading</text>
      <line x1={0} y1={40.5} x2={W} y2={40.5} stroke={B} />
      {p.reading.length === 0 && <text x={M} y={110} fontSize={13} fontWeight={700} fill={B}>Nothing on the line right now.</text>}
      {p.reading.map((b, i) => {
        const top = bookTop(i, p.reading.length, !!g);
        return (
          <g key={i}>
            <text x={M} y={top + PANEL.TITLE_DY} fontSize={13} fontWeight={700} fill={B}>{b.title.length > 34 ? b.title.slice(0, 31) + "..." : b.title}</text>
            <text x={W - M} y={top + PANEL.TITLE_DY} fontSize={12} textAnchor="end" fill={B}>p. {b.page} / {b.pages}</text>
            <text x={M} y={top + PANEL.AUTHOR_DY} fontSize={12} fill={B}>{b.author}</text>
            <Line y={top + PANEL.LINE_DY} value={b.page} total={b.pages} />
          </g>
        );
      })}
      {g && (
        <g>
          <line x1={0} y1={H - 65.5} x2={W} y2={H - 65.5} stroke={B} />
          <text x={M} y={H - 44} fontSize={13} fontWeight={700} fill={B}>{g.done} of {g.target} {g.kind}</text>
          <text x={W - M} y={H - 44} fontSize={12} textAnchor="end" fill={B}>{paceText(g.done, g.expected)}</text>
          <Line y={H - 20} value={g.done} total={g.target} />
          <rect x={dotX(PANEL.LINE_X0, PANEL.LINE_X1, Math.round(g.expected), g.target) - 1} y={H - 34} width={3} height={9} fill={B} />
        </g>
      )}
    </svg>
  );
}
