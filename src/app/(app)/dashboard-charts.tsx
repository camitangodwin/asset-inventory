"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { STATUS_COLOR, STATUS_LABEL, type Status } from "@/lib/constants";

const axis = { fontSize: 12, fill: "var(--muted)", fontFamily: "var(--font-fira-sans)" };
const tooltipStyle = {
  contentStyle: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    fontSize: 12,
    color: "var(--text)",
  },
  cursor: { fill: "var(--surface-2)" },
};

type ModelRow = { model: string; total: number } & Record<Status, number>;

export function ModelStatusChart({ data, statuses }: { data: ModelRow[]; statuses: Status[] }) {
  const height = Math.max(260, data.length * 30 + 60);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" tick={axis} allowDecimals={false} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="model" width={170} tick={axis} axisLine={false} tickLine={false} interval={0} />
          <Tooltip {...tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
          {statuses.map((s, i) => (
            <Bar
              key={s}
              dataKey={s}
              name={STATUS_LABEL[s]}
              stackId="a"
              fill={STATUS_COLOR[s]}
              radius={i === statuses.length - 1 ? [0, 3, 3, 0] : 0}
              maxBarSize={20}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusDonut({ data }: { data: { status: Status; label: string; value: number }[] }) {
  const total = data.reduce((n, d) => n + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-52 w-52 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="label" innerRadius="62%" outerRadius="100%" paddingAngle={1} stroke="var(--surface)" strokeWidth={2}>
              {data.map((d) => (
                <Cell key={d.status} fill={STATUS_COLOR[d.status]} />
              ))}
            </Pie>
            <Tooltip {...tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-2xl font-semibold tabular-nums">{total}</p>
            <p className="text-xs text-muted">total</p>
          </div>
        </div>
      </div>
      <ul className="flex w-full flex-col gap-2 text-sm">
        {data.map((d) => (
          <li key={d.status} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: STATUS_COLOR[d.status] }} />
            <span className="flex-1">{d.label}</span>
            <span className="tabular-nums">{d.value}</span>
            <span className="w-12 text-right text-xs text-muted tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DepartmentBars({ data }: { data: { name: string; count: number }[] }) {
  if (data.length === 0) return <p className="text-sm text-muted">Nothing assigned.</p>;
  const height = Math.max(200, data.length * 30 + 20);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" tick={axis} allowDecimals={false} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={110} tick={axis} axisLine={false} tickLine={false} interval={0} />
          <Tooltip {...tooltipStyle} />
          <Bar dataKey="count" name="Units" fill={STATUS_COLOR.assigned} radius={[0, 3, 3, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
