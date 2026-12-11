import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { safeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

const OtpTypeSchema = z.enum(["email", "magiclink"]);

/** Wymienia kod z linku (PKCE) lub token_hash na sesję i przekierowuje do aplikacji. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"));
  const supabase = await createClient();

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = OtpTypeSchema.safeParse(searchParams.get("type"));

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type.success) {
    ok = !(await supabase.auth.verifyOtp({ type: type.data, token_hash: tokenHash }))
      .error;
  }

  return NextResponse.redirect(ok ? `${origin}${next}` : `${origin}/login?error=link`);
}
