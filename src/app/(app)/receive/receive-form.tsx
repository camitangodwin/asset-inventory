"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { DEVICE_TYPES } from "@/lib/constants";
import type { DeviceType } from "@/lib/invoice";
import { Alert, Button, Card, CardTitle, Field, cn, inputBase, inputClass, table } from "@/components/ui";
import {
  checkSerialsAction,
  readInvoiceAction,
  receiveAssetsAction,
  type ReceiveResult,
  type ReviewItem,
} from "./actions";

type Rule = { device_type: string; prefix: string; digits: number; next_number: number };
type Row = ReviewItem & { key: number; checked: boolean; auto: boolean };

let keySeq = 0;
const toRow = (i: ReviewItem): Row => ({
  ...i,
  key: ++keySeq,
  checked: !i.exists && i.confidence === "labeled",
  auto: true,
});

export function ReceiveForm({ rules, models }: { rules: Rule[]; models: string[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [paste, setPaste] = useState({ serials: "", model: "", device_type: "Laptop" as DeviceType });
  const [details, setDetails] = useState({ status: "vanilla" as "vanilla" | "it_spare", purchase_date: "", warranty_end: "", notes: "" });
  const [result, setResult] = useState<ReceiveResult | null>(null);
  const [pending, start] = useTransition();

  const ruleByType = useMemo(() => new Map(rules.map((r) => [r.device_type, r])), [rules]);

  // Preview: walk ticked rows in order and hand out numbers per device type, like the server will.
  const preview = useMemo(() => {
    const counters = new Map<string, number>();
    const out = new Map<number, string>();
    for (const r of rows) {
      const rule = ruleByType.get(r.device_type);
      if (!r.checked || r.exists || !r.auto || !rule) continue;
      const n = counters.get(r.device_type) ?? rule.next_number;
      out.set(r.key, rule.prefix + String(n).padStart(rule.digits, "0"));
      counters.set(r.device_type, n + 1);
    }
    return out;
  }, [rows, ruleByType]);

  const selected = rows.filter((r) => r.checked && !r.exists);
  const missingModel = selected.some((r) => !r.model.trim());
  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const readFile = () => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    setError(null);
    start(async () => {
      const res = await readInvoiceAction(fd);
      if (!res.ok) {
        setError(res.message ?? "Couldn't read that file.");
        return;
      }
      setWarning(res.warning ?? null);
      setRows((res.items ?? []).map(toRow));
      setDetails((d) => ({
        ...d,
        purchase_date: res.invoiceDate ?? d.purchase_date,
        notes: res.invoiceNo ? `Invoice ${res.invoiceNo}` : d.notes,
      }));
      if (!res.items?.length) setPasteOpen(true);
    });
  };

  const addPasted = () => {
    const have = new Set(rows.map((r) => r.serial.toUpperCase()));
    const serials = [
      ...new Set(
        paste.serials
          .split(/[\s,;]+/)
          .map((s) => s.trim().toUpperCase())
          .filter((s) => s && s.length <= 80 && !have.has(s))
      ),
    ];
    if (!serials.length) return;
    start(async () => {
      const existing = new Set(await checkSerialsAction(serials));
      setRows((rs) => [
        ...rs,
        ...serials.map((serial) =>
          toRow({ serial, model: paste.model.trim(), device_type: paste.device_type, confidence: "labeled", exists: existing.has(serial) })
        ),
      ]);
      setPaste((p) => ({ ...p, serials: "" }));
      setWarning(null);
    });
  };

  const submit = () => {
    setError(null);
    start(async () => {
      const res = await receiveAssetsAction({
        items: selected.map((r) => ({ serial: r.serial, model: r.model, device_type: r.device_type, auto_hostname: r.auto })),
        ...details,
      });
      if (!res.ok) setError(res.message ?? "Could not save.");
      else setResult(res);
    });
  };

  const reset = () => {
    setRows([]);
    setResult(null);
    setFile(null);
    setWarning(null);
    setError(null);
    setDetails({ status: "vanilla", purchase_date: "", warranty_end: "", notes: "" });
  };

  if (result?.ok) {
    const created = result.created ?? [];
    const copyText = ["Serial #\tModel\tDevice\tHostname", ...created.map((c) => `${c.serial}\t${c.model}\t${c.device_type}\t${c.hostname ?? ""}`)].join("\n");
    return (
      <Card className="p-4">
        <CardTitle
          title={`${created.length} asset${created.length === 1 ? "" : "s"} received`}
          hint={result.skipped?.length ? `${result.skipped.length} skipped (already in the inventory)` : "Status and hostnames are saved"}
          actions={
            <div className="flex gap-2">
              <Button variant="secondary" type="button" onClick={() => navigator.clipboard.writeText(copyText)}>
                Copy list
              </Button>
              <Button type="button" onClick={reset}>
                Receive another
              </Button>
            </div>
          }
        />
        {result.message ? <Alert>{result.message}</Alert> : null}
        <div className={cn(table.wrap, "mt-2 rounded-md border border-border")}>
          <table className={table.table}>
            <thead className={table.thead}>
              <tr>
                <th className={table.th}>Hostname</th>
                <th className={table.th}>Serial #</th>
                <th className={table.th}>Model</th>
                <th className={table.th}>Device</th>
              </tr>
            </thead>
            <tbody className={table.tbody}>
              {created.map((c) => (
                <tr key={c.id} className={table.tr}>
                  <td className={cn(table.td, "font-mono font-semibold")}>
                    <Link href={`/assets/${c.id}`} className="text-primary hover:underline">
                      {c.hostname ?? "—"}
                    </Link>
                  </td>
                  <td className={cn(table.td, "font-mono")}>{c.serial}</td>
                  <td className={table.td}>{c.model}</td>
                  <td className={table.td}>{c.device_type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-4">
        <CardTitle title="1. Invoice" hint="PDF, Excel (.xlsx/.xlsm), CSV or .txt, up to 10 MB. Scanned invoices: paste the serials." />
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="file"
            accept=".pdf,.xlsx,.xlsm,.csv,.txt,application/pdf"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setError(null);
            }}
            className={`${inputClass} max-w-md file:mr-3 file:rounded file:border-0 file:bg-primary-soft file:px-2 file:py-1 file:text-primary`}
            aria-label="Invoice file"
          />
          <Button type="button" disabled={!file || pending} onClick={readFile}>
            {pending && file ? "Reading…" : "Read invoice"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setPasteOpen((o) => !o)} aria-expanded={pasteOpen}>
            {pasteOpen ? "Hide paste box" : "Paste serials instead"}
          </Button>
        </div>

        {pasteOpen ? (
          <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-[2fr_2fr_1fr_auto] sm:items-end">
            <Field label="Serial numbers" name="paste_serials" hint="One per line, or separated by commas">
              <textarea
                id="paste_serials"
                rows={3}
                value={paste.serials}
                onChange={(e) => setPaste((p) => ({ ...p, serials: e.target.value }))}
                className={`${inputClass} h-auto py-2 font-mono`}
              />
            </Field>
            <Field label="Model" name="paste_model">
              <input
                id="paste_model"
                list="receive-models"
                value={paste.model}
                onChange={(e) => setPaste((p) => ({ ...p, model: e.target.value }))}
                maxLength={120}
                className={inputClass}
                placeholder="ThinkPad T14 Gen 5"
              />
            </Field>
            <Field label="Device type" name="paste_type">
              <select
                id="paste_type"
                value={paste.device_type}
                onChange={(e) => setPaste((p) => ({ ...p, device_type: e.target.value as DeviceType }))}
                className={inputClass}
              >
                {DEVICE_TYPES.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </Field>
            <Button type="button" variant="secondary" disabled={!paste.serials.trim() || pending} onClick={addPasted}>
              Add to list
            </Button>
          </div>
        ) : null}
        <datalist id="receive-models">
          {models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </Card>

      {error ? <Alert>{error}</Alert> : null}
      {warning ? (
        <div role="status" className="rounded-md border border-accent/40 bg-accent-soft px-3 py-2 text-sm text-text">
          {warning}
        </div>
      ) : null}

      {rows.length ? (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
              <CardTitle
                title="2. Review"
                hint={`${rows.length} found · ${selected.length} ticked · fix any model or device type before saving`}
              />
              <div className="flex gap-2 pb-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setRows((rs) => rs.map((r) => ({ ...r, checked: !r.exists })))}
                >
                  Tick all new
                </Button>
                <Button type="button" variant="ghost" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, checked: false })))}>
                  Untick all
                </Button>
              </div>
            </div>
            <div className={cn(table.wrap, "border-t border-border")}>
              <table className={table.table}>
                <thead className={table.thead}>
                  <tr>
                    <th className={cn(table.th, "w-10")}>
                      <span className="sr-only">Include</span>
                    </th>
                    <th className={table.th}>Serial #</th>
                    <th className={table.th}>Model</th>
                    <th className={table.th}>Device</th>
                    <th className={table.th}>Hostname</th>
                    <th className={cn(table.th, "w-10")}>
                      <span className="sr-only">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody className={table.tbody}>
                  {rows.map((r) => {
                    const rule = ruleByType.get(r.device_type);
                    const name = preview.get(r.key);
                    return (
                      <tr key={r.key} className={cn(table.tr, r.exists && "opacity-60")}>
                        <td className={table.td}>
                          <input
                            type="checkbox"
                            className="size-4 accent-primary"
                            checked={r.checked && !r.exists}
                            disabled={r.exists}
                            onChange={(e) => update(r.key, { checked: e.target.checked })}
                            aria-label={`Include ${r.serial}`}
                          />
                        </td>
                        <td className={table.td}>
                          <input
                            value={r.serial}
                            onChange={(e) => update(r.key, { serial: e.target.value.toUpperCase() })}
                            maxLength={80}
                            disabled={r.exists}
                            className={`${inputBase} h-8 w-44 font-mono`}
                            aria-label="Serial number"
                          />
                          {r.exists ? (
                            <span className="ml-2 text-[11px] font-medium text-muted">Already in inventory</span>
                          ) : r.confidence === "guess" ? (
                            <span className="ml-2 text-[11px] font-medium text-accent">Check</span>
                          ) : null}
                        </td>
                        <td className={table.td}>
                          <input
                            value={r.model}
                            list="receive-models"
                            onChange={(e) => update(r.key, { model: e.target.value })}
                            maxLength={120}
                            disabled={r.exists}
                            placeholder="Model needed"
                            className={cn(
                              `${inputBase} h-8 w-64`,
                              r.checked && !r.exists && !r.model.trim() && "border-danger"
                            )}
                            aria-label="Model"
                          />
                        </td>
                        <td className={table.td}>
                          <select
                            value={r.device_type}
                            onChange={(e) => update(r.key, { device_type: e.target.value as DeviceType })}
                            disabled={r.exists}
                            className={`${inputBase} h-8 w-40 pr-8`}
                            aria-label="Device type"
                          >
                            {DEVICE_TYPES.map((d) => (
                              <option key={d}>{d}</option>
                            ))}
                          </select>
                        </td>
                        <td className={table.td}>
                          {rule && !r.exists ? (
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                className="size-4 accent-primary"
                                checked={r.auto}
                                onChange={(e) => update(r.key, { auto: e.target.checked })}
                                aria-label={`Auto-assign hostname for ${r.serial}`}
                              />
                              <span className={cn("font-mono", name ? "font-semibold text-text" : "text-muted")}>
                                {name ?? (r.auto ? "—" : "None")}
                              </span>
                            </label>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className={table.td}>
                          <button
                            type="button"
                            onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                            className="rounded p-1 text-muted hover:bg-surface-2 hover:text-danger"
                            aria-label={`Remove ${r.serial}`}
                          >
                            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                              <path d="M18 6 6 18M6 6l12 12" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="grid gap-4 p-4 sm:grid-cols-4">
            <div className="sm:col-span-4">
              <CardTitle title="3. Details for all ticked items" />
            </div>
            <Field label="Status" name="r_status">
              <select
                id="r_status"
                value={details.status}
                onChange={(e) => setDetails((d) => ({ ...d, status: e.target.value as "vanilla" | "it_spare" }))}
                className={inputClass}
              >
                <option value="vanilla">Vanilla (not imaged yet)</option>
                <option value="it_spare">IT Spare</option>
              </select>
            </Field>
            <Field label="Purchase date" name="r_purchase" hint="Read from the invoice when found">
              <input
                id="r_purchase"
                type="date"
                value={details.purchase_date}
                onChange={(e) => setDetails((d) => ({ ...d, purchase_date: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Warranty ends" name="r_warranty">
              <input
                id="r_warranty"
                type="date"
                value={details.warranty_end}
                onChange={(e) => setDetails((d) => ({ ...d, warranty_end: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Notes" name="r_notes">
              <input
                id="r_notes"
                value={details.notes}
                maxLength={2000}
                onChange={(e) => setDetails((d) => ({ ...d, notes: e.target.value }))}
                className={inputClass}
                placeholder="Invoice INV-0001"
              />
            </Field>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-4">
              <Button type="button" disabled={!selected.length || missingModel || pending} onClick={submit}>
                {pending ? "Saving…" : `Receive ${selected.length} asset${selected.length === 1 ? "" : "s"}`}
              </Button>
              {missingModel ? <span className="text-[12px] text-danger">Fill in the model for every ticked item.</span> : null}
              <span className="text-[12px] text-muted">Hostnames are reserved when you save, so the numbers above may move if someone else saves first.</span>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}
