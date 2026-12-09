"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { memberOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit, diff } from "@/lib/audit";
import { formToObject, personSchema, toFieldErrors, type FormState } from "@/lib/validation";

const NOT_ALLOWED: FormState = { message: "Your session expired or you don't have access. Sign in again." };

function dupEmail(err: { code?: string }) {
  return err.code === "23505" ? { errors: { email: "Someone already has this email" } } : null;
}

const PERSON_FIELDS = ["full_name", "email", "employee_no", "department_id", "is_active"] as const;

export async function createPerson(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await memberOrNull();
  if (!member) return NOT_ALLOWED;
  const parsed = personSchema.safeParse(formToObject(fd, ["is_active"]));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const { data, error } = await createAdminClient().from("people").insert(parsed.data).select("id").single();
  if (error) return dupEmail(error) ?? { message: "Could not save. Try again." };
  await audit(member, {
    action: "person.create",
    entityType: "person",
    entityId: data.id,
    entityLabel: parsed.data.full_name,
    summary: `Added person ${parsed.data.full_name}`,
    changes: diff(null, parsed.data, [...PERSON_FIELDS]),
  });

  revalidatePath("/", "layout");
  redirect(`/people/${data.id}`);
}

export async function updatePerson(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await memberOrNull();
  if (!member) return NOT_ALLOWED;
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return { message: "Unknown person." };
  const parsed = personSchema.safeParse(formToObject(fd, ["is_active"]));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const db = createAdminClient();
  const { data: before } = await db.from("people").select(PERSON_FIELDS.join(", ")).eq("id", id.data).maybeSingle<typeof parsed.data>();
  if (!before) return { message: "This person no longer exists." };
  const { error } = await db.from("people").update(parsed.data).eq("id", id.data);
  if (error) return dupEmail(error) ?? { message: "Could not save. Try again." };
  const changes = diff(before, parsed.data, [...PERSON_FIELDS]);
  if (changes) {
    await audit(member, {
      action: "person.update",
      entityType: "person",
      entityId: id.data,
      entityLabel: parsed.data.full_name,
      summary: `Edited ${Object.keys(changes).join(", ").replaceAll("_", " ")}`,
      changes,
    });
  }

  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}
