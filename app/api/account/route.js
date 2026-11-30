import { createServerSupabaseClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/session';

export async function GET() {
  const { user, error, status } = await requireAuth();
  if (error) {
    return NextResponse.json({ error }, { status });
  }

  const supabase = await createServerSupabaseClient();

  // Fetch from Listers_Info and join with users_table for avatar_url
  const { data, error: dbError } = await supabase
    .from('Listers_Info')
    .select('username, lister_email, lister_contact, lister_org, lister_ward, lister_UUID')
    .eq('lister_UUID', user.id)
    .single();

  if (dbError) {
    return NextResponse.json({ error: dbError.message }, { status: 500 });
  }

  // Fetch avatar_url from users_table
  let avatar_url = null;
  if (data?.lister_UUID) {
    const { data: userData } = await supabase
      .from('users_table')
      .select('avatar_url')
      .eq('lister_uuid', data.lister_UUID)
      .maybeSingle();
    avatar_url = userData?.avatar_url ?? null;
  }

  return NextResponse.json({
    username:         data.username,
    email:            data.lister_email,
    contact:          data.lister_contact,
    organisationName: data.lister_org,
    ward:             data.lister_ward,
    avatar_url,
  });
}