create or replace function public.activate_access_plan(p_plan_id bigint)
returns void
language plpgsql
security definer
as 
begin
  update public.access_plans set is_active = false where is_active = true;
  update public.access_plans set is_active = true where plan_id = p_plan_id;
  if not found then
    raise exception 'plan_not_found';
  end if;
end;
;

revoke execute on function public.activate_access_plan(bigint) from public;
revoke execute on function public.activate_access_plan(bigint) from anon;
revoke execute on function public.activate_access_plan(bigint) from authenticated;
grant execute on function public.activate_access_plan(bigint) to service_role;
