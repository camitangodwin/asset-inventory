"use client";

import { useActionState, useState } from "react";
import { Alert, Field, buttonClass, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { addDepartment, addMember, resetMemberPassword, saveHostnameRule } from "./actions";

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

function generatePassword() {
  // No look-alike characters (0/O, 1/l/I) so it's easy to read out or type.
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function CopyButton({ value, label = "Copy password" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="text-[12px] text-primary hover:underline"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
      }}
    >
      {copied ? "Copied ✓" : label}
    </button>
  );
}

export function AddMemberForm() {
  const [state, action] = useActionState(addMember, null);
  const [mode, setMode] = useState<"password" | "invite">("password");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("staff");
  const [email, setEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [lastOk, setLastOk] = useState<typeof state>(null);

  // Clear the form after a successful add (the message stays visible).
  if (state?.ok && state !== lastOk) {
    setLastOk(state);
    setFullName("");
    setEmail("");
    setConfirmEmail("");
    setPassword("");
    setConfirmPassword("");
    setShown(false);
  }

  const norm = (v: string) => v.trim().toLowerCase();
  const emailMismatch = confirmEmail.length > 0 && norm(email) !== norm(confirmEmail);
  const pwMismatch = mode === "password" && confirmPassword.length > 0 && password !== confirmPassword;
  const ready =
    fullName.trim().length > 0 &&
    email.length > 0 &&
    norm(email) === norm(confirmEmail) &&
    (mode === "invite" || (password.length >= 10 && password === confirmPassword));
  const e = state?.errors ?? {};

  const tab = (value: "password" | "invite", label: string) => (
    <button
      type="button"
      onClick={() => setMode(value)}
      aria-pressed={mode === value}
      className={`h-8 flex-1 rounded px-3 text-[13px] transition-colors duration-150 ${
        mode === value ? "bg-surface font-medium text-text shadow-sm" : "text-muted hover:text-text"
      }`}
    >
      {label}
    </button>
  );

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="mode" value={mode} />
      {state?.message ? (
        <div className="sm:col-span-2">
          <Alert kind={state.ok ? "success" : "error"}>{state.message}</Alert>
        </div>
      ) : null}

      <div className="flex gap-1 rounded-md bg-surface-2 p-1 sm:col-span-2" role="group" aria-label="How to give access">
        {tab("password", "Set temporary password")}
        {tab("invite", "Send invite email")}
      </div>

      <Field label="Full name" name="full_name" error={e.full_name}>
        <input id="full_name" name="full_name" required maxLength={120} value={fullName} onChange={(ev) => setFullName(ev.target.value)} className={inputClass} />
      </Field>
      <Field label="Role" name="role">
        <select id="role" name="role" value={role} onChange={(ev) => setRole(ev.target.value)} className={inputClass}>
          <option value="staff">Staff: manage assets and people</option>
          <option value="admin">Admin: also team, import and settings</option>
        </select>
      </Field>
      <Field label="Email" name="email" error={e.email}>
        <input id="email" name="email" type="email" required value={email} onChange={(ev) => setEmail(ev.target.value)} className={inputClass} autoComplete="off" />
      </Field>
      <Field label="Confirm email" name="confirm_email" error={emailMismatch ? "Emails do not match" : e.confirm_email}>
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

      {mode === "password" ? (
        <>
          <Field label="Temporary password" name="password" error={e.password} hint="At least 10 characters. They must change it on first sign-in.">
            <div className="flex gap-2">
              <input
                id="password"
                name="password"
                type={shown ? "text" : "password"}
                required
                minLength={10}
                maxLength={72}
                value={password}
                onChange={(ev) => setPassword(ev.target.value)}
                className={`${inputClass} font-mono`}
                autoComplete="new-password"
              />
              <button
                type="button"
                className={buttonClass.secondary}
                onClick={() => {
                  const p = generatePassword();
                  setPassword(p);
                  setConfirmPassword(p);
                  setShown(true);
                }}
              >
                Generate
              </button>
            </div>
          </Field>
          <Field label="Confirm password" name="confirm_password" error={pwMismatch ? "Passwords do not match" : e.confirm_password}>
            <div className="flex gap-2">
              <input
                id="confirm_password"
                name="confirm_password"
                type={shown ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(ev) => setConfirmPassword(ev.target.value)}
                className={`${inputClass} font-mono`}
                autoComplete="new-password"
              />
              <button type="button" className={buttonClass.secondary} onClick={() => setShown((v) => !v)} aria-label={shown ? "Hide passwords" : "Show passwords"}>
                {shown ? "Hide" : "Show"}
              </button>
            </div>
          </Field>
          {shown && password ? (
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted sm:col-span-2">
              Copy it now and give it to them in person or by chat.
              <CopyButton value={password} />
            </div>
          ) : null}
        </>
      ) : (
        <p className="text-[12px] text-muted sm:col-span-2">
          They get an email with a link to set their password. Needs custom SMTP in Supabase for anyone outside your Supabase org.
        </p>
      )}

      <p className="text-[12px] text-muted sm:col-span-2">
        Already created in Supabase → Authentication? Add them here with the same email and the account is linked.
      </p>

      <div className="sm:col-span-2">
        <SubmitButton pendingText="Adding…" disabled={!ready}>
          {mode === "password" ? "Add team member" : "Send invite"}
        </SubmitButton>
      </div>
    </form>
  );
}

