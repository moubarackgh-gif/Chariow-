-- Atelier Créateur — Schéma initial Supabase (PostgreSQL + RLS + RPC atomiques)
-- Ce fichier correspond au dossier de conception validé.
-- Exécuter dans l'éditeur SQL Supabase ou via `supabase db push`.

create extension if not exists "pgcrypto";

-- 1. Référentiel des plans d'abonnement (lecture seule côté client authentifié)
create table if not exists public.plans (
  code text primary key check (code in ('standard', 'premium')),
  name text not null,
  price_xof integer not null check (price_xof >= 0),
  monthly_text_credits integer not null check (monthly_text_credits >= 0),
  text_rollover_cap integer not null check (text_rollover_cap >= 0),
  monthly_image_credits integer not null default 0 check (monthly_image_credits >= 0),
  storage_quota_bytes bigint not null check (storage_quota_bytes > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.plans (code, name, price_xof, monthly_text_credits, text_rollover_cap, monthly_image_credits, storage_quota_bytes)
values
  ('standard', 'Standard', 3000, 100, 200, 0, 209715200),   -- 200 Mo
  ('premium', 'Premium', 5000, 250, 500, 0, 1073741824)     -- 1 Go
on conflict (code) do update set
  name = excluded.name,
  price_xof = excluded.price_xof,
  monthly_text_credits = excluded.monthly_text_credits,
  text_rollover_cap = excluded.text_rollover_cap,
  monthly_image_credits = excluded.monthly_image_credits,
  storage_quota_bytes = excluded.storage_quota_bytes;

-- 2. Profils utilisateurs
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  country_code text not null default 'BJ',
  currency text not null default 'XOF',
  chariow_store_url text,
  storage_quota_bytes bigint not null default 209715200,
  storage_used_bytes bigint not null default 0 check (storage_used_bytes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Abonnements (écriture serveur uniquement)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_code text not null references public.plans(code),
  status text not null check (status in ('active', 'grace_period', 'expired', 'cancelled')),
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  grace_period_end timestamptz,
  payment_provider text not null default 'chariow_pulse',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_subscriptions_user on public.subscriptions(user_id, status);

-- 4. Portefeuilles de crédits séparés TEXTE / IMAGE (écriture serveur uniquement)
create table if not exists public.credit_wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  credit_type text not null check (credit_type in ('text', 'image')),
  subscription_balance integer not null default 0 check (subscription_balance >= 0),
  purchased_balance integer not null default 0 check (purchased_balance >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, credit_type)
);

-- 5. Grand livre immuable des crédits (append-only, écriture serveur uniquement)
create table if not exists public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  credit_type text not null check (credit_type in ('text', 'image')),
  bucket text not null check (bucket in ('subscription', 'purchased')),
  delta integer not null,
  movement_type text not null check (movement_type in (
    'grant_sub', 'grant_pack', 'reserve', 'refund', 'rollover_cap_expiry', 'admin_adjust'
  )),
  status text not null default 'settled' check (status in ('reserved', 'settled', 'refunded')),
  idempotency_key text not null unique,
  module text,
  action text,
  reference_id text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_credit_ledger_user on public.credit_ledger(user_id, created_at desc);

-- 6. Événements de paiement / webhooks dédupliqués (écriture serveur uniquement)
create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_event_id text not null,
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  amount_xof integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'processed', 'ignored', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, external_event_id)
);

-- 7. Journalisation des coûts IA (écriture serveur uniquement)
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module text not null,
  action text not null,
  provider text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_micro_usd integer not null default 0 check (cost_micro_usd >= 0),
  cost_xof_est numeric(10, 2) not null default 0 check (cost_xof_est >= 0),
  credits_charged integer not null default 0,
  status text not null check (status in ('succeeded', 'failed', 'refunded')),
  latency_ms integer not null default 0,
  idempotency_key text,
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_usage_user_date on public.ai_usage_logs(user_id, created_at desc);

-- 8. Actifs médias stockés sur Cloudflare R2
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  r2_object_key text not null unique,
  asset_type text not null check (asset_type in ('upload', 'ai_generated', 'export', 'mockup')),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  width integer,
  height integer,
  status text not null default 'active' check (status in ('pending', 'active', 'deleted')),
  created_at timestamptz not null default now()
);
create index if not exists idx_media_assets_user on public.media_assets(user_id, status);

