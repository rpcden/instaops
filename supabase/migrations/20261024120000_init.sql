-- InstaOps Manager initial schema.
-- Apply with the Supabase CLI (`supabase db push`) or the SQL editor.
-- After this migration is applied, add a new migration for later changes.
-- Do not store Instagram passwords, authenticator secrets, or recovery data
-- outside credential_vault. That table holds AES-256-GCM payloads only.

create extension if not exists pgcrypto;

create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated, service_role;

create type public.user_role as enum ('admin', 'manager', 'employee');
create type public.account_status as enum (
  'perfect',
  'working',
  'disabled',
  'checkpoint',
  'message_restriction',
  'suspended',
  'verification_required',
  'error'
);
create type public.advertising_status as enum (
  'active',
  'not_running',
  'ad_error',
  'restricted',
  'review'
);
create type public.manager_scope_mode as enum (
  'all_accounts',
  'assigned_accounts',
  'selected_employees'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null check (char_length(full_name) between 1 and 80),
  role public.user_role not null default 'employee',
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deactivated_at timestamptz,
  constraint profiles_email_lowercase check (email = lower(email))
);

create unique index profiles_email_key on public.profiles (email);

create table public.manager_permissions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  can_view_accounts boolean not null default false,
  can_create_accounts boolean not null default false,
  can_edit_accounts boolean not null default false,
  can_change_status boolean not null default false,
  can_assign_accounts boolean not null default false,
  can_view_employees boolean not null default false,
  can_view_activity boolean not null default false,
  can_view_reports boolean not null default false,
  can_export boolean not null default false,
  can_view_credentials boolean not null default false,
  scope_mode public.manager_scope_mode not null default 'assigned_accounts',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create table public.manager_scope_employees (
  manager_id uuid not null references public.profiles (id) on delete cascade,
  employee_id uuid not null references public.profiles (id) on delete cascade,
  primary key (manager_id, employee_id),
  constraint manager_scope_not_self check (manager_id <> employee_id)
);

create table public.employee_permissions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  can_update_account_status boolean not null default false,
  can_update_advertising_status boolean not null default false,
  can_add_notes boolean not null default false,
  can_view_credentials boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create sequence public.account_internal_id_seq;

create table public.instagram_accounts (
  id uuid primary key default gen_random_uuid(),
  internal_account_id text not null unique default (
    'IO-' || lpad(nextval('public.account_internal_id_seq')::text, 6, '0')
  ),
  username text not null check (username ~ '^[A-Za-z0-9._]{1,30}$'),
  profile_url text check (
    profile_url is null
    or profile_url ~ '^https://(www\.)?instagram\.com/[A-Za-z0-9._]+/?$'
  ),
  assigned_employee_id uuid,
  account_status public.account_status not null default 'working',
  advertising_status public.advertising_status not null default 'not_running',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  constraint instagram_accounts_assignee_fkey foreign key (assigned_employee_id) references public.profiles (id)
);

create unique index instagram_accounts_username_active_key
  on public.instagram_accounts (lower(username))
  where archived_at is null;

create index instagram_accounts_assignee_idx
  on public.instagram_accounts (assigned_employee_id);

create index instagram_accounts_status_idx
  on public.instagram_accounts (account_status)
  where archived_at is null;

create table public.credential_vault (
  account_id uuid primary key references public.instagram_accounts (id) on delete cascade,
  password_ciphertext text,
  totp_secret_ciphertext text,
  totp_code_ciphertext text,
  recovery_ciphertext text,
  key_version integer not null default 1 check (key_version between 1 and 65535),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  constraint credential_vault_password_payload check (
    password_ciphertext is null or char_length(password_ciphertext) > 40
  ),
  constraint credential_vault_totp_secret_payload check (
    totp_secret_ciphertext is null or char_length(totp_secret_ciphertext) > 40
  ),
  constraint credential_vault_totp_code_payload check (
    totp_code_ciphertext is null or char_length(totp_code_ciphertext) > 40
  ),
  constraint credential_vault_recovery_payload check (
    recovery_ciphertext is null or char_length(recovery_ciphertext) > 40
  )
);

