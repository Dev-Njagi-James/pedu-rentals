import { NextResponse } from "next/server";
import { paymentsSupabase } from "@/lib/supabase/paymentsClient";
import { resolveRole, resolveIdentity } from "@/lib/auth/session";

export const revalidate = 0;
export const dynamic = "force-dynamic";

async function deriveRecipient() {
  const { clerkUserId, role } = await resolveRole();
  if (!clerkUserId) return { recipient: null, status: 401 };
  if (role === "admin") return { recipient: "admin", status: null };
  if (role === "lister") {
    const { user, error } = await resolveIdentity();
    if (error || !user) return { recipient: null, status: 401 };
    return { recipient: String(user.id), status: null };
  }
  return { recipient: null, status: 401 };
}

export async function GET() {
  const { recipient, status } = await deriveRecipient();
  if (status) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const [countsRes, latestRes] = await Promise.all([
    paymentsSupabase.rpc("notification_counts", { p_recipient: recipient }),
    paymentsSupabase
      .from("notifications")
      .select("id, title, section")
      .eq("recipient", recipient)
      .eq("read", false)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const counts = countsRes.data ?? [];
  const sections = {};
  let total = 0;
  for (const row of counts) {
    sections[row.section] = Number(row.unread ?? 0);
    total += Number(row.unread ?? 0);
  }

  const latest = latestRes.data ?? null;

  return NextResponse.json(
    { recipient, sections, total, latest },
    { headers: { "Cache-Control": "no-store" } },
  );
}
