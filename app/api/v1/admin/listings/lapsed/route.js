import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/requireAdmin";
import { paymentsSupabase } from "@/lib/supabase/paymentsClient";

export const revalidate = 0;

export async function GET() {
  const gate = await requireAdmin();
  if (gate.error) return gate.error;

  const { data, error } = await paymentsSupabase.rpc(
    "admin_count_lapsed_listings",
  );
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ count: data ?? 0 });
}

export async function POST() {
  const gate = await requireAdmin();
  if (gate.error) return gate.error;

  const { data, error } = await paymentsSupabase.rpc(
    "admin_republish_lapsed_listings",
    {
      p_admin_clerk: gate.userId,
      p_admin_uuid: null,
      p_days: 30,
      p_note: null,
    },
  );
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? { republished: 0 });
}