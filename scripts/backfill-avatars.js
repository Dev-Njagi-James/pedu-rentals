// scripts/backfill-avatars.js
// One-off script to backfill avatar_url from Clerk to users_table
// Run with: node scripts/backfill-avatars.js
// Requires: CLERK_SECRET_KEY in environment

import { createClient } from "@supabase/supabase-js";
import { ClerkClient } from "@clerk/clerk-sdk-node";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const clerkClient = new ClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
});

async function backfillAvatars() {
  console.log("Starting avatar backfill...");

  let offset = 0;
  const limit = 100;
  let totalProcessed = 0;
  let totalUpdated = 0;
  let hasMore = true;

  while (hasMore) {
    console.log(`Fetching users offset=${offset}, limit=${limit}...`);

    const { data: users, error } = await clerkClient.users.getUserList({
      limit,
      offset,
      orderBy: "-created_at",
    });

    if (error) {
      console.error("Error fetching users from Clerk:", error);
      break;
    }

    if (!users || users.length === 0) {
      hasMore = false;
      break;
    }

    for (const clerkUser of users) {
      totalProcessed++;

      if (!clerkUser.hasImage) {
        continue;
      }

      const imageUrl = clerkUser.imageUrl;
      const clerkUserId = clerkUser.id;

      // Find matching user in users_table by clerk_user_id
      const { data: dbUser, error: selectError } = await supabase
        .from("users_table")
        .select("lister_uuid, avatar_url")
        .eq("clerk_user_id", clerkUserId)
        .maybeSingle();

      if (selectError) {
        console.error(`Error querying user ${clerkUserId}:`, selectError.message);
        continue;
      }

      if (!dbUser) {
        console.log(`No matching user in DB for Clerk ID ${clerkUserId}`);
        continue;
      }

      if (dbUser.avatar_url === imageUrl) {
        continue;
      }

      const { error: updateError } = await supabase
        .from("users_table")
        .update({ avatar_url: imageUrl })
        .eq("clerk_user_id", clerkUserId);

      if (updateError) {
        console.error(`Error updating avatar for ${clerkUserId}:`, updateError.message);
      } else {
        totalUpdated++;
        console.log(`Updated avatar for user ${dbUser.lister_uuid} (Clerk: ${clerkUserId})`);
      }
    }

    offset += limit;
    hasMore = users.length === limit;
  }

  console.log(`Backfill complete. Processed: ${totalProcessed}, Updated: ${totalUpdated}`);
}

backfillAvatars().catch(console.error);