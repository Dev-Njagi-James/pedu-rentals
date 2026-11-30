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

async function buildSummary(recipient) {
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

  return { recipient, sections, total, latest };
}

export async function POST(request) {
  const { recipient, status } = await deriveRecipient();
  if (status) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const { sections } = body;
  if (
    !Array.isArray(sections) ||
    sections.length === 0 ||
    sections.length > 10 ||
    !sections.every((s) => typeof s === "string" && s.length >= 1 && s.length <= 40)
  ) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  await paymentsSupabase
    .from("notifications")
    .update({ read: true })
    .eq("recipient", recipient)
    .eq("read", false)
    .in("section", sections);

  const summary = await buildSummary(recipient);
  return NextResponse.json(
    summary,
    { headers: { "Cache-Control": "no-store" } },
  );
}
