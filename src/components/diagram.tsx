import type { ReactNode } from "react";
import { asDiagram, type Diagram as Spec } from "@/lib/diagram";

const COLORS = ["#6d5dfc", "#f97316", "#0d9488", "#e11d48", "#ca8a04"];

function Venn({ d }: { d: Extract<Spec, { type: "venn" }> }) {
  return (
    <svg viewBox="0 0 320 200" className="dg-svg" role="img" aria-label="Venn diagram">
      {d.circles.map((c, i) => (
        <circle
          key={i}
          cx={c.cx}
          cy={c.cy}
          r={c.r}
          fill={COLORS[i % COLORS.length]}
          fillOpacity={0.12}
          stroke={COLORS[i % COLORS.length]}
          strokeWidth={2}
          strokeDasharray={c.dashed ? "6 5" : undefined}
        />
      ))}
      {d.circles.map((c, i) => (
        <text key={i} x={c.cx} y={Math.max(14, c.cy - c.r + 18)} textAnchor="middle" className="dg-label" fill={COLORS[i % COLORS.length]}>
          {c.label}
        </text>
      ))}
    </svg>
  );
}

function Arrow({ x, y, angle, color = "#6b7086" }: { x: number; y: number; angle: number; color?: string }) {
  // Small triangle pointing in direction `angle` (radians, SVG coordinates).
  const s = 6;
  const p = (a: number, r: number) => `${x + Math.cos(angle + a) * r},${y + Math.sin(angle + a) * r}`;
  return <polygon points={`${p(0, s)} ${p(2.5, s)} ${p(-2.5, s)}`} fill={color} />;
}

function CircleSeating({ d }: { d: Extract<Spec, { type: "circle" }> }) {
  const n = d.seats.length;
  const C = 140;
  const R = 92;
  return (
    <svg viewBox="0 0 280 280" className="dg-svg narrow" role="img" aria-label="Circular seating">
      <circle cx={C} cy={C} r={58} fill="#f3f1ff" stroke="#d9d4ff" strokeWidth={2} />
      <text x={C} y={C + 4} textAnchor="middle" className="dg-muted">
        table
      </text>
      {d.seats.map((name, i) => {
        // Clockwise from the top: angle grows clockwise on screen because SVG's y axis points down.
        const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
        const x = C + Math.cos(a) * R;
        const y = C + Math.sin(a) * R;
        const facing = Array.isArray(d.facing) ? d.facing[i] : d.facing;
        const toCenter = a + Math.PI;
        return (
          <g key={i}>
            {facing && <Arrow x={C + Math.cos(a) * (facing === "center" ? R - 26 : R + 26)} y={C + Math.sin(a) * (facing === "center" ? R - 26 : R + 26)} angle={facing === "center" ? toCenter : a} color="#6d5dfc" />}
            <circle cx={x} cy={y} r={18} fill="#fff" stroke="#6d5dfc" strokeWidth={2} />
            <text x={x} y={y + 5} textAnchor="middle" className="dg-seat">
              {name}
            </text>
          </g>
        );
      })}
      <text x={C} y={16} textAnchor="middle" className="dg-muted">
        ↻ clockwise
      </text>
    </svg>
  );
}

