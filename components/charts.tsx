"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const C = {
  accent: "#ff4655",
  ok: "#2dd4a7",
  warn: "#ffb454",
  muted: "#8b93a7",
  line: "#26314d",
  card: "#1a2338",
};

const tooltipStyle = {
  backgroundColor: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: 8,
  fontSize: 12,
  color: "#e7ebf4",
};

export function PlayerRadar({ data }: { data: { axis: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <RadarChart data={data} outerRadius="72%">
        <PolarGrid stroke={C.line} />
        <PolarAngleAxis dataKey="axis" tick={{ fill: C.muted, fontSize: 11 }} />
        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
        <Radar dataKey="value" stroke={C.accent} fill={C.accent} fillOpacity={0.35} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Math.round(Number(v))}/100`]} />
      </RadarChart>
    </ResponsiveContainer>
  );
}

export function RoundTypeBars({
  data,
}: {
  data: { name: string; wr: number | null; sample: string }[];
}) {
  const rows = data.filter((d) => d.wr !== null) as {
    name: string;
    wr: number;
    sample: string;
  }[];
  if (rows.length === 0)
    return <p className="py-10 text-center text-sm text-muted">Round tipi verisi yok.</p>;
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={rows} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
        <CartesianGrid stroke={C.line} vertical={false} />
        <XAxis dataKey="name" tick={{ fill: C.muted, fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 100]} tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
        <ReferenceLine y={50} stroke={C.muted} strokeDasharray="4 4" />
        <Tooltip
          contentStyle={tooltipStyle}
          cursor={{ fill: "#ffffff08" }}
          formatter={(v, _n, item) => [
            `${Math.round(Number(v))}% (${item?.payload?.sample})`,
            "Kazanma",
          ]}
        />
        <Bar dataKey="wr" radius={[4, 4, 0, 0]}>
          {rows.map((r) => (
            <Cell key={r.name} fill={r.wr >= 50 ? C.ok : r.wr >= 40 ? C.warn : C.accent} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function FormChart({
  data,
}: {
  data: { label: string; roundDiff: number; won: boolean }[];
}) {
  if (data.length < 2)
    return <p className="py-10 text-center text-sm text-muted">Form eğrisi için en az 2 maç gerekli.</p>;
  const rows = data.map((d, i) => ({ ...d, i: i + 1 }));
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={rows} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
        <CartesianGrid stroke={C.line} vertical={false} />
        <XAxis dataKey="i" tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
        <ReferenceLine y={0} stroke={C.muted} strokeDasharray="4 4" />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(v) => [`${Number(v) > 0 ? "+" : ""}${v} round farkı`]}
          labelFormatter={(i) => rows[Number(i) - 1]?.label ?? ""}
        />
        <Line
          type="monotone"
          dataKey="roundDiff"
          stroke={C.accent}
          strokeWidth={2}
          dot={({ cx, cy, payload }) => (
            <circle
              key={payload.i}
              cx={cx}
              cy={cy}
              r={4}
              fill={payload.won ? C.ok : C.accent}
              stroke="none"
            />
          )}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function MiniBar({ value, color }: { value: number | null; color?: string }) {
  if (value === null) return <span className="text-xs text-muted">—</span>;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded bg-line">
        <div
          className="h-full rounded"
          style={{
            width: `${v}%`,
            backgroundColor: color ?? (v >= 60 ? C.ok : v >= 40 ? C.warn : C.accent),
          }}
        />
      </div>
      <span className="font-mono text-xs">{Math.round(v)}</span>
    </div>
  );
}