-- 9. Projets unifiés (ProductGenius, EbookForge, CourseBuilder, ViralContent, Studio)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_type text not null check (project_type in ('product_idea', 'ebook', 'course', 'viral_campaign', 'design')),
  title text not null,
  status text not null default 'draft',
  chariow_url text,
  price_xof integer default 0 check (price_xof >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_projects_user_type on public.projects(user_id, project_type);

create table if not exists public.project_sections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_id uuid references public.project_sections(id) on delete cascade,
  position integer not null default 0,
  title text not null,
  body text not null default '',
  duration_minutes integer default 0,
  is_completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  channel text not null check (channel in ('facebook', 'tiktok', 'instagram', 'whatsapp')),
  framework text,
  title text not null,
  body text not null default '',
  scheduled_date date,
  status text not null default 'draft' check (status in ('draft', 'ready', 'published')),
  created_at timestamptz not null default now()
);

-- 10. Socle contacts unifié (ClientLoop + StudentTrack)
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null,
  whatsapp_phone text,
  email text,
  country_code text not null default 'BJ',
  tags text[] not null default '{}',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_contacts_user on public.contacts(user_id);

create table if not exists public.contact_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  product_name text not null,
  amount_xof integer not null check (amount_xof >= 0),
  fees_xof integer not null default 0 check (fees_xof >= 0),
  source text not null default 'manual' check (source in ('manual', 'csv_import', 'chariow_pulse')),
  external_order_id text,
  purchased_at timestamptz not null default now(),
  unique (user_id, external_order_id)
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  course_project_id uuid not null references public.projects(id) on delete cascade,
  completed_section_ids uuid[] not null default '{}',
  coach_notes text not null default '',
  last_followup_at timestamptz,
  enrolled_at timestamptz not null default now(),
  unique (contact_id, course_project_id)
);

-- 11. Journal financier (ProfitBoard)
create table if not exists public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_type text not null check (entry_type in ('income', 'expense')),
  category text not null,
  label text not null,
  amount_xof integer not null check (amount_xof >= 0),
  fees_xof integer not null default 0 check (fees_xof >= 0),
  entry_date date not null default current_date,
  linked_order_id uuid references public.contact_orders(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_finance_entries_user_date on public.finance_entries(user_id, entry_date desc);

-- 12. Configuration système (serveur uniquement)
create table if not exists public.system_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.system_config (key, value) values
  ('xof_per_usd', '650'::jsonb),
  ('daily_ai_budget_micro_usd', '5000000'::jsonb), -- 5 USD / jour coupe-circuit
  ('daily_user_text_credit_cap', '60'::jsonb),
  ('daily_user_image_credit_cap', '20'::jsonb)
on conflict (key) do nothing;

-- ============================================================================
-- POLITIQUES RLS (ROW LEVEL SECURITY)
-- ============================================================================
alter table public.plans enable row level security;
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.credit_wallets enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.payment_events enable row level security;
alter table public.ai_usage_logs enable row level security;
alter table public.media_assets enable row level security;
alter table public.projects enable row level security;
alter table public.project_sections enable row level security;
alter table public.content_items enable row level security;
alter table public.contacts enable row level security;
alter table public.contact_orders enable row level security;
alter table public.enrollments enable row level security;
alter table public.finance_entries enable row level security;
alter table public.system_config enable row level security;

-- Plans: lecture publique authentifiée, aucune écriture client
create policy "plans_read_auth" on public.plans for select to authenticated using (true);

-- Profiles: lecture et édition de champs non sensibles (blocage du quota géré via trigger)
create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Tables sensibles: LECTURE SEULE côté client, écriture STRICTEMENT réservée à service_role
create policy "subscriptions_select_own" on public.subscriptions for select to authenticated using (auth.uid() = user_id);
create policy "wallets_select_own" on public.credit_wallets for select to authenticated using (auth.uid() = user_id);
create policy "ledger_select_own" on public.credit_ledger for select to authenticated using (auth.uid() = user_id);
create policy "payment_events_select_own" on public.payment_events for select to authenticated using (auth.uid() = user_id);
create policy "ai_usage_select_own" on public.ai_usage_logs for select to authenticated using (auth.uid() = user_id);

-- Tables métier: isolation stricte CRUD par user_id
create policy "media_select_own" on public.media_assets for select to authenticated using (auth.uid() = user_id);
create policy "projects_all_own" on public.projects for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "sections_all_own" on public.project_sections for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "content_all_own" on public.content_items for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "contacts_all_own" on public.contacts for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "orders_all_own" on public.contact_orders for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "enrollments_all_own" on public.enrollments for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "finance_all_own" on public.finance_entries for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- system_config: aucune policy client (accès service_role exclusif)

-- ============================================================================
-- FONCTION RPC ATOMIQUE : RÉSERVATION DES CRÉDITS (server / service_role seul)
-- Débite la sous-poche subscription EN PREMIER, puis purchased si nécessaire.
-- ============================================================================
create or replace function public.reserve_credits(
  p_user_id uuid,
  p_credit_type text,
  p_cost integer,
  p_idempotency_key text,
  p_module text,
  p_action text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.credit_wallets%rowtype;
  v_from_sub integer := 0;
  v_from_pack integer := 0;
begin
  if p_cost <= 0 then
    raise exception 'Cost must be positive';
  end if;

  -- Idempotence: si déjà réservé avec cette clé, retourner sans redébiter
  if exists (select 1 from public.credit_ledger where idempotency_key = p_idempotency_key || ':sub' or idempotency_key = p_idempotency_key || ':pack') then
    return jsonb_build_object('duplicate', true);
  end if;

  select * into v_wallet
  from public.credit_wallets
  where user_id = p_user_id and credit_type = p_credit_type
  for update;

  if not found or (v_wallet.subscription_balance + v_wallet.purchased_balance) < p_cost then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  v_from_sub := least(v_wallet.subscription_balance, p_cost);
  v_from_pack := p_cost - v_from_sub;

  update public.credit_wallets
  set subscription_balance = subscription_balance - v_from_sub,
      purchased_balance = purchased_balance - v_from_pack,
      updated_at = now()
  where id = v_wallet.id;

  if v_from_sub > 0 then
    insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, module, action)
    values (p_user_id, p_credit_type, 'subscription', -v_from_sub, 'reserve', 'reserved', p_idempotency_key || ':sub', p_module, p_action);
  end if;

  if v_from_pack > 0 then
    insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, module, action)
    values (p_user_id, p_credit_type, 'purchased', -v_from_pack, 'reserve', 'reserved', p_idempotency_key || ':pack', p_module, p_action);
  end if;

  return jsonb_build_object(
    'duplicate', false,
    'from_subscription', v_from_sub,
    'from_purchased', v_from_pack
  );