function RowSeating({ d }: { d: Extract<Spec, { type: "row" }> }) {
  const w = 56;
  const width = d.seats.length * w + 20;
  return (
    <svg viewBox={`0 0 ${width} 120`} className="dg-svg" role="img" aria-label="Row seating">
      <text x={10} y={14} className="dg-muted">
        North ↑
      </text>
      <rect x={6} y={58} width={width - 12} height={8} rx={4} fill="#eceef6" />
      {d.seats.map((name, i) => {
        const x = 10 + i * w + w / 2;
        const facing = Array.isArray(d.facing) ? d.facing[i] : d.facing;
        return (
          <g key={i}>
            {facing && <Arrow x={x} y={facing === "north" ? 26 : 100} angle={facing === "north" ? -Math.PI / 2 : Math.PI / 2} color="#6d5dfc" />}
            {name ? (
              <>
                <rect x={x - 20} y={40} width={40} height={44} rx={10} fill="#fff" stroke="#6d5dfc" strokeWidth={2} />
                <text x={x} y={67} textAnchor="middle" className="dg-seat">
                  {name}
                </text>
              </>
            ) : (
              <rect x={x - 20} y={40} width={40} height={44} rx={10} fill="none" stroke="#c5c8d6" strokeDasharray="4 4" />
            )}
            <text x={x} y={116} textAnchor="middle" className="dg-tiny">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const DIRS: Record<string, [number, number]> = {
  N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0],
  NE: [Math.SQRT1_2, -Math.SQRT1_2], NW: [-Math.SQRT1_2, -Math.SQRT1_2], SE: [Math.SQRT1_2, Math.SQRT1_2], SW: [-Math.SQRT1_2, Math.SQRT1_2],
};

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
}

function Path({ d }: { d: Extract<Spec, { type: "path" }> }) {
  const pts: [number, number][] = [[0, 0]];
  for (const s of d.steps) {
    const [dx, dy] = DIRS[s.dir];
    const [x, y] = pts[pts.length - 1];
    pts.push([x + dx * s.dist, y + dy * s.dist]);
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const W = 300, H = 210, pad = 34;
  const scale = Math.min((W - 2 * pad) / Math.max(maxX - minX, 1), (H - 2 * pad) / Math.max(maxY - minY, 1));
  const P = ([x, y]: [number, number]) => [pad + (x - minX) * scale + ((W - 2 * pad) - (maxX - minX) * scale) / 2, pad + (y - minY) * scale + ((H - 2 * pad) - (maxY - minY) * scale) / 2] as const;
  const end = pts[pts.length - 1];
  const disp = Math.hypot(end[0], end[1]);
  const [sx, sy] = P(pts[0]);
  const [ex, ey] = P(end);
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} className="dg-svg" role="img" aria-label="Direction path">
      <defs>
        <marker id="dg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#6d5dfc" />
        </marker>
      </defs>
      <g className="dg-compass" transform={`translate(${W - 22},22)`}>
        <circle r={15} fill="#fff" stroke="#e7e8f1" />
        <text y={-5} textAnchor="middle">N</text>
        <path d="M0,-2 L3,6 L0,4 L-3,6 z" fill="#e11d48" />
      </g>
      {disp > 0.001 && <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="#f97316" strokeWidth={2} strokeDasharray="6 5" />}
      {pts.slice(1).map((p, i) => {
        const [x1, y1] = P(pts[i]);
        const [x2, y2] = P(p);
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#6d5dfc" strokeWidth={3} markerEnd="url(#dg-arrow)" />
            <text x={(x1 + x2) / 2 + (y1 === y2 ? 0 : 10)} y={(y1 + y2) / 2 + (y1 === y2 ? -7 : 4)} textAnchor="middle" className="dg-tiny strong">
              {fmt(d.steps[i].dist)}
            </text>
          </g>
        );
      })}
      <circle cx={sx} cy={sy} r={6} fill="#16a34a" />
      <text x={sx} y={sy + 20} textAnchor="middle" className="dg-label">{d.start}</text>
      <circle cx={ex} cy={ey} r={6} fill="#e11d48" />
      {d.end && <text x={ex} y={ey - 12} textAnchor="middle" className="dg-label">{d.end}</text>}
      <text x={10} y={H + 18} className="dg-muted">
        {disp > 0.001 ? `Straight-line distance from ${d.start}: ${fmt(Math.round(disp * 100) / 100)}` : `Back at ${d.start}`}
      </text>
    </svg>
  );
}

function Family({ d }: { d: Extract<Spec, { type: "family" }> }) {
  const couples = d.couples ?? [];
  const kids = d.children ?? [];
  const spouse = new Map<string, string>();
  couples.forEach(([a, b]) => { spouse.set(a, b); spouse.set(b, a); });
  const parentsOf = new Map(kids.map((k) => [k.child, k.parents]));
  // Generation: children sit one row below their parents; spouses share a row.
  const gen = new Map(d.people.map((p) => [p.id, 0]));
  for (let pass = 0; pass < 20; pass++) {
    let changed = false;
    for (const k of kids) {
      const g = Math.max(...k.parents.map((p) => gen.get(p) ?? 0)) + 1;
      if ((gen.get(k.child) ?? 0) < g) { gen.set(k.child, g); changed = true; }
    }
    for (const [a, b] of couples) {
      const g = Math.max(gen.get(a) ?? 0, gen.get(b) ?? 0);
      if (gen.get(a) !== g || gen.get(b) !== g) { gen.set(a, g); gen.set(b, g); changed = true; }
    }
    if (!changed) break;
  }
  const rows = [...new Set(gen.values())].sort((a, b) => a - b);
  const x = new Map<string, number>();
  const order = new Map(d.people.map((p, i) => [p.id, i]));
  const placedRows: string[][] = [];
  for (const g of rows) {
    const ids = d.people.filter((p) => gen.get(p.id) === g).map((p) => p.id);
    const key = (id: string): number => {
      const ps = parentsOf.get(id);
      if (ps) return ps.reduce((s, p) => s + (x.get(p) ?? 0), 0) / ps.length;
      const sp = spouse.get(id);
      if (sp && parentsOf.get(sp)) return key(sp) + 0.01;
      return (order.get(id) ?? 0) * 0.001;
    };
    const sorted = [...ids].sort((a, b) => key(a) - key(b));
    const row: string[] = [];
    for (const id of sorted) {
      if (row.includes(id)) continue;
      row.push(id);
      const sp = spouse.get(id);
      if (sp && ids.includes(sp) && !row.includes(sp)) row.push(sp);
    }
    row.forEach((id, i) => x.set(id, i));
    placedRows.push(row);
  }
  const widest = Math.max(...placedRows.map((r) => r.length));
  const GAP = 92, ROW = 96, W = Math.max(widest * GAP + 20, 200);
  const pos = new Map<string, [number, number]>();
  placedRows.forEach((row, r) => {
    const offset = (W - row.length * GAP) / 2 + GAP / 2;
    row.forEach((id, i) => pos.set(id, [offset + i * GAP, 34 + r * ROW]));
  });
  const H = 34 + (placedRows.length - 1) * ROW + 50;
  const highlight = new Set(d.highlight ?? []);
  const lines: ReactNode[] = [];
  couples.forEach(([a, b], i) => {
    const pa = pos.get(a), pb = pos.get(b);
    if (!pa || !pb) return;
    lines.push(<line key={`c${i}`} x1={pa[0]} y1={pa[1] - 3} x2={pb[0]} y2={pb[1] - 3} stroke="#e11d48" strokeWidth={2} />);
    lines.push(<line key={`c2${i}`} x1={pa[0]} y1={pa[1] + 3} x2={pb[0]} y2={pb[1] + 3} stroke="#e11d48" strokeWidth={2} />);
  });
  kids.forEach((k, i) => {
    const pc = pos.get(k.child);
    const ps = k.parents.map((p) => pos.get(p)).filter(Boolean) as [number, number][];
    if (!pc || !ps.length) return;
    const mx = ps.reduce((s, p) => s + p[0], 0) / ps.length;
    const my = ps[0][1];
    const midY = (my + pc[1]) / 2;
    lines.push(<path key={`k${i}`} d={`M${mx},${my + 4} V${midY} H${pc[0]} V${pc[1] - 20}`} fill="none" stroke="#9ca3af" strokeWidth={2} />);
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="dg-svg" role="img" aria-label="Family tree">
      {lines}
      {d.people.map((p) => {
        const at = pos.get(p.id);
        if (!at) return null;
        const [cx, cy] = at;
        const hl = highlight.has(p.id);
        const fill = hl ? "#fff4e0" : "#fff";
        const stroke = hl ? "#f97316" : p.gender === "f" ? "#e11d48" : p.gender === "m" ? "#2563eb" : "#6b7086";
        return (
          <g key={p.id}>
            {p.gender === "f" ? (
              <circle cx={cx} cy={cy} r={19} fill={fill} stroke={stroke} strokeWidth={2.5} />
            ) : (
              <rect x={cx - 19} y={cy - 19} width={38} height={38} rx={p.gender === "m" ? 4 : 12} fill={fill} stroke={stroke} strokeWidth={2.5} />
            )}
            <text x={cx} y={cy + 5} textAnchor="middle" className="dg-seat">{p.id}</text>
            {p.label !== p.id && <text x={cx} y={cy + 36} textAnchor="middle" className="dg-tiny">{p.label}</text>}
          </g>
        );
      })}
    </svg>
  );
}


// Data-interpretation charts. Categorical slots in fixed order (validated default palette: blue, orange, aqua, yellow, …).
const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const INK = "#191919";
const INK_2 = "#666666";
const GRID = "#e6e6ea";

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x * p >= v) ?? 10;
  return m * p;
}
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function ChartLegend({ names }: { names: string[] }) {
  if (names.length < 2) return null;
  return (
    <p className="dg-chart-legend">
      {names.map((n, i) => (
        <span key={n}>
          <i style={{ background: SERIES[i] }} />
          {n}
        </span>
      ))}
    </p>
  );
}

function BarLine({ d }: { d: Extract<Spec, { type: "bar" | "line" }> }) {
  const W = 420, H = 240, L = 40, R = 12, T = 16, B = 42;
  const max = niceMax(Math.max(...d.series.flatMap((s) => s.values)));
  const plotW = W - L - R, plotH = H - T - B;
  const y = (v: number) => T + plotH - (v / max) * plotH;
  const band = plotW / d.categories.length;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const n = d.series.length;
  const gap = 2; // surface gap between adjacent bars
  const barW = Math.max(4, Math.min(28, (band * 0.72 - gap * (n - 1)) / n));
  const unit = d.unit ? ` ${d.unit}` : "";
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="dg-svg" role="img" aria-label={d.type === "bar" ? "Bar chart" : "Line graph"}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={L - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10} fill={INK_2}>{num(t)}</text>
          </g>
        ))}
        {d.categories.map((c, i) => (
          <text key={c} x={L + band * i + band / 2} y={H - B + 16} textAnchor="middle" fontSize={10.5} fill={INK}>{c}</text>
        ))}
        {d.type === "bar"
          ? d.series.map((s, si) =>
              s.values.map((v, i) => {
                const x = L + band * i + (band - (barW * n + gap * (n - 1))) / 2 + si * (barW + gap);
                const top = y(v);
                const h = Math.max(0, T + plotH - top);
                const r = Math.min(4, h, barW / 2);
                return (
                  <g key={`${si}-${i}`}>
                    <title>{`${s.name}, ${d.categories[i]}: ${num(v)}${unit}`}</title>
                    {/* rounded data end, square at the baseline */}
                    <path
                      d={`M${x},${T + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${T + plotH} Z`}
                      fill={SERIES[si]}
                    />
                    <text x={x + barW / 2} y={top - 4} textAnchor="middle" fontSize={9.5} fill={INK}>{num(v)}</text>
                  </g>
                );
              }),
            )
          : d.series.map((s, si) => (
              <g key={si}>
                <polyline
                  fill="none"
                  stroke={SERIES[si]}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  points={s.values.map((v, i) => `${L + band * i + band / 2},${y(v)}`).join(" ")}
                />
                {s.values.map((v, i) => (
                  <g key={i}>
                    <title>{`${s.name}, ${d.categories[i]}: ${num(v)}${unit}`}</title>
                    <circle cx={L + band * i + band / 2} cy={y(v)} r={4} fill={SERIES[si]} stroke="#fff" strokeWidth={2} />
                    <text x={L + band * i + band / 2} y={n > 1 && si % 2 === 1 ? y(v) + 15 : y(v) - 8} textAnchor="middle" fontSize={9.5} fill={INK}>{num(v)}</text>
                  </g>
                ))}
              </g>
            ))}
        <line x1={L} x2={W - R} y1={T + plotH} y2={T + plotH} stroke={INK_2} strokeWidth={1} />
        {d.unit && <text x={L} y={10} fontSize={10} fill={INK_2}>({d.unit})</text>}
      </svg>
      <ChartLegend names={d.series.map((s) => s.name)} />
    </>
  );
}

