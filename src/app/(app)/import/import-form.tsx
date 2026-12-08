"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Alert, Button, StatusBadge, inputClass } from "@/components/ui";
import { importAssets, type ImportResult } from "./actions";

export function ImportForm() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();

  const run = (mode: "preview" | "commit") => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    fd.set("mode", mode);
    start(async () => setResult(await importAssets(fd)));
  };

  const s = result?.summary;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept=".xlsx,.xlsm,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setResult(null);
          }}
          className={`${inputClass} max-w-md file:mr-3 file:rounded file:border-0 file:bg-primary-soft file:px-2 file:py-1 file:text-primary`}
          aria-label="Spreadsheet file"
        />
        <Button type="button" variant="secondary" disabled={!file || pending} onClick={() => run("preview")}>
          {pending && !result ? "Reading…" : "Preview"}
        </Button>
      </div>

      {result?.message ? <Alert kind={result.ok ? "success" : "error"}>{result.message}</Alert> : null}

      {s ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ["Rows OK", s.total],
            ["New assets", s.newAssets],
            ["Updates", s.updates],
            ["New people", s.newPeople],
            ["New departments", s.newDepartments],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted">{label}</p>
              <p className="text-xl font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </div>
      ) : null}

      {result?.errors?.length ? (
        <div className="rounded-lg border border-danger/30 p-3">
          <p className="mb-2 text-sm font-medium text-danger">{result.errors.length} row(s) skipped</p>
          <ul className="max-h-48 overflow-y-auto text-xs">
            {result.errors.map((e, i) => (
              <li key={i}>
                {e.line ? `Row ${e.line}: ` : ""}
                {e.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result?.preview?.length && !result.committed ? (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[720px] text-xs">
            <thead className="bg-surface-2 text-left text-muted">
              <tr>
                {["Row", "Name", "Department", "Asset tag", "Model", "Serial #", "Device", "Status"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {result.preview.map((r) => (
                <tr key={r.line}>
                  <td className="px-3 py-1.5 text-muted">{r.line}</td>
                  <td className="px-3 py-1.5">{r.name ?? "—"}</td>
                  <td className="px-3 py-1.5">{r.department ?? "—"}</td>
                  <td className="px-3 py-1.5 font-mono">{r.asset_tag ?? "—"}</td>
                  <td className="px-3 py-1.5">{r.model}</td>
                  <td className="px-3 py-1.5 font-mono">{r.serial_number}</td>
                  <td className="px-3 py-1.5">{r.device_type}</td>
                  <td className="px-3 py-1.5">
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {s && s.total > result.preview.length ? (
            <p className="px-3 py-2 text-xs text-muted">…and {s.total - result.preview.length} more rows</p>
          ) : null}
        </div>
      ) : null}

      {result?.ok && !result.committed && s && s.total > 0 ? (
        <div>
          <Button type="button" disabled={pending} onClick={() => run("commit")}>
            {pending ? "Importing…" : `Import ${s.total} rows`}
          </Button>
        </div>
      ) : null}

      {result?.committed ? (
        <Link href="/assets" className="text-sm text-primary hover:underline">
          View assets →
        </Link>
      ) : null}
    </div>
  );
}
