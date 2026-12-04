"use client";

import { useActionState, useRef, useState } from "react";
import { Alert, Field, buttonClass, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { addDepartment, inviteMember } from "./actions";

export function AddDepartmentForm() {
  const [state, action] = useActionState(addDepartment, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input name="name" required maxLength={80} placeholder="New department" className={inputClass} aria-label="Department name" />
        <SubmitButton pendingText="Adding…">Add</SubmitButton>
      </div>
      {state?.errors?.name ? <p className="text-xs text-danger">{state.errors.name}</p> : null}
      {state?.ok ? <p className="text-xs text-emerald-600">{state.message}</p> : null}
    </form>
  );
}

export function InviteForm() {
  const [state, action] = useActionState(inviteMember, null);
  const [email, setEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const norm = (v: string) => v.trim().toLowerCase();
  const mismatch = confirmEmail.length > 0 && norm(email) !== norm(confirmEmail);
  const e = state?.errors ?? {};

  return (
    <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
      {state?.message ? (
        <div className="sm:col-span-2">
          <Alert kind={state.ok ? "success" : "error"}>{state.message}</Alert>
        </div>
      ) : null}
      <Field label="Full name" name="full_name" error={e.full_name}>
        <input id="full_name" name="full_name" required maxLength={120} className={inputClass} />
      </Field>
      <Field label="Role" name="role">
        <select id="role" name="role" defaultValue="staff" className={inputClass}>
          <option value="staff">Staff: manage assets and people</option>
          <option value="admin">Admin: also team, import and settings</option>
        </select>
      </Field>
      <Field label="Email" name="email" error={e.email}>
        <input id="email" name="email" type="email" required value={email} onChange={(ev) => setEmail(ev.target.value)} className={inputClass} autoComplete="off" />
      </Field>
      <Field label="Confirm email" name="confirm_email" error={mismatch ? "Emails do not match" : e.confirm_email}>
        <input
          id="confirm_email"
          name="confirm_email"
          type="email"
          required
          value={confirmEmail}
          onChange={(ev) => setConfirmEmail(ev.target.value)}
          onPaste={(ev) => ev.preventDefault()}
          className={inputClass}
          autoComplete="off"
        />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton pendingText="Sending invite…" disabled={!email || norm(email) !== norm(confirmEmail)}>
          Send invite
        </SubmitButton>
      </div>
    </form>
  );
}

export function ConfirmButton({ label, message, className }: { label: string; message: string; className?: string }) {
  return (
    <button
      type="submit"
      className={className ?? buttonClass.danger}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {label}
    </button>
  );
}
