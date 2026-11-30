import Ably from "ably";
import crypto from "crypto";
import { resolveRole, resolveIdentity } from "@/lib/auth/session";

let _ablyRest = null;
function getAblyRestClient() {
  if (!_ablyRest) {
    _ablyRest = new Ably.Rest(process.env.ABLY_API_KEY);
  }
  return _ablyRest;
}

export async function GET() {
  try {
    const ably = getAblyRestClient();

    const capabilities = {
      "listings:feed": ["subscribe"],
      "listing:*": ["subscribe"],
    };

    const { clerkUserId, role } = await resolveRole();
    if (clerkUserId) {
      if (role === "admin") {
        capabilities["notify:admin"] = ["subscribe"];
      } else if (role === "lister") {
        const { user } = await resolveIdentity();
        if (user?.id) {
          capabilities[`notify:${String(user.id)}`] = ["subscribe"];
        }
      }
    }

    const tokenRequest = await ably.auth.createTokenRequest({
      clientId: `anon-${crypto.randomUUID()}`,
      capability: JSON.stringify(capabilities),
      ttl: 60 * 60 * 1000, // 1 hour
    });

    return Response.json(tokenRequest);
  } catch (err) {
    console.error("Ably token request error:", err);
    return Response.json(
      { error: "Failed to create realtime token" },
      { status: 500 },
    );
  }
}