export function ResetPasswordForm({ userId, email }: { userId: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(resetMemberPassword, null);
  const [password, setPassword] = useState("");

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-[12px] text-primary hover:underline">
        Reset password
      </button>
    );
  }

  return (
    <form action={action} className="mt-1 flex w-72 flex-col gap-2 rounded-md border border-border bg-surface-2 p-3 text-left">
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="confirm_password" value={password} />
      <p className="text-[12px] text-muted">New temporary password for {email}</p>
      {state?.message ? <Alert kind={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
      <div className="flex gap-2">
        <input
          name="password"
          type="text"
          value={password}
          onChange={(ev) => setPassword(ev.target.value)}
          minLength={10}
          maxLength={72}
          required
          aria-label="New temporary password"
          className={`${inputClass} font-mono`}
          autoComplete="off"
        />
        <button type="button" className={buttonClass.secondary} onClick={() => setPassword(generatePassword())}>
          Generate
        </button>
      </div>
      {state?.errors?.password ? <p className="text-[12px] text-danger">{state.errors.password}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText="Saving…" disabled={password.length < 10}>
          Set password
        </SubmitButton>
        {password ? <CopyButton value={password} label="Copy" /> : null}
        <button type="button" onClick={() => setOpen(false)} className="text-[12px] text-muted hover:text-text">
          Close
        </button>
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

type RuleRow = { device_type: string; prefix: string; digits: number; next_number: number; next_hostname: string };

/** One hostname rule (or a blank one to add). Saving keeps numbers already used in Assets. */
export function HostnameRuleForm({ rule, deviceTypes }: { rule?: RuleRow; deviceTypes: readonly string[] }) {
  const [state, action] = useActionState(saveHostnameRule, null);
  const [prefix, setPrefix] = useState(rule?.prefix ?? "");
  const [digits, setDigits] = useState(rule?.digits ?? 4);
  const [next, setNext] = useState(rule?.next_number ?? 1);
  const e = state?.errors ?? {};
  const sample = prefix ? `${prefix.toUpperCase()}${String(Math.max(1, next || 1)).padStart(digits || 1, "0")}` : "—";
  return (
    <form action={action} className="grid gap-2 sm:grid-cols-[150px_1fr_80px_110px_auto] sm:items-start">
      {rule ? (
        <div className="flex h-9 items-center text-[13px] font-medium">
          {rule.device_type}
          <input type="hidden" name="device_type" value={rule.device_type} />
        </div>
      ) : (
        <select name="device_type" required className={inputClass} aria-label="Device type" defaultValue="">
          <option value="" disabled>
            Device type…
          </option>
          {deviceTypes.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      )}
      <div>
        <input
          name="prefix"
          value={prefix}
          onChange={(ev) => setPrefix(ev.target.value.toUpperCase())}
          required
          maxLength={40}
          pattern="[A-Za-z0-9-]+"
          className={`${inputClass} font-mono`}
          aria-label="Prefix"
          placeholder="SGSNGNBK"
        />
        {e.prefix ? <p className="mt-1 text-xs text-danger">{e.prefix}</p> : null}
      </div>
      <div>
        <input
          name="digits"
          type="number"
          min={1}
          max={8}
          value={digits}
          onChange={(ev) => setDigits(Number(ev.target.value))}
          required
          className={inputClass}
          aria-label="Digits"
        />
        {e.digits ? <p className="mt-1 text-xs text-danger">{e.digits}</p> : null}
      </div>
      <div>
        <input
          name="next_number"
          type="number"
          min={1}
          value={next}
          onChange={(ev) => setNext(Number(ev.target.value))}
          required
          className={inputClass}
          aria-label="Start from number"
        />
        {e.next_number ? <p className="mt-1 text-xs text-danger">{e.next_number}</p> : null}
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton variant={rule ? "secondary" : "primary"} pendingText="Saving…">
          {rule ? "Save" : "Add rule"}
        </SubmitButton>
        <span className="font-mono text-[12px] text-muted" title="Example">
          {rule ? `Next: ${rule.next_hostname}` : sample}
        </span>
      </div>
      {state?.message ? (
        <p className={`text-xs sm:col-span-5 ${state.ok ? "text-emerald-600" : "text-danger"}`}>{state.message}</p>
      ) : null}
    </form>
  );
}
