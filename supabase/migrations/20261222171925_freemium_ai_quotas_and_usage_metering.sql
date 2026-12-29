-- Applied to the Chariows Studio Supabase project on 2026-12-22.
-- Pay-as-you-go AI quotas, 30-day credit lots, RLS and signed settlement.

create schema if not exists private;

create table if not exists public.ai_quota_config (
  singleton boolean primary key default true check (singleton),
  free_text_requests_per_24h integer not null default 3 check (free_text_requests_per_24h between 0 and 20),
  daily_neuron_cap numeric(14,4) not null default 9000 check (daily_neuron_cap > 0),
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.ai_quota_config (singleton, free_text_requests_per_24h, daily_neuron_cap, enabled)
values (true, 3, 9000, true)
on conflict (singleton) do nothing;

create table if not exists public.ai_credit_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  no_watermark_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_credit_lots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_payment_order_id uuid references public.saspay_payment_orders(id) on delete set null,
  purchase_amount_xof integer not null check (purchase_amount_xof >= 500),
  credits_total integer not null check (credits_total > 0),
  remaining_credits integer not null check (remaining_credits >= 0 and remaining_credits <= credits_total),
  purchased_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  status text not null default 'active' check (status in ('active','exhausted','expired')),
  created_at timestamptz not null default now()
);
create index if not exists ai_credit_lots_user_fefo_idx
  on public.ai_credit_lots (user_id, expires_at, purchased_at)
  where status = 'active' and remaining_credits > 0;
create unique index if not exists ai_credit_lots_payment_order_uidx
  on public.ai_credit_lots (source_payment_order_id)
  where source_payment_order_id is not null;

create table if not exists public.ai_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lot_id uuid references public.ai_credit_lots(id) on delete set null,
  delta integer not null check (delta <> 0),
  movement_type text not null check (movement_type in ('purchase','reserve','refund','expiry','admin_adjust')),
  action text,
  reference_id text,
  idempotency_key text not null unique,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists ai_credit_ledger_user_created_idx
  on public.ai_credit_ledger (user_id, created_at desc);

create table if not exists public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  action text not null check (action in ('text_light','text_medium','text_long','image_generate','image_ocr')),
  free_request boolean not null default false,
  credits_reserved integer not null default 0 check (credits_reserved >= 0),
  estimated_neurons numeric(14,4) not null default 0 check (estimated_neurons >= 0),
  actual_neurons numeric(14,4),
  lot_allocations jsonb not null default '[]'::jsonb,
  provider text,
  model text,
  prompt_tokens integer not null default 0 check (prompt_tokens >= 0),
  completion_tokens integer not null default 0 check (completion_tokens >= 0),
  cost_xof_est numeric(12,4) not null default 0 check (cost_xof_est >= 0),
  latency_ms integer not null default 0 check (latency_ms >= 0),
  status text not null default 'reserved' check (status in ('reserved','succeeded','refunded')),
  error_code text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, idempotency_key)
);
create index if not exists ai_usage_events_user_created_idx
  on public.ai_usage_events (user_id, created_at desc);
create index if not exists ai_usage_events_global_budget_idx
  on public.ai_usage_events (created_at, status);

create table if not exists private.ai_server_secrets (
  singleton boolean primary key default true check (singleton),
  signing_secret text not null,
  created_at timestamptz not null default now()
);
revoke all on table private.ai_server_secrets from public, anon, authenticated;

alter table public.ai_quota_config enable row level security;
alter table public.ai_credit_wallets enable row level security;
alter table public.ai_credit_lots enable row level security;
alter table public.ai_credit_ledger enable row level security;
alter table public.ai_usage_events enable row level security;

