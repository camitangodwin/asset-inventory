"use client";

import { useActionState } from "react";
import { Alert, Field, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { updateMyName } from "./actions";

export function NameForm({ defaultName }: { defaultName: string }) {
  const [state, action] = useActionState(updateMyName, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.message ? <Alert kind={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
      <Field label="Full name" name="full_name" error={state?.errors?.full_name}>
        <input id="full_name" name="full_name" defaultValue={defaultName} required maxLength={120} className={inputClass} />
      </Field>
      <SubmitButton className="self-start">Save</SubmitButton>
    </form>
  );
}
