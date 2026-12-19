-- Migration additive V2.0 — Alignement sur l'audit validé
-- NE SUPPRIME aucune table, colonne ou donnée existante de 001_initial_schema.sql.

-- 1. Colonnes de cycle de vie distinctes sur subscriptions
--    access_grace_end : 7 jours de grâce d'accès en cas de retard de paiement
--    credits_retention_end : 30 jours de conservation des crédits inclus après annulation
alter table public.subscriptions
  add column if not exists access_grace_end timestamptz,
  add column if not exists credits_retention_end timestamptz,
  add column if not exists cancelled_at timestamptz;

-- Mise à jour non destructive de la contrainte de statut
alter table public.subscriptions drop constraint if exists subscriptions_status_check;
alter table public.subscriptions
  add constraint subscriptions_status_check
  check (status in ('active', 'grace_period', 'cancelled', 'read_only', 'expired'));

-- 2. Table des lots de crédits achetés (validité stricte 12 mois, ordre FEFO)
create table if not exists public.credit_lots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  credit_type text not null check (credit_type in ('text', 'image')),
  initial_amount integer not null check (initial_amount > 0),
  remaining_amount integer not null check (remaining_amount >= 0 and remaining_amount <= initial_amount),
  source_event_id text,
  label text not null default 'Pack de crédits',
  purchased_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '12 months'),
  status text not null default 'active' check (status in ('active', 'exhausted', 'expired'))
);
create index if not exists idx_credit_lots_fefo
  on public.credit_lots(user_id, credit_type, expires_at asc)
  where remaining_amount > 0 and status = 'active';

alter table public.credit_lots enable row level security;
drop policy if exists "credit_lots_select_own" on public.credit_lots;
create policy "credit_lots_select_own"
  on public.credit_lots for select to authenticated
  using (auth.uid() = user_id);

-- 3. Liaison optionnelle lot_id et nouveaux types de mouvement dans credit_ledger
alter table public.credit_ledger
  add column if not exists lot_id uuid references public.credit_lots(id) on delete set null;

alter table public.credit_ledger drop constraint if exists credit_ledger_movement_type_check;
alter table public.credit_ledger
  add constraint credit_ledger_movement_type_check
  check (movement_type in (
    'grant_sub',
    'grant_pack',
    'reserve',
    'refund',
    'rollover_cap_expiry',
    'pack_expiry',
    'subscription_post_cancel_expiry',
    'refund_adjustment',
    'admin_adjust'
  ));

-- 4. Déduplication alignée sur x-pulse-delivery-id (Chariow Pulses)
alter table public.payment_events
  add column if not exists external_delivery_id text;
create unique index if not exists idx_payment_events_delivery
  on public.payment_events(provider, external_delivery_id)
  where external_delivery_id is not null;

-- 5. Triple plafond budgétaire IA + interrupteur IA image désactivé par défaut
insert into public.system_config (key, value) values
  ('monthly_ai_budget_micro_usd', '15000000'::jsonb),   -- 15 USD / mois max initial
  ('monthly_alert_thresholds', '[50, 80, 100]'::jsonb),
  ('image_ai_enabled', 'false'::jsonb),
  ('active_ai_provider', '"gemini"'::jsonb)
on conflict (key) do nothing;

-- 6. RPC corrigée : renouvellement avec plafond TOTAL ABSOLU
--    Standard : LEAST(solde_actuel + 100, 200)
--    Premium  : LEAST(solde_actuel + 250, 500)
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
  v_new_balance integer;
  v_clipped integer := 0;