function Pie({ d }: { d: Extract<Spec, { type: "pie" }> }) {
  const total = d.slices.reduce((n, s) => n + s.value, 0);
  const cx = 110, cy = 110, r = 92;
  const start = (i: number) => -Math.PI / 2 + (d.slices.slice(0, i).reduce((n, x) => n + x.value, 0) / total) * Math.PI * 2;
  const arcs = d.slices.map((s, i) => {
    const a0 = start(i);
    const a1 = start(i + 1);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a: number) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
    return { s, i, d: `M${cx},${cy} L${p(a0)} A${r},${r} 0 ${large} 1 ${p(a1)} Z` };
  });
  const unit = d.unit ?? "";
  return (
    <div className="dg-pie">
      <svg viewBox="0 0 220 220" className="dg-svg dg-pie-svg" role="img" aria-label="Pie chart">
        {arcs.map((a) => (
          <path key={a.i} d={a.d} fill={SERIES[a.i]} stroke="#fff" strokeWidth={2}>
            <title>{`${a.s.label}: ${num(a.s.value)}${unit}`}</title>
          </path>
        ))}
      </svg>
      <ul className="dg-pie-legend">
        {d.slices.map((s, i) => (
          <li key={s.label}>
            <i style={{ background: SERIES[i] }} />
            <span>{s.label}</span>
            <b>
              {num(s.value)}
              {unit}
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Geo({ d }: { d: Extract<Spec, { type: "geo" }> }) {
  const pts = new Map(d.points.map((p) => [p.id, p]));
  const cx = d.points.reduce((a, p) => a + p.x, 0) / d.points.length;
  const cy = d.points.reduce((a, p) => a + p.y, 0) / d.points.length;
  // Labels sit just outside the figure: pushed away from its centre.
  const away = (x: number, y: number, by: number) => {
    const dx = x - cx, dy = y - cy, len = Math.hypot(dx, dy) || 1;
    return { x: x + (dx / len) * by, y: y + (dy / len) * by };
  };
  const ink = "#3b3564", accent = COLORS[0];
  return (
    <svg viewBox="-20 -16 360 252" className="dg-svg" role="img" aria-label="Geometry figure">
      {d.shade && (
        <polygon points={d.shade.map((id) => pts.get(id)).filter(Boolean).map((p) => `${p!.x},${p!.y}`).join(" ")} fill={accent} fillOpacity={0.12} />
      )}
      {(d.ellipses ?? []).map((e, i) => (
        <ellipse key={i} cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry} fill="none" stroke={ink} strokeWidth={2} strokeDasharray={e.dashed ? "5 4" : undefined} />
      ))}
      {(d.circles ?? []).map((c, i) => (
        <g key={i}>
          <circle cx={c.cx} cy={c.cy} r={c.r} fill={accent} fillOpacity={0.06} stroke={accent} strokeWidth={2} strokeDasharray={c.dashed ? "5 4" : undefined} />
          {c.label && <text x={c.cx} y={c.cy - c.r - 6} textAnchor="middle" className="dg-label" fill={accent}>{c.label}</text>}
        </g>
      ))}
      {(d.segments ?? []).map((sg, i) => {
        const a = pts.get(sg.from), b = pts.get(sg.to);
        if (!a || !b) return null;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        // Side label: off the middle of the side, on the outer side.
        let nx = -(b.y - a.y), ny = b.x - a.x;
        const len = Math.hypot(nx, ny) || 1;
        nx /= len; ny /= len;
        if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
        return (
          <g key={i}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={ink} strokeWidth={2} strokeDasharray={sg.dashed ? "5 4" : undefined} />
            {sg.label && <text x={mx + nx * 17} y={my + ny * 17 + 4} textAnchor="middle" className="dg-small" fill="#c2410c">{sg.label}</text>}
          </g>
        );
      })}
      {(d.angles ?? []).map((an, i) => {
        const o = pts.get(an.at), p = pts.get(an.from), q = pts.get(an.to);
        if (!o || !p || !q) return null;
        const u = (t: { x: number; y: number }) => { const dx = t.x - o.x, dy = t.y - o.y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; };
        const a = u(p), b = u(q);
        if (an.right) {
          const r = 12;
          return <polyline key={i} points={`${o.x + a.x * r},${o.y + a.y * r} ${o.x + (a.x + b.x) * r},${o.y + (a.y + b.y) * r} ${o.x + b.x * r},${o.y + b.y * r}`} fill="none" stroke={ink} strokeWidth={1.5} />;
        }
        const r = 22;
        const cross = a.x * b.y - a.y * b.x;
        const bis = { x: a.x + b.x, y: a.y + b.y }, bl = Math.hypot(bis.x, bis.y) || 1;
        return (
          <g key={i}>
            <path d={`M ${o.x + a.x * r} ${o.y + a.y * r} A ${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${o.x + b.x * r} ${o.y + b.y * r}`} fill="none" stroke={COLORS[1]} strokeWidth={1.8} />
            {an.label && <text x={o.x + (bis.x / bl) * (r + 14)} y={o.y + (bis.y / bl) * (r + 14) + 4} textAnchor="middle" className="dg-small" fill={COLORS[1]}>{an.label}</text>}
          </g>
        );
      })}
      {d.points.filter((p) => !p.hide).map((p) => {
        const l = away(p.x, p.y, 14);
        return (
          <g key={p.id}>
            <circle cx={p.x} cy={p.y} r={3} fill={ink} />
            <text x={l.x} y={l.y + 4} textAnchor="middle" className="dg-label" fill={ink}>{p.label ?? p.id}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Figures({ d }: { d: Extract<Spec, { type: "figures" }> }) {
  const ink = "#2f2a55";
  const fillOf = (f?: "solid" | "shade" | null) => (f === "solid" ? ink : f === "shade" ? "#b9b1ff" : "none");
  return (
    <div className="dg-figs">
      {d.panels.map((p, i) => (
        <div key={i} className={`dg-fig ${p.question ? "q" : ""}`}>
          <svg viewBox="-4 -4 108 108" role="img" aria-label={p.label ?? `Figure ${i + 1}`}>
            <rect x={-2} y={-2} width={104} height={104} rx={8} fill="#fff" stroke="#d9dcea" />
            {p.question ? (
              <text x={50} y={64} textAnchor="middle" fontSize={44} fontWeight={700} fill="#a39bff">?</text>
            ) : (
              <g transform={p.flip === "h" ? "translate(100 0) scale(-1 1)" : p.flip === "v" ? "translate(0 100) scale(1 -1)" : undefined}>
                {p.items.map((it, j) => {
                  switch (it.k) {
                    case "line":
                      return <line key={j} x1={it.x1} y1={it.y1} x2={it.x2} y2={it.y2} stroke={ink} strokeWidth={2.2} strokeDasharray={it.dashed ? "4 3" : undefined} strokeLinecap="round" />;
                    case "arrow": {
                      const ang = Math.atan2(it.y2 - it.y1, it.x2 - it.x1), s = 6;
                      const tip = (a: number) => `${it.x2 - Math.cos(ang + a) * s},${it.y2 - Math.sin(ang + a) * s}`;
                      return (
                        <g key={j}>
                          <line x1={it.x1} y1={it.y1} x2={it.x2} y2={it.y2} stroke={ink} strokeWidth={2.2} strokeLinecap="round" />
                          <polygon points={`${it.x2},${it.y2} ${tip(0.5)} ${tip(-0.5)}`} fill={ink} />
                        </g>
                      );
                    }
                    case "circle":
                      return <circle key={j} cx={it.cx} cy={it.cy} r={it.r} fill={fillOf(it.fill)} stroke={ink} strokeWidth={2.2} />;
                    case "rect":
                      return <rect key={j} x={it.x} y={it.y} width={it.w} height={it.h} fill={fillOf(it.fill)} stroke={ink} strokeWidth={2.2} />;
                    case "poly": {
                      const pts = it.points.map(([x, y]) => `${x},${y}`).join(" ");
                      return it.closed === false ? (
                        <polyline key={j} points={pts} fill="none" stroke={ink} strokeWidth={2.2} strokeLinejoin="round" />
                      ) : (
                        <polygon key={j} points={pts} fill={fillOf(it.fill)} stroke={ink} strokeWidth={2.2} strokeLinejoin="round" />
                      );
                    }
                    case "text":
                      return <text key={j} x={it.x} y={it.y} textAnchor="middle" dominantBaseline="central" fontSize={it.size ?? 22} fontWeight={700} fill={ink}>{it.t}</text>;
                  }
                })}
              </g>
            )}
          </svg>
          {p.label && <small>{p.label}</small>}
        </div>
      ))}
    </div>
  );
}

function Timeline({ d }: { d: Extract<Spec, { type: "timeline" }> }) {
  return (
    <ol className="dg-timeline">
      {d.events.map((e, i) => (
        <li key={i}>
          <b>{e.when}</b>
          <span>{e.label}</span>
        </li>
      ))}
    </ol>
  );
}

export function Diagram({ spec, compact = false }: { spec: unknown; compact?: boolean }) {
  const d = asDiagram(spec);
  if (!d) return null;
  let body: ReactNode;
  switch (d.type) {
    case "venn": body = <Venn d={d} />; break;
    case "circle": body = <CircleSeating d={d} />; break;
    case "row": body = <RowSeating d={d} />; break;
    case "path": body = <Path d={d} />; break;
    case "family": body = <Family d={d} />; break;
    case "order":
      body = (
        <div className="dg-order">
          {d.axis && <small>{d.axis}</small>}
          <div>
            {d.items.map((it, i) => (
              <span key={i} className="dg-order-item">
                <b>{it}</b>
                {i < d.items.length - 1 && <i>→</i>}
              </span>
            ))}
          </div>
        </div>
      );
      break;
    case "bar":
    case "line":
      body = <BarLine d={d} />;
      break;
    case "pie":
      body = <Pie d={d} />;
      break;
    case "geo":
      body = <Geo d={d} />;
      break;
    case "figures":
      body = <Figures d={d} />;
      break;
    case "timeline":
      body = <Timeline d={d} />;
      break;
    case "grid":
      body = (
        <div className="dg-grid-wrap">
          <table className="dg-grid">
            <thead><tr>{d.headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
            <tbody>{d.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
      break;
  }
  return (
    <figure className={`dg ${compact ? "compact" : ""}`}>
      {d.title && <figcaption>{d.title}</figcaption>}
      {body}
      {d.type === "family" && (
        <p className="dg-legend">
          <span className="sq" /> male <span className="ci" /> female <span className="mar">=</span> married
        </p>
      )}
      {d.note && <p className="dg-note">{d.note}</p>}
    </figure>
  );
}
