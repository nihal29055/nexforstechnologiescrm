-- Supabase / PostgreSQL Schema for Nexford Technologies — Sales CRM
-- Strict RLS using a non-exposed `private` helper schema, active-member authorization,
-- role-escalation guard trigger, and automatic payment-ledger synchronization.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 1. Workspace profiles (linked 1-to-1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  title text not null default 'Sales',
  avatar_color text not null default '#047857',
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Workspace settings (single-row config)
create table if not exists public.settings (
  id integer primary key check (id = 1),
  brand_name text not null default 'Nexford Technologies',
  brand_mark text not null default 'NF',
  target_label text not null default 'Monthly target',
  monthly_target integer not null default 0 check (monthly_target >= 0),
  default_tax_pct numeric(5,2) not null default 0 check (default_tax_pct >= 0 and default_tax_pct <= 100),
  default_terms text not null default '',
  next_quote_seq integer not null default 1001 check (next_quote_seq >= 1),
  updated_at timestamptz not null default now()
);

insert into public.settings (id)
values (1)
on conflict (id) do nothing;

-- 3. Leads
create table if not exists public.leads (
  id bigint generated always as identity primary key,
  name text not null,
  biz text not null,
  phone text not null default '',
  email text not null default '',
  req text not null,
  cat text not null default 'Website' check (cat in ('Website', 'Ads', 'Social', 'E-commerce', 'Other')),
  budget integer not null default 0 check (budget >= 0),
  stage text not null default 'New' check (stage in ('New', 'Called', 'Interested', 'Quotation Sent', 'Negotiation', 'Won', 'Lost')),
  source text not null default 'Manual entry',
  assigned_to uuid references public.profiles(id) on delete set null,
  follow_date date,
  follow_time text not null default '',
  follow_done boolean not null default false,
  follow_reason text not null default '',
  won_at date,
  lost_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Call notes & activity timeline
create table if not exists public.lead_notes (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.leads(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_name text not null default 'System',
  type text not null default 'note' check (type in ('note', 'call', 'whatsapp', 'meeting', 'stage', 'quote', 'followup', 'system')),
  text text not null,
  created_at timestamptz not null default now()
);

-- 5. Quotations
create table if not exists public.quotations (
  id bigint generated always as identity primary key,
  q_no text not null unique,
  lead_id bigint not null references public.leads(id) on delete cascade,
  title text not null,
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Viewed', 'Negotiating', 'Accepted', 'Rejected')),
  sent_date date,
  valid_till date,
  discount integer not null default 0 check (discount >= 0),
  tax_pct numeric(5,2) not null default 0 check (tax_pct >= 0 and tax_pct <= 100),
  subtotal integer not null default 0 check (subtotal >= 0),
  tax_amount integer not null default 0 check (tax_amount >= 0),
  total integer not null default 0 check (total >= 0),
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Quotation line items
create table if not exists public.quotation_items (
  id bigint generated always as identity primary key,
  quotation_id bigint not null references public.quotations(id) on delete cascade,
  sort_order integer not null default 0,
  description text not null,
  qty numeric(10,2) not null default 1 check (qty > 0),
  rate numeric(12,2) not null default 0 check (rate >= 0),
  amount integer not null default 0 check (amount >= 0)
);

-- 7. Client projects (1-to-1 with Won leads)
create table if not exists public.projects (
  id bigint generated always as identity primary key,
  lead_id bigint not null unique references public.leads(id) on delete cascade,
  name text not null,
  status text not null default 'Onboarding' check (status in ('Onboarding', 'In Progress', 'Review', 'On Hold', 'Completed')),
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  kickoff_date date,
  due_date date,
  amount_paid integer not null default 0 check (amount_paid >= 0),
  summary text not null default '',
  updated_at timestamptz not null default now()
);

-- 8. Client payments ledger
create table if not exists public.payments (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.leads(id) on delete cascade,
  amount integer not null check (amount > 0),
  method text not null default 'UPI' check (method in ('UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque', 'Other')),
  reference text not null default '',
  paid_date date not null default current_date,
  note text not null default '',
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_leads_stage on public.leads(stage);
create index if not exists idx_leads_follow_date on public.leads(follow_date);
create index if not exists idx_leads_assigned_to on public.leads(assigned_to);
create index if not exists idx_lead_notes_lead_id on public.lead_notes(lead_id);
create index if not exists idx_lead_notes_author_id on public.lead_notes(author_id);
create index if not exists idx_quotations_lead_id on public.quotations(lead_id);
create index if not exists idx_quotations_status on public.quotations(status);
create index if not exists idx_quotations_created_by on public.quotations(created_by);
create index if not exists idx_quote_items_qid on public.quotation_items(quotation_id);
create index if not exists idx_payments_lead_id on public.payments(lead_id);

-- Private authorization helpers (non-exposed schema, fixed search_path, checks auth.uid())
create or replace function private.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role in ('owner', 'admin')
  );
$$;

revoke all on function private.is_active_member() from public, anon;
revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_active_member() to authenticated;
grant execute on function private.is_admin() to authenticated;

-- Auto-create profile when a user signs up.
-- First user becomes active owner; subsequent signups stay inactive pending admin approval.
-- Never reads role/is_active from user_metadata (which is user-editable).
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_first boolean;
  display_name text;
begin
  perform pg_advisory_xact_lock(94827165);
  select not exists (select 1 from public.profiles) into is_first;
  display_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1));

  insert into public.profiles (id, name, email, role, title, avatar_color, is_active)
  values (
    new.id,
    display_name,
    lower(new.email),
    case when is_first then 'owner' else 'member' end,
    case when is_first then 'Owner' else 'Sales Executive' end,
    '#047857',
    is_first
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_auth_user();

-- Prevent non-admins from escalating their own role or activating themselves
create or replace function private.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not private.is_admin() then
    if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
      raise exception 'Only admins can modify role or active status';
    end if;
  end if;
  if (select auth.uid()) is not null and old.role = 'owner' and (new.role <> 'owner' or new.is_active = false) then
    raise exception 'Cannot demote or deactivate the workspace owner';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
before update on public.profiles
for each row execute function private.protect_profile_privileges();

-- Auto-recalculate projects.amount_paid whenever payments change (SECURITY INVOKER)
create or replace function private.sync_project_paid()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_lead bigint := coalesce(new.lead_id, old.lead_id);
begin
  update public.projects
  set amount_paid = coalesce((select sum(amount) from public.payments where lead_id = target_lead), 0),
      updated_at = now()
  where lead_id = target_lead;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_project_paid on public.payments;
create trigger trg_sync_project_paid
after insert or update or delete on public.payments
for each row execute function private.sync_project_paid();

-- Explicitly restrict anon and grant authenticated access (with RLS enforced below)
revoke all on public.profiles, public.settings, public.leads, public.lead_notes,
  public.quotations, public.quotation_items, public.projects, public.payments from anon;

grant select, update, delete on public.profiles to authenticated;
grant select, update on public.settings to authenticated;
grant select, insert, update, delete on public.leads, public.lead_notes,
  public.quotations, public.quotation_items, public.projects, public.payments to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Enable RLS on every table in public
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.leads enable row level security;
alter table public.lead_notes enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;
alter table public.projects enable row level security;
alter table public.payments enable row level security;

-- Policies: profiles
drop policy if exists "Authenticated read profiles" on public.profiles;
drop policy if exists "Users read self or active team" on public.profiles;
create policy "Users read self or active team"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id or (select private.is_active_member()));

drop policy if exists "Users update own profile" on public.profiles;
drop policy if exists "Users update self or admin" on public.profiles;
create policy "Users update self or admin"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()))
  with check ((select auth.uid()) = id or (select private.is_admin()));

