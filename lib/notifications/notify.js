import { paymentsSupabase } from "@/lib/supabase/paymentsClient";
import Ably from "ably";

let _ablyRest = null;
function getAblyRestClient() {
  if (!_ablyRest) {
    _ablyRest = new Ably.Rest(process.env.ABLY_API_KEY);
  }
  return _ablyRest;
}

export async function notify({
  recipient = "admin",
  section = "general",
  type,
  title,
  body = {},
}) {
  const { data, error } = await paymentsSupabase
    .from("notifications")
    .insert({ recipient, section, type, title, body })
    .select("id")
    .single();

  if (error) {
    console.error("[notify] insert error:", error);
    throw error;
  }

  try {
    const ably = getAblyRestClient();
    const channel = ably.channels.get(`notify:${recipient}`);
    await channel.publish("new", { section, id: data.id });
  } catch (err) {
    console.error("[notify] publish error:", err);
  }

  return data.id;
}
