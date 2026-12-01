import { Webhook } from "svix";
import { NextResponse } from "next/server";
import { paymentsSupabase } from "@/lib/supabase/paymentsClient";

const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;

export async function POST(request) {
  if (!WEBHOOK_SECRET) {
    console.error("CLERK_WEBHOOK_SECRET not configured");
    return NextResponse.json(
      { error: "Webhook secret not configured" },
      { status: 500 },
    );
  }

  const payload = await request.text();
  const headers = Object.fromEntries(request.headers.entries());

  const svixId = headers["svix-id"];
  const svixTimestamp = headers["svix-timestamp"];
  const svixSignature = headers["svix-signature"];

  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json(
      { error: "Missing svix headers" },
      { status: 400 },
    );
  }

  let event;
  const wh = new Webhook(WEBHOOK_SECRET);

  try {
    event = wh.verify(payload, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
  } catch (err) {
    console.error("Webhook verification failed:", err.message);
    return NextResponse.json(
      { error: "Invalid signature" },
      { status: 400 },
    );
  }

  const { type, data } = event;

  if (type === "user.created" || type === "user.updated") {
    const clerkUserId = data.id;
    const imageUrl = data.has_image ? data.image_url : null;

    const { data, error } = await paymentsSupabase
      .from("users_table")
      .update({ avatar_url: imageUrl })
      .eq("clerk_user_id", clerkUserId)
      .select("clerk_user_id");

    if (error) {
      console.error("Failed to update avatar_url:", error.message);
      return NextResponse.json(
        { error: "Database update failed" },
        { status: 500 },
      );
    }

    if (!data || data.length === 0) {
      console.warn(
        `Clerk webhook ${type}: no users_table row matched clerk_user_id ${clerkUserId}; avatar_url not persisted.`,
      );
    }
  }

  return NextResponse.json({ received: true }, { status: 200 });
}