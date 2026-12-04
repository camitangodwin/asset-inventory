"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { memberOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formToObject, personSchema, toFieldErrors, type FormState } from "@/lib/validation";

const NOT_ALLOWED: FormState = { message: "Your session expired or you don't have access. Sign in again." };

function dupEmail(err: { code?: string }) {
  return err.code === "23505" ? { errors: { email: "Someone already has this email" } } : null;
}

export async function createPerson(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await memberOrNull())) return NOT_ALLOWED;
  const parsed = personSchema.safeParse(formToObject(fd, ["is_active"]));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const { data, error } = await createAdminClient().from("people").insert(parsed.data).select("id").single();
  if (error) return dupEmail(error) ?? { message: "Could not save. Try again." };

  revalidatePath("/", "layout");
  redirect(`/people/${data.id}`);
}

export async function updatePerson(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await memberOrNull())) return NOT_ALLOWED;
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return { message: "Unknown person." };
  const parsed = personSchema.safeParse(formToObject(fd, ["is_active"]));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const { error } = await createAdminClient().from("people").update(parsed.data).eq("id", id.data);
  if (error) return dupEmail(error) ?? { message: "Could not save. Try again." };

  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}
