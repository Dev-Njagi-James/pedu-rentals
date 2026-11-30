import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/requireAdmin";
import { paymentsSupabase } from "@/lib/supabase/paymentsClient";
import { invalidateFlag } from "@/lib/flags";

export const revalidate = 0;
export const dynamic = "force-dynamic";

async function buildConfig() {
  const { data: flag } = await paymentsSupabase
    .from("feature_flags")
    .select("enabled")
    .eq("key", "contact_access_payment_required")
    .maybeSingle();

  const { data: plans } = await paymentsSupabase
    .from("access_plans")
    .select("plan_id, plan_name, duration_minutes, price_kes, is_active")
    .order("plan_id", { ascending: true });

  return {
    gate: { enabled: flag?.enabled ?? false },
    plans: plans ?? [],
  };
}

export async function GET() {
  const gate = await requireAdmin();
  if (gate.error) return gate.error;

  const cfg = await buildConfig();
  return NextResponse.json(cfg, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request) {
  const gate = await requireAdmin();
  if (gate.error) return gate.error;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const hasGate = Object.prototype.hasOwnProperty.call(body, "gate");
  const hasPlan = Object.prototype.hasOwnProperty.call(body, "activePlanId");

  if (!hasGate && !hasPlan) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (hasGate && typeof body.gate !== "boolean") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (
    hasPlan &&
    (body.activePlanId === null ||
      typeof body.activePlanId !== "number" ||
      !Number.isInteger(body.activePlanId))
  ) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const currentCfg = await buildConfig();
  const plans = currentCfg.plans ?? [];
  const prevActive = plans.find((p) => p.is_active);

  let targetPlan;
  let targetGate;

  if (hasPlan) {
    const { data: plan } = await paymentsSupabase
      .from("access_plans")
      .select("plan_id, plan_name, price_kes, is_active")
      .eq("plan_id", body.activePlanId)
      .maybeSingle();
    if (!plan) {
      return NextResponse.json({ error: "plan_not_found" }, { status: 404 });
    }
    targetPlan = plan;
    targetGate = plan.price_kes > 0;
  } else if (body.gate === true) {
    if (prevActive && prevActive.price_kes > 0) {
      targetPlan = prevActive;
      targetGate = true;
    } else {
      const paid = plans
        .filter((p) => p.price_kes > 0)
        .sort((a, b) => a.price_kes - b.price_kes || a.plan_id - b.plan_id);
      if (paid.length === 0) {
        return NextResponse.json({ error: "no_paid_plan" }, { status: 409 });
      }
      targetPlan = paid[0];
      targetGate = true;
    }
  } else {
    const free = plans
      .filter((p) => p.price_kes === 0)
      .sort((a, b) => a.plan_id - b.plan_id);
    if (free.length === 0) {
      return NextResponse.json({ error: "no_free_plan" }, { status: 409 });
    }
    targetPlan = free[0];
    targetGate = false;
  }

  if (prevActive?.plan_id !== targetPlan.plan_id) {
    const { error: rpcErr } = await paymentsSupabase.rpc("activate_access_plan", {
      p_plan_id: targetPlan.plan_id,
    });
    if (rpcErr) {
      console.error("[access-config PATCH] activate", rpcErr);
      return NextResponse.json({ error: "plan_update_failed" }, { status: 500 });
    }
  }

  const { error: flagErr } = await paymentsSupabase
    .from("feature_flags")
    .upsert(
      {
        key: "contact_access_payment_required",
        enabled: targetGate,
        updated_at: new Date().toISOString(),
        updated_by: gate.userId,
      },
      { onConflict: "key" },
    );

  if (flagErr) {
    if (prevActive?.plan_id && prevActive.plan_id !== targetPlan.plan_id) {
      await paymentsSupabase.rpc("activate_access_plan", { p_plan_id: prevActive.plan_id });
    }
    console.error("[access-config PATCH] flag", flagErr);
    return NextResponse.json({ error: "gate_update_failed" }, { status: 500 });
  }

  invalidateFlag("contact_access_payment_required");

  const cfg = await buildConfig();
  return NextResponse.json(cfg, { headers: { "Cache-Control": "no-store" } });
}