comment on table public.credential_vault is
  'Authenticated ciphertext only. Plaintext passwords and authenticator secrets are forbidden. The AES-256-GCM key lives outside the database.';

create table public.account_notes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.instagram_accounts (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index account_notes_account_idx
  on public.account_notes (account_id, created_at desc);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.instagram_accounts (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  action text not null check (char_length(action) between 1 and 80),
  field_name text,
  old_value text,
  new_value text,
  created_at timestamptz not null default now(),
  constraint activity_log_no_secrets check (
    field_name is null
    or field_name not in ('password', 'totp_secret', 'totp_code', 'recovery')
  )
);

create index activity_log_account_idx
  on public.activity_log (account_id, created_at desc);

create table public.credential_access_log (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.instagram_accounts (id) on delete cascade,
  actor_id uuid not null references public.profiles (id),
  field_name text not null check (field_name in ('password', 'totp_secret', 'totp_code', 'recovery')),
  action text not null check (action in ('view', 'copy', 'update', 'clear')),
  created_at timestamptz not null default now()
);

create index credential_access_log_actor_idx
  on public.credential_access_log (actor_id, created_at desc);

create index credential_access_log_account_idx
  on public.credential_access_log (account_id, created_at desc);

create or replace function app_private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and is_active
  );
$$;

create or replace function app_private.manager_can_view_profile(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles me
    join public.manager_permissions mp on mp.user_id = me.id
    join public.profiles other on other.id = target
    where me.id = auth.uid()
      and me.role = 'manager'
      and me.is_active
      and mp.can_view_employees
      and other.role = 'employee'
      and (
        mp.scope_mode = 'all_accounts'
        or (
          mp.scope_mode = 'selected_employees'
          and exists (
            select 1
            from public.manager_scope_employees scope_row
            where scope_row.manager_id = me.id
              and scope_row.employee_id = target
          )
        )
      )
  );
$$;

create or replace function app_private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  display_name text;
begin
  if new.email is null then
    raise exception 'An email address is required.';
  end if;

  display_name := left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 80);
  if display_name = '' then
    display_name := left(split_part(new.email, '@', 1), 80);
  end if;
  if display_name = '' then
    display_name := 'New user';
  end if;

  -- Signup metadata is caller-controlled. Every new profile is an employee.
  -- Public signups stay inactive. Invited users are activated, still without
  -- credential or status permissions, until an admin changes the role.
  insert into public.profiles (id, email, full_name, role, is_active)
  values (
    new.id,
    lower(new.email),
    display_name,
    'employee',
    new.invited_at is not null
  );

  perform set_config('app.bypass_permission_guard', 'on', true);
  insert into public.employee_permissions (user_id)
  values (new.id);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_user();

create or replace function app_private.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    new.updated_at := now();
    return new;
  end if;

  if new.role is distinct from old.role
     or new.is_active is distinct from old.is_active
     or new.email is distinct from old.email
     or new.created_by is distinct from old.created_by
     or new.deactivated_at is distinct from old.deactivated_at then
    if new.id = auth.uid() then
      raise exception 'users cannot change their own access';
    end if;
    if not app_private.is_active_admin() then
      raise exception 'only an active admin can change access';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function app_private.guard_profile_update();

create or replace function app_private.guard_permission_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid;
begin
  if current_setting('app.bypass_permission_guard', true) = 'on' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_table_name = 'manager_scope_employees' then
    if tg_op = 'DELETE' then
      target := old.manager_id;
    else
      target := new.manager_id;
    end if;
  else
    if tg_op = 'DELETE' then
      target := old.user_id;
    else
      target := new.user_id;
    end if;
  end if;

  if auth.uid() is not null then
    if target = auth.uid() then
      raise exception 'users cannot change their own permissions';
    end if;
    if not app_private.is_active_admin() then
      raise exception 'only an active admin can change permissions';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if tg_op = 'UPDATE' and tg_table_name <> 'manager_scope_employees' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger manager_permissions_guard
  before insert or update or delete on public.manager_permissions
  for each row execute function app_private.guard_permission_write();