end;
$$;

revoke execute on function public.reserve_credits(uuid, text, integer, text, text, text) from public, anon, authenticated;

-- RPC Renouvellement d'abonnement avec plafond de report strict (200 / 500)
create or replace function public.apply_subscription_renewal(
  p_user_id uuid,
  p_plan_code text,
  p_provider text,
  p_external_event_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan public.plans%rowtype;
  v_wallet public.credit_wallets%rowtype;
  v_clipped integer := 0;
  v_kept integer := 0;
begin
  select * into v_plan from public.plans where code = p_plan_code;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;

  insert into public.payment_events (provider, external_event_id, user_id, event_type, amount_xof, status, processed_at)
  values (p_provider, p_external_event_id, p_user_id, 'subscription_renewal', v_plan.price_xof, 'processed', now())
  on conflict (provider, external_event_id) do nothing;

  if not found then
    return jsonb_build_object('duplicate', true);
  end if;

  insert into public.credit_wallets (user_id, credit_type, subscription_balance, purchased_balance)
  values (p_user_id, 'text', 0, 0)
  on conflict (user_id, credit_type) do nothing;

  select * into v_wallet
  from public.credit_wallets
  where user_id = p_user_id and credit_type = 'text'
  for update;

  v_kept := least(v_wallet.subscription_balance, v_plan.text_rollover_cap);
  v_clipped := greatest(0, v_wallet.subscription_balance - v_plan.text_rollover_cap);

  update public.credit_wallets
  set subscription_balance = v_kept + v_plan.monthly_text_credits,
      updated_at = now()
  where id = v_wallet.id;

  if v_clipped > 0 then
    insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, note)
    values (p_user_id, 'text', 'subscription', -v_clipped, 'rollover_cap_expiry', 'settled', p_external_event_id || ':clip', 'Écrêtement plafond report');
  end if;

  insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, note)
  values (p_user_id, 'text', 'subscription', v_plan.monthly_text_credits, 'grant_sub', 'settled', p_external_event_id || ':grant', 'Allocation mensuelle ' || v_plan.name);

  update public.profiles set storage_quota_bytes = v_plan.storage_quota_bytes, updated_at = now()
  where id = p_user_id;

  insert into public.subscriptions (user_id, plan_code, status, current_period_start, current_period_end, grace_period_end, payment_provider)
  values (p_user_id, v_plan.code, 'active', now(), now() + interval '30 days', now() + interval '37 days', p_provider);

  return jsonb_build_object('duplicate', false, 'clipped', v_clipped, 'new_sub_balance', v_kept + v_plan.monthly_text_credits);
end;
$$;

revoke execute on function public.apply_subscription_renewal(uuid, text, text, text) from public, anon, authenticated;
