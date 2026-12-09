import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { STATUS_BADGE, STATUS_LABEL, type Status } from "@/lib/constants";

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/** Input styles without a width, for inline filters. */
export const inputBase =
  "h-9 rounded-md border border-border-strong/70 bg-surface px-3 text-[13px] text-text outline-none transition-colors duration-150 placeholder:text-muted/70 hover:border-border-strong focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-60";

export const inputClass = `w-full ${inputBase}`;

const buttonBase =
  "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60";

export const buttonClass = {
  primary: `${buttonBase} bg-primary text-on-primary hover:bg-primary-hover`,
  secondary: `${buttonBase} border border-border-strong/70 bg-surface text-text hover:border-border-strong hover:bg-surface-2`,
  danger: `${buttonBase} border border-danger/40 text-danger hover:bg-danger/10`,
  ghost: `${buttonBase} hover:bg-surface-2`,
};

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonClass }) {
  return <button className={cn(buttonClass[variant], className)} {...props} />;
}

export function LinkButton({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof buttonClass }) {
  return <Link className={cn(buttonClass[variant], className)} {...props} />;
}

export function Field({
  label,
  name,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={name} className="text-[13px] font-medium text-text">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Card({ className, children, id }: { className?: string; children: ReactNode; id?: string }) {
  return (
    <div id={id} className={cn("rounded-lg border border-border bg-surface", className)}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-text">{title}</h1>
        {subtitle ? <div className="mt-0.5 text-[13px] text-muted">{subtitle}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap uppercase", STATUS_BADGE[status])}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "success"; children: ReactNode }) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn(
        "rounded-md border px-3 py-2 text-sm",
        kind === "error"
          ? "border-danger/30 bg-danger/10 text-danger"
          : "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300"
      )}
    >
      {children}
    </div>
  );
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

/** The team works in UTC+8; the server runs in UTC, so times are pinned to this zone. */
export const APP_TIME_ZONE = "Asia/Singapore";

export function formatDateTime(value: string, withSeconds = false) {
  return new Date(value).toLocaleString("en-PH", {
    timeZone: APP_TIME_ZONE,
    ...(withSeconds ? { second: "2-digit" as const } : {}),
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Shared table styles: dense rows, sticky header. */
export const table = {
  wrap: "overflow-x-auto",
  table: "w-full text-[13px]",
  thead: "sticky top-0 z-10 bg-surface-2 text-left text-[11px] font-semibold tracking-wider text-muted uppercase",
  th: "px-3 py-2.5 font-semibold first:pl-4 last:pr-4",
  tbody: "divide-y divide-border",
  tr: "transition-colors duration-150 hover:bg-primary-soft/40",
  td: "h-10 px-3 first:pl-4 last:pr-4",
};

export function CardTitle({ title, hint, actions }: { title: string; hint?: string; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-[14px] font-semibold text-text">{title}</h2>
        {hint ? <p className="text-[12px] text-muted">{hint}</p> : null}
      </div>
      {actions}
    </div>
  );
}