create trigger employee_permissions_guard
  before insert or update or delete on public.employee_permissions
  for each row execute function app_private.guard_permission_write();

create trigger manager_scope_guard
  before insert or update or delete on public.manager_scope_employees
  for each row execute function app_private.guard_permission_write();

create or replace function app_private.guard_account_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  employee_row public.employee_permissions%rowtype;
begin
  if auth.uid() is null then
    new.updated_at := now();
    return new;
  end if;

  if not app_private.is_active_admin() then
    if new.internal_account_id is distinct from old.internal_account_id
       or new.username is distinct from old.username
       or new.profile_url is distinct from old.profile_url
       or new.assigned_employee_id is distinct from old.assigned_employee_id
       or new.archived_at is distinct from old.archived_at
       or new.created_by is distinct from old.created_by
       or new.id is distinct from old.id then
      raise exception 'forbidden account field change';
    end if;
  end if;

  if auth.uid() = old.assigned_employee_id and not app_private.is_active_admin() then
    select * into employee_row
    from public.employee_permissions
    where user_id = auth.uid();

    if new.account_status is distinct from old.account_status
       and coalesce(employee_row.can_update_account_status, false) = false then
      raise exception 'account status updates are not permitted';
    end if;

    if new.advertising_status is distinct from old.advertising_status
       and coalesce(employee_row.can_update_advertising_status, false) = false then
      raise exception 'advertising status updates are not permitted';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger instagram_accounts_guard_update
  before update on public.instagram_accounts
  for each row execute function app_private.guard_account_update();

create or replace function public.report_account_counts()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'accounts', (
      select count(*)
      from public.instagram_accounts
      where archived_at is null
    ),
    'unassigned', (
      select count(*)
      from public.instagram_accounts
      where archived_at is null
        and assigned_employee_id is null
    ),
    'byAccountStatus', (
      select coalesce(jsonb_object_agg(status_name, total), '{}'::jsonb)
      from (
        select account_status::text as status_name, count(*) as total
        from public.instagram_accounts
        where archived_at is null
        group by account_status
      ) status_counts
    ),
    'byAdvertisingStatus', (
      select coalesce(jsonb_object_agg(status_name, total), '{}'::jsonb)
      from (
        select advertising_status::text as status_name, count(*) as total
        from public.instagram_accounts
        where archived_at is null
        group by advertising_status
      ) ad_counts
    )
  );
$$;

alter table public.profiles enable row level security;
alter table public.manager_permissions enable row level security;
alter table public.manager_scope_employees enable row level security;
alter table public.employee_permissions enable row level security;
alter table public.instagram_accounts enable row level security;
alter table public.credential_vault enable row level security;
alter table public.account_notes enable row level security;
alter table public.activity_log enable row level security;
alter table public.credential_access_log enable row level security;

alter table public.profiles force row level security;
alter table public.manager_permissions force row level security;
alter table public.manager_scope_employees force row level security;
alter table public.employee_permissions force row level security;
alter table public.instagram_accounts force row level security;
alter table public.credential_vault force row level security;
alter table public.account_notes force row level security;
alter table public.activity_log force row level security;
alter table public.credential_access_log force row level security;

create policy profiles_select
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or app_private.is_active_admin()
    or app_private.manager_can_view_profile(id)
  );

create policy manager_permissions_select
  on public.manager_permissions
  for select
  to authenticated
  using (user_id = auth.uid() or app_private.is_active_admin());

create policy employee_permissions_select
  on public.employee_permissions
  for select
  to authenticated
  using (user_id = auth.uid() or app_private.is_active_admin());

create policy manager_scope_select
  on public.manager_scope_employees
  for select
  to authenticated
  using (manager_id = auth.uid() or app_private.is_active_admin());