begin
  select * into v_plan from public.plans where code = p_plan_code;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;

  insert into public.payment_events (provider, external_event_id, external_delivery_id, user_id, event_type, amount_xof, status, processed_at)
  values (p_provider, p_external_event_id, p_external_event_id, p_user_id, 'successful_sale', v_plan.price_xof, 'processed', now())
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

  -- Formule corrigée V2 : plafond TOTAL après ajout
  v_new_balance := least(v_wallet.subscription_balance + v_plan.monthly_text_credits, v_plan.text_rollover_cap);
  v_clipped := greatest(0, (v_wallet.subscription_balance + v_plan.monthly_text_credits) - v_plan.text_rollover_cap);

  update public.credit_wallets
  set subscription_balance = v_new_balance,
      updated_at = now()
  where id = v_wallet.id;

  if v_clipped > 0 then
    insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, note)
    values (p_user_id, 'text', 'subscription', -v_clipped, 'rollover_cap_expiry', 'settled', p_external_event_id || ':clip', 'Écrêtement au plafond total ' || v_plan.text_rollover_cap);
  end if;

  insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, note)
  values (p_user_id, 'text', 'subscription', v_plan.monthly_text_credits, 'grant_sub', 'settled', p_external_event_id || ':grant', 'Allocation mensuelle ' || v_plan.name);

  -- Marquer les anciens abonnements actifs expirés/remplacés puis créer la nouvelle période
  update public.subscriptions
  set status = 'expired', updated_at = now()
  where user_id = p_user_id and status in ('active', 'grace_period', 'cancelled', 'read_only');

  insert into public.subscriptions (
    user_id, plan_code, status,
    current_period_start, current_period_end,
    access_grace_end, credits_retention_end,
    payment_provider
  ) values (
    p_user_id, v_plan.code, 'active',
    now(), now() + interval '30 days',
    now() + interval '37 days',   -- 7 jours de grâce d'accès
    now() + interval '60 days',   -- 30 jours après fin de période
    p_provider
  );

  update public.profiles set storage_quota_bytes = v_plan.storage_quota_bytes, updated_at = now()
  where id = p_user_id;

  return jsonb_build_object(
    'duplicate', false,
    'new_sub_balance', v_new_balance,
    'clipped', v_clipped,
    'cap', v_plan.text_rollover_cap
  );
end;
$$;
revoke execute on function public.apply_subscription_renewal(uuid, text, text, text) from public, anon, authenticated;

-- 7. RPC d'achat de pack (lot valable exactement 12 mois)
create or replace function public.apply_pack_purchase(
  p_user_id uuid,
  p_credit_type text,
  p_amount integer,
  p_price_xof integer,
  p_label text,
  p_provider text,
  p_external_event_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot_id uuid;
begin
  if p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  insert into public.payment_events (provider, external_event_id, external_delivery_id, user_id, event_type, amount_xof, status, processed_at)
  values (p_provider, p_external_event_id, p_external_event_id, p_user_id, 'successful_sale', p_price_xof, 'processed', now())
  on conflict (provider, external_event_id) do nothing;

  if not found then
    return jsonb_build_object('duplicate', true);
  end if;

  insert into public.credit_wallets (user_id, credit_type, subscription_balance, purchased_balance)
  values (p_user_id, p_credit_type, 0, 0)
  on conflict (user_id, credit_type) do nothing;

  insert into public.credit_lots (user_id, credit_type, initial_amount, remaining_amount, source_event_id, label, purchased_at, expires_at, status)
  values (p_user_id, p_credit_type, p_amount, p_amount, p_external_event_id, p_label, now(), now() + interval '12 months', 'active')
  returning id into v_lot_id;

  update public.credit_wallets
  set purchased_balance = purchased_balance + p_amount,
      updated_at = now()
  where user_id = p_user_id and credit_type = p_credit_type;

  insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, lot_id, note)
  values (p_user_id, p_credit_type, 'purchased', p_amount, 'grant_pack', 'settled', p_external_event_id || ':pack', v_lot_id, p_label || ' (valable 12 mois)');

  return jsonb_build_object('duplicate', false, 'lot_id', v_lot_id, 'expires_at', now() + interval '12 months');
end;
$$;
revoke execute on function public.apply_pack_purchase(uuid, text, integer, integer, text, text, text) from public, anon, authenticated;

