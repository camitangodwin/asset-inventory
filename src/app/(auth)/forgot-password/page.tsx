"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset } from "../actions";
import { AuthShell } from "../auth-shell";
import { Alert, Field, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(requestPasswordReset, null);
  return (
    <AuthShell title="Reset password" subtitle="We'll email you a link to choose a new password.">
      <form action={action} className="flex flex-col gap-4">
        {state?.message ? <Alert kind={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
        <Field label="Email" name="email" error={state?.errors?.email}>
          <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
        </Field>
        <SubmitButton pendingText="Sending…" className="w-full">
          Send reset link
        </SubmitButton>
        <Link href="/login" className="text-center text-sm text-muted hover:text-primary">
          Back to sign in
        </Link>
      </form>
    </AuthShell>
  );
}
