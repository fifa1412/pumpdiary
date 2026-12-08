import { createClient } from "@supabase/supabase-js";

// Liveness check for the deploy script: answers 200 only when the app can
// reach the Supabase API and read from the database.
export async function GET() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const { error } = await supabase
    .from("game_series")
    .select("id", { head: true, count: "exact" })
    .limit(1);

  if (error) {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
