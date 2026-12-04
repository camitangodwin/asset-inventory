import { type NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_TYPES: EmailOtpType[] = ["invite", "recovery", "email", "signup", "magiclink"];
const ALLOWED_NEXT = ["/set-password", "/"];

/** Email links (invite / reset) land here: verify the one-time token, set the session cookie. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextParam = searchParams.get("next") ?? "/set-password";
  const next = ALLOWED_NEXT.includes(nextParam) ? nextParam : "/set-password";

  const fail = new URL("/login", request.url);

  if (!tokenHash || !type || !ALLOWED_TYPES.includes(type)) return NextResponse.redirect(fail);

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return NextResponse.redirect(fail);

  return NextResponse.redirect(new URL(next, request.url));
}
