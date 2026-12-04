"use client";

import { useActionState } from "react";
import type { Option } from "@/lib/data";
import type { FormState } from "@/lib/validation";
import { Alert, Field, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

type Person = {
  id: string;
  full_name: string;
  email: string | null;
  employee_no: string | null;
  department_id: string | null;
  is_active: boolean;
};

export function PersonForm({
  action,
  departments,
  person,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  departments: Option[];
  person?: Person;
}) {
  const [state, formAction] = useActionState(action, null);
  const e = state?.errors ?? {};
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      {person ? <input type="hidden" name="id" value={person.id} /> : null}
      {state?.message ? (
        <div className="sm:col-span-2">
          <Alert kind={state.ok ? "success" : "error"}>{state.message}</Alert>
        </div>
      ) : null}
      <Field label="Full name" name="full_name" error={e.full_name}>
        <input id="full_name" name="full_name" defaultValue={person?.full_name} required maxLength={120} className={inputClass} />
      </Field>
      <Field label="Department" name="department_id" error={e.department_id}>
        <select id="department_id" name="department_id" defaultValue={person?.department_id ?? ""} className={inputClass}>
          <option value="">None</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Work email" name="email" error={e.email} hint="Optional">
        <input id="email" name="email" type="email" defaultValue={person?.email ?? ""} maxLength={200} className={inputClass} />
      </Field>
      <Field label="Employee no." name="employee_no" error={e.employee_no} hint="Optional">
        <input id="employee_no" name="employee_no" defaultValue={person?.employee_no ?? ""} maxLength={40} className={inputClass} />
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="is_active" defaultChecked={person?.is_active ?? true} className="size-4 accent-[var(--primary)]" />
        Active employee
      </label>
      <div className="sm:col-span-2">
        <SubmitButton>{person ? "Save changes" : "Add person"}</SubmitButton>
      </div>
    </form>
  );
}
