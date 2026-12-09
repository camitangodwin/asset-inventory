"use client";

import { useRef } from "react";
import { DEVICE_TYPES, STATUSES, STATUS_LABEL } from "@/lib/constants";
import { AGE_BUCKETS, WARRANTY_STATES } from "@/lib/asset-age";
import { inputClass, inputBase, cn } from "@/components/ui";

type Props = {
  action: string;
  values: { q?: string; status: string; device: string; model: string; department: string; age: string; warranty: string };
  models: string[];
  departments: { id: string; name: string }[];
  showSearch?: boolean;
};

/** GET form: filters live in the URL so links can be shared and bookmarked. */
export function AssetFilterBar({ action, values, models, departments, showSearch = true }: Props) {
  const ref = useRef<HTMLFormElement>(null);
  const submit = () => ref.current?.requestSubmit();
  const select = cn(inputBase, "min-w-0 py-1.5");
  const active = Boolean(
    values.q || values.status || values.device || values.model || values.department || values.age || values.warranty
  );

  return (
    <form ref={ref} action={action} method="get" className="flex flex-wrap items-center gap-2">
      {showSearch ? (
        <input
          type="search"
          name="q"
          defaultValue={values.q}
          placeholder="Search tag, serial, computer name, model, person…"
          className={cn(inputClass, "py-1.5 sm:w-80")}
          aria-label="Search assets"
        />
      ) : null}
      <select name="status" defaultValue={values.status} onChange={submit} className={select} aria-label="Status">
        <option value="">All statuses</option>
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      <select name="device" defaultValue={values.device} onChange={submit} className={select} aria-label="Device type">
        <option value="">All devices</option>
        {DEVICE_TYPES.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>
      <select name="model" defaultValue={values.model} onChange={submit} className={cn(select, "max-w-56")} aria-label="Model">
        <option value="">All models</option>
        {models.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <select name="department" defaultValue={values.department} onChange={submit} className={select} aria-label="Department">
        <option value="">All departments</option>
        {departments.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
        <option value="none">No holder</option>
      </select>
      <select name="age" defaultValue={values.age} onChange={submit} className={select} aria-label="Age">
        <option value="">Any age</option>
        {AGE_BUCKETS.map((b) => (
          <option key={b.key} value={b.key}>
            {b.label}
          </option>
        ))}
      </select>
      <select name="warranty" defaultValue={values.warranty} onChange={submit} className={select} aria-label="Warranty">
        <option value="">Any warranty</option>
        {WARRANTY_STATES.map((w) => (
          <option key={w.key} value={w.key}>
            {w.label}
          </option>
        ))}
      </select>
      {showSearch ? (
        <button type="submit" className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-2">
          Search
        </button>
      ) : null}
      {active ? (
        <a href={action} className="px-2 text-sm text-muted hover:text-primary">
          Clear
        </a>
      ) : null}
    </form>
  );
}