drop policy if exists "Admins delete non-owner profiles" on public.profiles;
create policy "Admins delete non-owner profiles"
  on public.profiles for delete
  to authenticated
  using ((select private.is_admin()) and role <> 'owner' and id <> (select auth.uid()));

-- Policies: settings
drop policy if exists "Authenticated read settings" on public.settings;
drop policy if exists "Active members read settings" on public.settings;
create policy "Active members read settings"
  on public.settings for select
  to authenticated
  using ((select private.is_active_member()));

drop policy if exists "Admins manage settings" on public.settings;
create policy "Admins manage settings"
  on public.settings for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Policies: leads
drop policy if exists "Authenticated manage leads" on public.leads;
drop policy if exists "Active members select leads" on public.leads;
drop policy if exists "Active members insert leads" on public.leads;
drop policy if exists "Active members update leads" on public.leads;
drop policy if exists "Active members delete leads" on public.leads;
create policy "Active members select leads" on public.leads for select to authenticated using ((select private.is_active_member()));
create policy "Active members insert leads" on public.leads for insert to authenticated with check ((select private.is_active_member()));
create policy "Active members update leads" on public.leads for update to authenticated using ((select private.is_active_member())) with check ((select private.is_active_member()));
create policy "Active members delete leads" on public.leads for delete to authenticated using ((select private.is_active_member()));

-- Policies: lead_notes
drop policy if exists "Authenticated manage lead_notes" on public.lead_notes;
drop policy if exists "Active members select lead_notes" on public.lead_notes;
drop policy if exists "Active members insert lead_notes" on public.lead_notes;
drop policy if exists "Active members update lead_notes" on public.lead_notes;
drop policy if exists "Active members delete lead_notes" on public.lead_notes;
create policy "Active members select lead_notes" on public.lead_notes for select to authenticated using ((select private.is_active_member()));
create policy "Active members insert lead_notes" on public.lead_notes for insert to authenticated with check ((select private.is_active_member()));
create policy "Active members update lead_notes" on public.lead_notes for update to authenticated using ((select private.is_active_member())) with check ((select private.is_active_member()));
create policy "Active members delete lead_notes" on public.lead_notes for delete to authenticated using ((select private.is_active_member()));

