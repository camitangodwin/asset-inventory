"use client";

import { useActionState, useState } from "react";
import type { Status } from "@/lib/constants";
import type { PersonOption } from "@/lib/data";
import { Alert, Card, Field, cn, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { assignAsset, returnAsset } from "../actions";

type Props = { assetId: string; status: Status; hasHolder: boolean; people: PersonOption[] };

export function AssignPanel({ assetId, status, hasHolder, people }: Props) {
  const [tab, setTab] = useState<"assign" | "return">(hasHolder ? "return" : "assign");
  const [assignState, assignAction] = useActionState(assignAsset, null);
  const [returnState, returnAction] = useActionState(returnAsset, null);
  const tabClass = (active: boolean) =>
    cn("flex-1 rounded-md px-3 py-1.5 text-sm transition", active ? "bg-surface font-medium shadow-sm" : "text-muted hover:text-text");

  return (
    <Card className="p-5">
      <div className="mb-4 flex gap-1 rounded-lg bg-surface-2 p-1">
        <button type="button" className={tabClass(tab === "assign")} onClick={() => setTab("assign")}>
          {hasHolder ? "Reassign" : "Assign / Loan"}
        </button>
        <button type="button" className={tabClass(tab === "return")} onClick={() => setTab("return")}>
          {hasHolder ? "Return" : "Change status"}
        </button>
      </div>

      {tab === "assign" ? (
        status === "retired" ? (
          <p className="text-sm text-muted">Retired assets can&apos;t be assigned. Change the status first.</p>
        ) : (
          <form action={assignAction} className="flex flex-col gap-3">
            <input type="hidden" name="asset_id" value={assetId} />
            {assignState?.message ? <Alert kind={assignState.ok ? "success" : "error"}>{assignState.message}</Alert> : null}
            <Field label="Person" name="person_id" error={assignState?.errors?.person_id}>
              <select id="person_id" name="person_id" required className={inputClass} defaultValue="">
                <option value="">Pick a person…</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                    {p.department ? ` (${p.department})` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type" name="kind">
                <select id="kind" name="kind" className={inputClass} defaultValue="assigned">
                  <option value="assigned">Assign</option>
                  <option value="loaned">Loan</option>
                </select>
              </Field>
              <Field label="Date" name="date" error={assignState?.errors?.date}>
                <input id="date" name="date" type="date" className={inputClass} />
              </Field>
            </div>
            <Field label="Note" name="note" error={assignState?.errors?.note}>
              <input id="note" name="note" maxLength={1000} className={inputClass} placeholder="Optional, e.g. ticket number" />
            </Field>
            <SubmitButton pendingText="Saving…">Save</SubmitButton>
          </form>
        )
      ) : (
        <form action={returnAction} className="flex flex-col gap-3">
          <input type="hidden" name="asset_id" value={assetId} />
          {returnState?.message ? <Alert kind={returnState.ok ? "success" : "error"}>{returnState.message}</Alert> : null}
          {hasHolder ? <p className="text-sm text-muted">Mark the unit as returned to IT.</p> : null}
          <Field label="New status" name="to_status" error={returnState?.errors?.to_status}>
            <select id="to_status" name="to_status" className={inputClass} defaultValue="it_spare">
              <option value="it_spare">IT Spare</option>
              <option value="vanilla">Vanilla (re-imaged)</option>
              <option value="in_repair">In Repair</option>
              <option value="retired">Retired</option>
            </select>
          </Field>
          <Field label="Note" name="note" error={returnState?.errors?.note}>
            <input id="note" name="note" maxLength={1000} className={inputClass} placeholder="Optional, e.g. condition" />
          </Field>
          <SubmitButton pendingText="Saving…">{hasHolder ? "Mark returned" : "Update status"}</SubmitButton>
        </form>
      )}
    </Card>
  );
}