-- 8. RPC de réservation FEFO (abonnement d'abord si non gelé, puis lots par expires_at ASC)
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
  v_sub_status text;
  v_sub_usable integer := 0;
  v_from_sub integer := 0;
  v_needed integer;
  v_lot record;
  v_take integer;
  v_lot_allocations jsonb := '[]'::jsonb;
begin
  if p_cost <= 0 then raise exception 'Cost must be positive'; end if;

  if exists (select 1 from public.credit_ledger where idempotency_key like p_idempotency_key || ':%') then
    return jsonb_build_object('duplicate', true);
  end if;

  select * into v_wallet
  from public.credit_wallets
  where user_id = p_user_id and credit_type = p_credit_type
  for update;

  if not found then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  -- Vérifier si les crédits d'abonnement sont gelés (annulation volontaire ou lecture seule)
  select status into v_sub_status
  from public.subscriptions
  where user_id = p_user_id
  order by current_period_end desc
  limit 1;

  if p_credit_type = 'text' and v_sub_status in ('active', 'grace_period') then
    v_sub_usable := v_wallet.subscription_balance;
  end if;

  -- Calculer le total disponible dans les lots achetés non expirés
  if v_sub_usable + coalesce((
    select sum(remaining_amount)
    from public.credit_lots
    where user_id = p_user_id and credit_type = p_credit_type and status = 'active' and expires_at > now()
  ), 0) < p_cost then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  v_from_sub := least(v_sub_usable, p_cost);
  v_needed := p_cost - v_from_sub;

  if v_from_sub > 0 then
    update public.credit_wallets
    set subscription_balance = subscription_balance - v_from_sub,
        updated_at = now()
    where id = v_wallet.id;

    insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, module, action, note)
    values (p_user_id, p_credit_type, 'subscription', -v_from_sub, 'reserve', 'reserved', p_idempotency_key || ':sub', p_module, p_action, 'Débit abonnement');
  end if;

  -- Débit FEFO des lots achetés non expirés
  if v_needed > 0 then
    for v_lot in
      select id, remaining_amount
      from public.credit_lots
      where user_id = p_user_id and credit_type = p_credit_type and status = 'active' and remaining_amount > 0 and expires_at > now()
      order by expires_at asc
      for update
    loop
      exit when v_needed <= 0;
      v_take := least(v_lot.remaining_amount, v_needed);

      update public.credit_lots
      set remaining_amount = remaining_amount - v_take,
          status = case when remaining_amount - v_take = 0 then 'exhausted' else 'active' end
      where id = v_lot.id;

      update public.credit_wallets
      set purchased_balance = greatest(0, purchased_balance - v_take),
          updated_at = now()
      where id = v_wallet.id;

      insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, lot_id, module, action, note)
      values (p_user_id, p_credit_type, 'purchased', -v_take, 'reserve', 'reserved', p_idempotency_key || ':lot:' || v_lot.id::text, v_lot.id, p_module, p_action, 'Débit lot acheté (FEFO)');

      v_lot_allocations := v_lot_allocations || jsonb_build_object('lot_id', v_lot.id, 'amount', v_take);
      v_needed := v_needed - v_take;
    end loop;
  end if;

  return jsonb_build_object(
    'duplicate', false,
    'from_subscription', v_from_sub,
    'lot_allocations', v_lot_allocations
  );
end;
$$;
revoke execute on function public.reserve_credits(uuid, text, integer, text, text, text) from public, anon, authenticated;

-- 9. Job quotidien d'expiration (lots > 12 mois + crédits abo > 30 jours post-résiliation)
create or replace function public.expire_due_credits()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot record;
  v_sub record;
  v_expired_lots integer := 0;
  v_expired_subs integer := 0;
begin
  for v_lot in
    select id, user_id, credit_type, remaining_amount
    from public.credit_lots
    where status = 'active' and remaining_amount > 0 and expires_at <= now()
    for update
  loop
    update public.credit_lots set remaining_amount = 0, status = 'expired' where id = v_lot.id;
    update public.credit_wallets
    set purchased_balance = greatest(0, purchased_balance - v_lot.remaining_amount),
        updated_at = now()
    where user_id = v_lot.user_id and credit_type = v_lot.credit_type;

    insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, lot_id, note)
    values (v_lot.user_id, v_lot.credit_type, 'purchased', -v_lot.remaining_amount, 'pack_expiry', 'settled', 'expiry:lot:' || v_lot.id::text, v_lot.id, 'Expiration lot 12 mois')
    on conflict (idempotency_key) do nothing;
    v_expired_lots := v_expired_lots + 1;
  end loop;

  for v_sub in
    select s.id, s.user_id, w.id as wallet_id, w.subscription_balance
    from public.subscriptions s
    join public.credit_wallets w on w.user_id = s.user_id and w.credit_type = 'text'
    where s.status in ('cancelled', 'read_only')
      and s.credits_retention_end is not null
      and s.credits_retention_end <= now()
      and w.subscription_balance > 0
    for update of w
  loop
    update public.credit_wallets set subscription_balance = 0, updated_at = now() where id = v_sub.wallet_id;
    update public.subscriptions set status = 'expired', updated_at = now() where id = v_sub.id;
    insert into public.credit_ledger (user_id, credit_type, bucket, delta, movement_type, status, idempotency_key, note)
    values (v_sub.user_id, 'text', 'subscription', -v_sub.subscription_balance, 'subscription_post_cancel_expiry', 'settled', 'expiry:sub:' || v_sub.id::text, 'Expiration crédits inclus (30 jours dépassés)')
    on conflict (idempotency_key) do nothing;
    v_expired_subs := v_expired_subs + 1;
  end loop;

  return jsonb_build_object('expired_lots', v_expired_lots, 'expired_subs', v_expired_subs);
end;
$$;
revoke execute on function public.expire_due_credits() from public, anon, authenticated;
