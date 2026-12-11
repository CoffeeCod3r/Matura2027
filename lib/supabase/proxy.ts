import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { isPublicPath } from "@/lib/auth/redirect";
import type { Database } from "@/lib/database.types";

/** Odświeża sesję Supabase i przekierowuje niezalogowanych na /login. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const env = getPublicEnv();

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet)
            response.cookies.set(name, value, options);
        },
      },
    },
  );

  // getClaims() weryfikuje podpis JWT; nie ufaj getSession() po stronie serwera.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims);
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string, params?: Record<string, string>) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    for (const [key, value] of Object.entries(params ?? {}))
      url.searchParams.set(key, value);
    const redirect = NextResponse.redirect(url);
    // zachowaj odświeżone ciasteczka sesji
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };

  if (!isAuthenticated && !isPublicPath(pathname)) {
    return redirectTo(
      "/login",
      pathname === "/" ? undefined : { next: pathname + search },
    );
  }
  if (isAuthenticated && pathname === "/login") {
    return redirectTo("/");
  }
  return response;
}
