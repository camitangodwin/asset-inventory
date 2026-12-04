"use client";

import { useActionState } from "react";
import { setPassword } from "../actions";
import { AuthShell } from "../auth-shell";
import { Alert, Field, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export default function SetPasswordPage() {
  const [state, action] = useActionState(setPassword, null);
  return (
    <AuthShell title="Choose a password" subtitle="At least 10 characters.">
      <form action={action} className="flex flex-col gap-4">
        {state?.message ? <Alert>{state.message}</Alert> : null}
        <Field label="New password" name="password" error={state?.errors?.password}>
          <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required className={inputClass} />
        </Field>
        <Field label="Confirm password" name="confirm" error={state?.errors?.confirm}>
          <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required className={inputClass} />
        </Field>
        <SubmitButton pendingText="Saving…" className="w-full">
          Save and continue
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
