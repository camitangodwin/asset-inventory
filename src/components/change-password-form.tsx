"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePassword } from "@/app/(auth)/actions";
import { Alert, Field, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function ChangePasswordForm({ from, currentLabel = "Current password" }: { from: "forced" | "account"; currentLabel?: string }) {
  const [state, action] = useActionState(changePassword, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  const e = state?.errors ?? {};

  return (
    <form ref={ref} action={action} className="flex flex-col gap-4">
      <input type="hidden" name="from" value={from} />
      {state?.message ? <Alert kind={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
      <Field label={currentLabel} name="current" error={e.current}>
        <input id="current" name="current" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      <Field label="New password" name="password" error={e.password} hint="At least 10 characters">
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} required className={inputClass} />
      </Field>
      <Field label="Confirm new password" name="confirm" error={e.confirm}>
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={72}
          required
          onPaste={(ev) => ev.preventDefault()}
          className={inputClass}
        />
      </Field>
      <SubmitButton pendingText="Saving…" className={from === "forced" ? "w-full" : "self-start"}>
        {from === "forced" ? "Save and continue" : "Change password"}
      </SubmitButton>
    </form>
  );
}
