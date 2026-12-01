// scripts/backfill-avatars.js
// One-off script to backfill avatar_url from Clerk to users_table
// Run with: node scripts/backfill-avatars.js [--dry-run]
// Requires: CLERK_SECRET_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY in environment
// Only updates rows where avatar_url IS NULL; never overwrites non-null values.
// Skips Clerk users where has_image is false.
// Supports --dry-run to print counts without writing.

import { createClient } from "@supabase/supabase-js";
import { createClerkClient } from "@clerk/backend";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

const clerk = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
});

const DRY_RUN = process.argv.includes("--dry-run");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function backfillAvatars() {
  console.log(`Starting avatar backfill${DRY_RUN ? " (DRY RUN)" : ""}...`);

  let offset = 0;
  const limit = 100;
  let totalProcessed = 0;
  let totalUpdated = 0;
  let totalSkippedNoImage = 0;
  let totalSkippedHasAvatar = 0;
  let totalNoDbRow = 0;
  let hasMore = true;

  while (hasMore) {
    console.log(`Fetching Clerk users offset=${offset}, limit=${limit}...`);

    let response;
    try {
      response = await clerk.users.getUserList({
        limit,
        offset,
        orderBy: "-created_at",
      });
    } catch (err) {
      console.error("Error fetching users from Clerk:", err.message);
      // Back off on rate limiting and continue polling
      await sleep(1000);
      continue;
    }

    const users = response.data ?? [];

    if (!users || users.length === 0) {
      hasMore = false;
      break;
    }

    for (const clerkUser of users) {
      totalProcessed++;

      if (!clerkUser.hasImage) {
        totalSkippedNoImage++;
        continue;
      }

      const imageUrl = clerkUser.imageUrl;
      const clerkUserId = clerkUser.id;

      // Only consider rows where avatar_url is NULL — never overwrite non-null.
      const { data: dbUser, error: selectError } = await supabase
        .from("users_table")
        .select("lister_uuid, avatar_url")
        .eq("clerk_user_id", clerkUserId)
        .is("avatar_url", null)
        .maybeSingle();

      if (selectError) {
        console.error(`Error querying user ${clerkUserId}:`, selectError.message);
        continue;
      }

      if (!dbUser) {
        totalNoDbRow++;
        continue;
      }

      // At this point dbUser.avatar_url is NULL and clerkUser has an image.
      if (DRY_RUN) {
        totalUpdated++;
        console.log(
          `[DRY RUN] Would update avatar for user ${dbUser.lister_uuid} (Clerk: ${clerkUserId})`,
        );
        continue;
      }

      const { error: updateError } = await supabase
        .from("users_table")
        .update({ avatar_url: imageUrl })
        .eq("clerk_user_id", clerkUserId)
        .is("avatar_url", null);

      if (updateError) {
        console.error(`Error updating avatar for ${clerkUserId}:`, updateError.message);
      } else {
        totalUpdated++;
        console.log(`Updated avatar for user ${dbUser.lister_uuid} (Clerk: ${clerkUserId})`);
      }
    }

    offset += limit;
    hasMore = users.length === limit;

    // Rate-limit backoff between batches
    if (hasMore) {
      await sleep(250);
    }
  }

  console.log(`Backfill complete.`);
  console.log(`  Processed: ${totalProcessed}`);
  console.log(`  Skipped (no Clerk image): ${totalSkippedNoImage}`);
  console.log(`  Skipped (no DB row): ${totalNoDbRow}`);
  console.log(`  Updated${DRY_RUN ? " (would update)" : ""}: ${totalUpdated}`);
}

backfillAvatars().catch((err) => {
  console.error("FATAL", err.message);
  process.exit(1);
});