create policy instagram_accounts_select
  on public.instagram_accounts
  for select
  to authenticated
  using (
    app_private.is_active_admin()
    or (
      archived_at is null
      and assigned_employee_id = auth.uid()
      and exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and p.role = 'employee'
          and p.is_active
      )
    )
    or exists (
      select 1
      from public.profiles p
      join public.manager_permissions mp on mp.user_id = p.id
      where p.id = auth.uid()
        and p.role = 'manager'
        and p.is_active
        and mp.can_view_accounts
        and (
          mp.scope_mode = 'all_accounts'
          or (
            mp.scope_mode = 'assigned_accounts'
            and instagram_accounts.assigned_employee_id = auth.uid()
          )
          or (
            mp.scope_mode = 'selected_employees'
            and instagram_accounts.assigned_employee_id in (
              select scope_row.employee_id
              from public.manager_scope_employees scope_row
              where scope_row.manager_id = auth.uid()
            )
          )
        )
    )
  );

create policy account_notes_select
  on public.account_notes
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.instagram_accounts account
      where account.id = account_notes.account_id
    )
  );

create policy activity_log_select
  on public.activity_log
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.instagram_accounts account
      where account.id = activity_log.account_id
    )
  );

create policy credential_access_select
  on public.credential_access_log
  for select
  to authenticated
  using (
    app_private.is_active_admin()
    or (
      exists (
        select 1
        from public.profiles p
        join public.manager_permissions mp on mp.user_id = p.id
        where p.id = auth.uid()
          and p.role = 'manager'
          and p.is_active
          and mp.can_view_activity
      )
      and exists (
        select 1
        from public.instagram_accounts account
        where account.id = credential_access_log.account_id
      )
    )
  );

revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.manager_permissions from public, anon, authenticated;
revoke all on table public.manager_scope_employees from public, anon, authenticated;
revoke all on table public.employee_permissions from public, anon, authenticated;
revoke all on table public.instagram_accounts from public, anon, authenticated;
revoke all on table public.credential_vault from public, anon, authenticated;
revoke all on table public.account_notes from public, anon, authenticated;
revoke all on table public.activity_log from public, anon, authenticated;
revoke all on table public.credential_access_log from public, anon, authenticated;

grant select on table public.profiles to authenticated;
grant select on table public.manager_permissions to authenticated;
grant select on table public.manager_scope_employees to authenticated;
grant select on table public.employee_permissions to authenticated;
grant select on table public.instagram_accounts to authenticated;
grant select on table public.account_notes to authenticated;
grant select on table public.activity_log to authenticated;
grant select on table public.credential_access_log to authenticated;

grant select, insert, update, delete on table public.profiles to service_role;
grant select, insert, update, delete on table public.manager_permissions to service_role;
grant select, insert, update, delete on table public.manager_scope_employees to service_role;
grant select, insert, update, delete on table public.employee_permissions to service_role;
grant select, insert, update, delete on table public.instagram_accounts to service_role;
grant select, insert, update, delete on table public.credential_vault to service_role;
grant select, insert, update, delete on table public.account_notes to service_role;
grant select, insert, update, delete on table public.activity_log to service_role;
grant select, insert, update, delete on table public.credential_access_log to service_role;

grant usage, select on sequence public.account_internal_id_seq to service_role;
revoke all on sequence public.account_internal_id_seq from public, anon, authenticated;

revoke all on function app_private.is_active_admin() from public, anon;
revoke all on function app_private.manager_can_view_profile(uuid) from public, anon;
revoke all on function app_private.handle_new_user() from public, anon, authenticated;
revoke all on function app_private.guard_profile_update() from public, anon;
revoke all on function app_private.guard_permission_write() from public, anon;
revoke all on function app_private.guard_account_update() from public, anon;
revoke all on function public.report_account_counts() from public, anon;

grant execute on function app_private.is_active_admin() to authenticated, service_role;
grant execute on function app_private.manager_can_view_profile(uuid) to authenticated, service_role;
grant execute on function app_private.guard_profile_update() to authenticated, service_role;
grant execute on function app_private.guard_permission_write() to authenticated, service_role;
grant execute on function app_private.guard_account_update() to authenticated, service_role;
grant execute on function public.report_account_counts() to authenticated, service_role;
