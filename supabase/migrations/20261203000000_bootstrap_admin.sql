alter table user_profiles
  add column must_change_credentials boolean not null default false;

create or replace function complete_admin_bootstrap(p_full_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  profile_record user_profiles%rowtype;
begin
  select * into profile_record
  from user_profiles
  where id = auth.uid();

  if not found then
    raise exception 'Authenticated profile not found';
  end if;

  if profile_record.role <> 'super_admin' then
    raise exception 'Bootstrap setup requires a super administrator';
  end if;

  if not profile_record.must_change_credentials then
    raise exception 'Credential setup is already complete';
  end if;

  if btrim(p_full_name) = '' then
    raise exception 'Full name is required';
  end if;

  update user_profiles
  set full_name = btrim(p_full_name),
      must_change_credentials = false,
      updated_at = now()
  where id = auth.uid();
end;
$$;

revoke all on function complete_admin_bootstrap(text) from public;
grant execute on function complete_admin_bootstrap(text) to authenticated;
