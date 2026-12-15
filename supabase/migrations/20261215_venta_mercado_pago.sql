-- MUTE · Venta de beats, etapa 2b: cobrar con Mercado Pago (marketplace, Checkout Pro).
-- SOLO AGREGA tablas y funciones nuevas. No borra ni cambia datos existentes.
-- Se corre una sola vez en Supabase → SQL Editor.
--
-- Quién escribe acá: SOLO el servidor de MUTE (rutas /api en Vercel, con la clave secreta de Supabase).
-- Desde el navegador nadie puede crear órdenes, marcarlas pagas ni leer tokens de Mercado Pago.

-- 1) Cuenta de Mercado Pago conectada de cada productor (OAuth).
--    Los tokens se guardan CIFRADOS por el servidor (AES-256-GCM); la base nunca ve el token en limpio.
create table if not exists public.mp_sellers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  mp_user_id bigint not null,
  access_token_enc text not null,
  refresh_token_enc text not null,
  scope text,
  expires_at timestamptz not null,
  needs_reauth boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.mp_sellers enable row level security;
revoke all on public.mp_sellers from anon, authenticated;

-- 2) "state" de un solo uso para conectar Mercado Pago (protege contra que alguien
--    te enganche su cuenta). Dura 10 minutos y el servidor lo borra al usarlo.
create table if not exists public.mp_oauth_states (
  state text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  return_to text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table public.mp_oauth_states enable row level security;
revoke all on public.mp_oauth_states from anon, authenticated;

-- 3) Órdenes: una por productor (Mercado Pago cobra un pago por vendedor).
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'in_process', 'approved', 'rejected', 'cancelled', 'refunded')),
  total_ars integer not null check (total_ars > 0),
  fee_ars integer not null default 0 check (fee_ars >= 0 and fee_ars < total_ars),
  mp_preference_id text,
  mp_payment_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check (buyer_id <> seller_id)
);
create index if not exists orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index if not exists orders_seller_idx on public.orders (seller_id, created_at desc);
alter table public.orders enable row level security;

-- Lo que se compró en cada orden (con título y precio "congelados" al momento de pagar).
create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  track_id uuid references public.tracks(id) on delete set null,
  format text not null check (format in ('mp3', 'wav')),
  title text not null,
  price_ars integer not null check (price_ars > 0)
);
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_track_idx on public.order_items (track_id);
alter table public.order_items enable row level security;

-- Comprador y vendedor ven sus órdenes. Nadie escribe desde el navegador.
create policy "ordenes: ver las mías" on public.orders for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()));
create policy "ordenes: ver lo comprado en las mías" on public.order_items for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and (o.buyer_id = (select auth.uid()) or o.seller_id = (select auth.uid()))
  ));
revoke all on public.orders, public.order_items from anon, authenticated;
grant select on public.orders, public.order_items to authenticated;

-- 4) Funciones de lectura que sí puede usar el navegador.

-- ¿Tengo Mercado Pago conectado? (sin tokens).
create or replace function public.my_mp_connection()
returns table (connected boolean, mp_user_id bigint, needs_reauth boolean, connected_at timestamptz)
language sql stable security definer set search_path = public as $$
  select true, s.mp_user_id, s.needs_reauth, s.created_at
  from public.mp_sellers s where s.user_id = (select auth.uid());
$$;
revoke all on function public.my_mp_connection() from public, anon;
grant execute on function public.my_mp_connection() to authenticated;

-- De estos productores, ¿cuáles pueden cobrar? (para el carrito; solo devuelve ids).
create or replace function public.sellers_can_charge(ids uuid[])
returns setof uuid
language sql stable security definer set search_path = public as $$
  select user_id from public.mp_sellers where user_id = any(ids) and not needs_reauth;
$$;
revoke all on function public.sellers_can_charge(uuid[]) from public, anon;
grant execute on function public.sellers_can_charge(uuid[]) to authenticated;
