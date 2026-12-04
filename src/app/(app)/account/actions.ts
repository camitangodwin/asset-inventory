"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { FormState } from "@/lib/validation";

export async function updateMyName(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await memberOrNull();
  if (!member) return { message: "Your session expired. Sign in again." };
  const name = z.string().trim().min(1, "Name is required").max(120).safeParse(fd.get("full_name"));
  if (!name.success) return { errors: { full_name: name.error.issues[0].message } };

  const { error } = await createAdminClient().from("team_members").update({ full_name: name.data }).eq("user_id", member.userId);
  if (error) return { message: "Could not save. Try again." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}
