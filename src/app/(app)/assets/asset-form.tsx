"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { DEVICE_TYPES, HELD_STATUSES, STATUSES, STATUS_LABEL, type Status } from "@/lib/constants";
import type { PersonOption } from "@/lib/data";
import type { AssetRow } from "@/lib/asset-filters";
import type { FormState } from "@/lib/validation";
import { Alert, Card, Field, buttonClass, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

type Props = {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  people: PersonOption[];
  models: string[];
  asset?: AssetRow;
};

export function AssetForm({ action, people, models, asset }: Props) {
  const [state, formAction] = useActionState(action, null);
  const [status, setStatus] = useState<Status>(asset?.status ?? "vanilla");
  const held = HELD_STATUSES.includes(status);
  const e = state?.errors ?? {};

  return (
    <form action={formAction} className="flex max-w-3xl flex-col gap-5">
      {asset ? <input type="hidden" name="id" value={asset.id} /> : null}
      {state?.message ? <Alert>{state.message}</Alert> : null}
      {e.form ? <Alert>{e.form}</Alert> : null}

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-medium sm:col-span-2">Device</h2>
        <Field label="Device type" name="device_type" error={e.device_type}>
          <select id="device_type" name="device_type" defaultValue={asset?.device_type ?? "Laptop"} className={inputClass} required>
            {DEVICE_TYPES.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Field>
        <Field label="Model" name="model" error={e.model} hint="Pick an existing model or type a new one">
          <input id="model" name="model" list="model-options" defaultValue={asset?.model} required maxLength={120} className={inputClass} placeholder="ThinkPad T14s Gen 6" />
          <datalist id="model-options">
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
        <Field label="Serial #" name="serial_number" error={e.serial_number}>
          <input id="serial_number" name="serial_number" defaultValue={asset?.serial_number} required maxLength={80} className={`${inputClass} font-mono`} />
        </Field>
        <Field label="Asset tag" name="asset_tag" error={e.asset_tag} hint="Optional">
          <input id="asset_tag" name="asset_tag" defaultValue={asset?.asset_tag ?? ""} maxLength={40} className={`${inputClass} font-mono`} />
        </Field>
        <Field label="Computer name" name="computer_name" error={e.computer_name} hint="Hostname, for laptops and desktops">
          <input id="computer_name" name="computer_name" defaultValue={asset?.computer_name ?? ""} maxLength={63} className={`${inputClass} font-mono`} />
        </Field>
      </Card>

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-medium sm:col-span-2">Status</h2>
        <Field label="Status" name="status" error={e.status}>
          <select id="status" name="status" value={status} onChange={(ev) => setStatus(ev.target.value as Status)} className={inputClass}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <div className="hidden sm:block" />
        {held ? (
          <>
            <Field label={status === "loaned" ? "Loaned to" : "Assigned to"} name="assigned_to" error={e.assigned_to}>
              <select id="assigned_to" name="assigned_to" defaultValue={asset?.assigned_to ?? ""} className={inputClass} required>
                <option value="">Pick a person…</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                    {p.department ? ` (${p.department})` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date assigned" name="date_assigned" error={e.date_assigned} hint="Defaults to today">
              <input id="date_assigned" name="date_assigned" type="date" defaultValue={asset?.date_assigned ?? ""} className={inputClass} />
            </Field>
          </>
        ) : null}
      </Card>

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-medium sm:col-span-2">Purchase and warranty</h2>
        <Field label="Purchase date" name="purchase_date" error={e.purchase_date}>
          <input id="purchase_date" name="purchase_date" type="date" defaultValue={asset?.purchase_date ?? ""} className={inputClass} />
        </Field>
        <Field label="Warranty ends" name="warranty_end" error={e.warranty_end}>
          <input id="warranty_end" name="warranty_end" type="date" defaultValue={asset?.warranty_end ?? ""} className={inputClass} />
        </Field>
        <Field label="Notes" name="notes" error={e.notes} className="sm:col-span-2">
          <textarea id="notes" name="notes" rows={3} maxLength={2000} defaultValue={asset?.notes ?? ""} className={inputClass} />
        </Field>
      </Card>

      <div className="flex gap-2">
        <SubmitButton>{asset ? "Save changes" : "Add asset"}</SubmitButton>
        <Link href={asset ? `/assets/${asset.id}` : "/assets"} className={buttonClass.secondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