drop policy if exists "Users can read own AI wallet" on public.ai_credit_wallets;
create policy "Users can read own AI wallet" on public.ai_credit_wallets
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can read own AI credit lots" on public.ai_credit_lots;
create policy "Users can read own AI credit lots" on public.ai_credit_lots
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can read own AI credit ledger" on public.ai_credit_ledger;
create policy "Users can read own AI credit ledger" on public.ai_credit_ledger
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can read own AI usage events" on public.ai_usage_events;
create policy "Users can read own AI usage events" on public.ai_usage_events
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.ai_quota_config, public.ai_credit_wallets, public.ai_credit_lots, public.ai_credit_ledger, public.ai_usage_events from anon, authenticated;
grant select on public.ai_credit_wallets, public.ai_credit_lots, public.ai_credit_ledger, public.ai_usage_events to authenticated;
grant all on public.ai_quota_config, public.ai_credit_wallets, public.ai_credit_lots, public.ai_credit_ledger, public.ai_usage_events to service_role;

create or replace function public.reserve_ai_operation(p_idempotency_key text, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_credit_cost integer;
  v_estimated_neurons numeric(14,4);
  v_config public.ai_quota_config%rowtype;
  v_balance integer := 0;
  v_free_used integer := 0;
  v_daily_neurons numeric(14,4) := 0;
  v_needed integer;
  v_take integer;
  v_expired integer;
  v_event_id uuid := gen_random_uuid();
  v_allocations jsonb := '[]'::jsonb;
  v_lot record;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED');
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 16 or length(p_idempotency_key) > 128 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_IDEMPOTENCY_KEY');
  end if;
  if exists (
    select 1 from public.ai_usage_events
    where user_id = v_user_id and idempotency_key = p_idempotency_key
  ) then
    return jsonb_build_object('ok', false, 'code', 'DUPLICATE_REQUEST');
  end if;

  case p_action
    when 'text_light' then v_credit_cost := 2; v_estimated_neurons := 14;
    when 'text_medium' then v_credit_cost := 5; v_estimated_neurons := 33;
    when 'text_long' then v_credit_cost := 10; v_estimated_neurons := 65;
    when 'image_generate' then v_credit_cost := 25; v_estimated_neurons := 200;
    when 'image_ocr' then v_credit_cost := 3; v_estimated_neurons := 40;
    else return jsonb_build_object('ok', false, 'code', 'INVALID_AI_ACTION');
  end case;

  insert into public.ai_credit_wallets (user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  perform 1 from public.ai_credit_wallets
  where user_id = v_user_id
  for update;

  for v_lot in
    select id, remaining_credits
    from public.ai_credit_lots
    where user_id = v_user_id and status = 'active' and expires_at <= now() and remaining_credits > 0
    for update
  loop
    v_expired := v_lot.remaining_credits;
    update public.ai_credit_lots
    set remaining_credits = 0, status = 'expired'
    where id = v_lot.id;
    insert into public.ai_credit_ledger (user_id, lot_id, delta, movement_type, action, reference_id, idempotency_key, note)
    values (v_user_id, v_lot.id, -v_expired, 'expiry', p_action, v_lot.id::text,
            'expire:' || v_lot.id::text, 'Expiration automatique après 30 jours');
  end loop;

  select * into v_config
  from public.ai_quota_config
  where singleton = true;

  if not found or not v_config.enabled then
    return jsonb_build_object('ok', false, 'code', 'AI_TEMPORARILY_DISABLED');
  end if;

  select coalesce(sum(greatest(estimated_neurons, coalesce(actual_neurons, 0))), 0)
  into v_daily_neurons
  from public.ai_usage_events
  where created_at >= (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')
    and status in ('reserved','succeeded');

  if v_daily_neurons + v_estimated_neurons > v_config.daily_neuron_cap then
    return jsonb_build_object('ok', false, 'code', 'AI_DAILY_BUDGET_REACHED');
  end if;

  select count(*)::integer into v_free_used
  from public.ai_usage_events
  where user_id = v_user_id
    and free_request = true
    and created_at >= now() - interval '24 hours'
    and status in ('reserved','succeeded');

  if p_action = 'text_light' and v_free_used < v_config.free_text_requests_per_24h then
    insert into public.ai_usage_events (
      id, user_id, idempotency_key, action, free_request, credits_reserved, estimated_neurons, status
    ) values (
      v_event_id, v_user_id, p_idempotency_key, p_action, true, 0, v_estimated_neurons, 'reserved'
    );
    return jsonb_build_object(
      'ok', true, 'free', true, 'event_id', v_event_id,
      'credits_charged', 0, 'balance', coalesce((
        select sum(remaining_credits) from public.ai_credit_lots
        where user_id = v_user_id and status = 'active' and expires_at > now()
      ), 0),
      'free_remaining', greatest(0, v_config.free_text_requests_per_24h - v_free_used - 1)
    );
  end if;

  select coalesce(sum(remaining_credits), 0)::integer into v_balance
  from public.ai_credit_lots
  where user_id = v_user_id and status = 'active' and expires_at > now();

  if v_balance < v_credit_cost then
    return jsonb_build_object('ok', false, 'code', 'QUOTA_REQUIRED', 'balance', v_balance, 'required', v_credit_cost);
  end if;

  v_needed := v_credit_cost;
  for v_lot in
    select id, remaining_credits
    from public.ai_credit_lots
    where user_id = v_user_id and status = 'active' and expires_at > now() and remaining_credits > 0
    order by expires_at asc, purchased_at asc, id asc
    for update
  loop
    exit when v_needed <= 0;
    v_take := least(v_lot.remaining_credits, v_needed);
    update public.ai_credit_lots
    set remaining_credits = remaining_credits - v_take,
        status = case when remaining_credits - v_take = 0 then 'exhausted' else 'active' end
    where id = v_lot.id;

    v_allocations := v_allocations || jsonb_build_array(
      jsonb_build_object('lot_id', v_lot.id, 'amount', v_take)
    );
    insert into public.ai_credit_ledger (
      user_id, lot_id, delta, movement_type, action, reference_id, idempotency_key, note
    ) values (
      v_user_id, v_lot.id, -v_take, 'reserve', p_action, v_event_id::text,
      p_idempotency_key || ':reserve:' || v_lot.id::text,
      'Réservation de quotas pour ' || p_action
    );
    v_needed := v_needed - v_take;
  end loop;

  if v_needed > 0 then
    raise exception 'AI_WALLET_INCONSISTENT';
  end if;

  insert into public.ai_usage_events (
    id, user_id, idempotency_key, action, free_request, credits_reserved,
    estimated_neurons, lot_allocations, status
  ) values (
    v_event_id, v_user_id, p_idempotency_key, p_action, false, v_credit_cost,
    v_estimated_neurons, v_allocations, 'reserved'
  );

  select coalesce(sum(remaining_credits), 0)::integer into v_balance
  from public.ai_credit_lots
  where user_id = v_user_id and status = 'active' and expires_at > now();

  return jsonb_build_object(
    'ok', true, 'free', false, 'event_id', v_event_id,
    'credits_charged', v_credit_cost, 'balance', v_balance,
    'free_remaining', greatest(0, v_config.free_text_requests_per_24h - v_free_used)
  );
end;
$$;

create or replace function public.finalize_ai_operation(
  p_idempotency_key text,
  p_success boolean,
  p_provider text,
  p_model text,
  p_prompt_tokens integer,
  p_completion_tokens integer,
  p_actual_neurons numeric,
  p_cost_xof_est numeric,
  p_latency_ms integer,
  p_error_code text,
  p_signature text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_event public.ai_usage_events%rowtype;
  v_secret text;
  v_expected_signature text;
  v_allocation jsonb;
  v_lot_id uuid;
  v_amount integer;
  v_balance integer := 0;
  v_payload text;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED');
  end if;
  select signing_secret into v_secret
  from private.ai_server_secrets
  where singleton = true;
  if v_secret is null then
    return jsonb_build_object('ok', false, 'code', 'SIGNATURE_NOT_CONFIGURED');
  end if;

  v_payload := v_user_id::text || '|' || coalesce(p_idempotency_key, '') || '|' ||
    case when p_success then '1' else '0' end;
  v_expected_signature := encode(
    extensions.hmac(convert_to(v_payload, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'),
    'hex'
  );
  if p_signature is null or p_signature <> v_expected_signature then
    return jsonb_build_object('ok', false, 'code', 'INVALID_SERVER_SIGNATURE');
  end if;

  select * into v_event
  from public.ai_usage_events
  where user_id = v_user_id and idempotency_key = p_idempotency_key
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'EVENT_NOT_FOUND');
  end if;
  if v_event.status <> 'reserved' then
    return jsonb_build_object('ok', true, 'duplicate', true, 'status', v_event.status);
  end if;

  if p_success then
    update public.ai_usage_events
    set status = 'succeeded',
        provider = left(coalesce(p_provider, ''), 80),
        model = left(coalesce(p_model, ''), 160),
        prompt_tokens = greatest(0, coalesce(p_prompt_tokens, 0)),
        completion_tokens = greatest(0, coalesce(p_completion_tokens, 0)),
        actual_neurons = greatest(0, coalesce(p_actual_neurons, 0)),
        cost_xof_est = greatest(0, coalesce(p_cost_xof_est, 0)),
        latency_ms = greatest(0, coalesce(p_latency_ms, 0)),
        error_code = null,
        completed_at = now()
    where id = v_event.id;
  else
    for v_allocation in
      select value from jsonb_array_elements(v_event.lot_allocations)
    loop
      v_lot_id := (v_allocation->>'lot_id')::uuid;
      v_amount := greatest(0, coalesce((v_allocation->>'amount')::integer, 0));
      if v_amount > 0 then
        update public.ai_credit_lots
        set remaining_credits = least(credits_total, remaining_credits + v_amount),
            status = 'active',
            expires_at = case when expires_at <= now() then now() + interval '1 day' else expires_at end
        where id = v_lot_id and user_id = v_user_id;

        insert into public.ai_credit_ledger (
          user_id, lot_id, delta, movement_type, action, reference_id, idempotency_key, note
        ) values (
          v_user_id, v_lot_id, v_amount, 'refund', v_event.action, v_event.id::text,
          p_idempotency_key || ':refund:' || v_lot_id::text,
          'Remboursement automatique après échec IA'
        ) on conflict (idempotency_key) do nothing;
      end if;
    end loop;

    update public.ai_usage_events
    set status = 'refunded',
        provider = left(coalesce(p_provider, ''), 80),
        model = left(coalesce(p_model, ''), 160),
        prompt_tokens = greatest(0, coalesce(p_prompt_tokens, 0)),
        completion_tokens = greatest(0, coalesce(p_completion_tokens, 0)),
        actual_neurons = greatest(0, coalesce(p_actual_neurons, 0)),
        cost_xof_est = greatest(0, coalesce(p_cost_xof_est, 0)),
        latency_ms = greatest(0, coalesce(p_latency_ms, 0)),
        error_code = left(coalesce(p_error_code, 'AI_FAILED'), 120),
        completed_at = now()
    where id = v_event.id;
  end if;

  select coalesce(sum(remaining_credits), 0)::integer into v_balance
  from public.ai_credit_lots
  where user_id = v_user_id and status = 'active' and expires_at > now();

  return jsonb_build_object('ok', true, 'status', case when p_success then 'succeeded' else 'refunded' end, 'balance', v_balance);
end;
$$;

revoke all on function public.reserve_ai_operation(text, text) from public, anon;
grant execute on function public.reserve_ai_operation(text, text) to authenticated, service_role;
revoke all on function public.finalize_ai_operation(text, boolean, text, text, integer, integer, numeric, numeric, integer, text, text) from public, anon;
grant execute on function public.finalize_ai_operation(text, boolean, text, text, integer, integer, numeric, numeric, integer, text, text) to authenticated, service_role;