-- Policies: quotations
drop policy if exists "Authenticated manage quotations" on public.quotations;
drop policy if exists "Active members select quotations" on public.quotations;
drop policy if exists "Active members insert quotations" on public.quotations;
drop policy if exists "Active members update quotations" on public.quotations;
drop policy if exists "Active members delete quotations" on public.quotations;
create policy "Active members select quotations" on public.quotations for select to authenticated using ((select private.is_active_member()));
create policy "Active members insert quotations" on public.quotations for insert to authenticated with check ((select private.is_active_member()));
create policy "Active members update quotations" on public.quotations for update to authenticated using ((select private.is_active_member())) with check ((select private.is_active_member()));
create policy "Active members delete quotations" on public.quotations for delete to authenticated using ((select private.is_active_member()));

-- Policies: quotation_items
drop policy if exists "Authenticated manage quotation_items" on public.quotation_items;
drop policy if exists "Active members select quotation_items" on public.quotation_items;
drop policy if exists "Active members insert quotation_items" on public.quotation_items;
drop policy if exists "Active members update quotation_items" on public.quotation_items;
drop policy if exists "Active members delete quotation_items" on public.quotation_items;
create policy "Active members select quotation_items" on public.quotation_items for select to authenticated using ((select private.is_active_member()));
create policy "Active members insert quotation_items" on public.quotation_items for insert to authenticated with check ((select private.is_active_member()));
create policy "Active members update quotation_items" on public.quotation_items for update to authenticated using ((select private.is_active_member())) with check ((select private.is_active_member()));
create policy "Active members delete quotation_items" on public.quotation_items for delete to authenticated using ((select private.is_active_member()));

-- Policies: projects
drop policy if exists "Authenticated manage projects" on public.projects;
drop policy if exists "Active members select projects" on public.projects;
drop policy if exists "Active members insert projects" on public.projects;
drop policy if exists "Active members update projects" on public.projects;
drop policy if exists "Active members delete projects" on public.projects;
create policy "Active members select projects" on public.projects for select to authenticated using ((select private.is_active_member()));
create policy "Active members insert projects" on public.projects for insert to authenticated with check ((select private.is_active_member()));
create policy "Active members update projects" on public.projects for update to authenticated using ((select private.is_active_member())) with check ((select private.is_active_member()));
create policy "Active members delete projects" on public.projects for delete to authenticated using ((select private.is_active_member()));

-- Policies: payments
drop policy if exists "Authenticated manage payments" on public.payments;
drop policy if exists "Active members select payments" on public.payments;
drop policy if exists "Active members insert payments" on public.payments;
drop policy if exists "Active members update payments" on public.payments;
drop policy if exists "Active members delete payments" on public.payments;
create policy "Active members select payments" on public.payments for select to authenticated using ((select private.is_active_member()));
create policy "Active members insert payments" on public.payments for insert to authenticated with check ((select private.is_active_member()));
create policy "Active members update payments" on public.payments for update to authenticated using ((select private.is_active_member())) with check ((select private.is_active_member()));
create policy "Active members delete payments" on public.payments for delete to authenticated using ((select private.is_active_member()));

-- 9. Team Notifications & Realtime Activity Feed
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null default 'Team',
  event_type text not null,
  category text not null default 'lead' check (category in ('lead', 'followup', 'quote', 'client', 'payment', 'team', 'settings')),
  title text not null,
  body text not null default '',
  entity_type text not null default '',
  entity_id bigint,
  target_view text not null default 'dashboard',
  target_tab text not null default '',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient_created
  on public.notifications(recipient_id, created_at desc);
create index if not exists idx_notifications_recipient_unread
  on public.notifications(recipient_id) where is_read = false;
create index if not exists idx_notifications_actor_id
  on public.notifications(actor_id);

revoke all on public.notifications from anon;
revoke insert on public.notifications from authenticated;
grant select, update, delete on public.notifications to authenticated;
grant usage, select on sequence public.notifications_id_seq to authenticated;

alter table public.notifications enable row level security;

drop policy if exists "Members read own notifications" on public.notifications;
create policy "Members read own notifications"
  on public.notifications for select
  to authenticated
  using ((select auth.uid()) = recipient_id and (select private.is_active_member()));

drop policy if exists "Members update own notifications" on public.notifications;
create policy "Members update own notifications"
  on public.notifications for update
  to authenticated
  using ((select auth.uid()) = recipient_id and (select private.is_active_member()))
  with check ((select auth.uid()) = recipient_id and (select private.is_active_member()));

drop policy if exists "Members delete own notifications" on public.notifications;
create policy "Members delete own notifications"
  on public.notifications for delete
  to authenticated
  using ((select auth.uid()) = recipient_id and (select private.is_active_member()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

-- Trigger functions (non-exposed private schema, revoked from public/anon/authenticated)
-- See migration `team_notifications_and_realtime` for full trigger bodies covering
-- leads, lead_notes, quotations, projects, payments, profiles, and settings.
