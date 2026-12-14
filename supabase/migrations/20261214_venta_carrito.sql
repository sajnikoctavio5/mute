-- MUTE · Venta de beats, etapa 2a: carrito.
-- SOLO AGREGA una tabla nueva (cart_items) con sus reglas. No toca datos existentes.

create table if not exists public.cart_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  format text not null check (format in ('mp3', 'wav')),
  created_at timestamptz not null default now(),
  primary key (user_id, track_id, format)
);

create index if not exists cart_items_track_idx on public.cart_items (track_id);

alter table public.cart_items enable row level security;

-- Cada uno ve, agrega y saca solo lo de su propio carrito.
create policy "carrito: ver el mío" on public.cart_items for select to authenticated
  using (user_id = (select auth.uid()));
create policy "carrito: agregar al mío" on public.cart_items for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "carrito: sacar del mío" on public.cart_items for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.cart_items from anon;
grant select, insert, delete on public.cart_items to authenticated;

-- Reglas al agregar: el formato tiene que estar a la venta, no podés comprar lo tuyo
-- y el carrito tiene un máximo de 50 cosas.
create or replace function public.cart_items_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t record;
begin
  select user_id, price_mp3_ars, price_wav_ars into t from public.tracks where id = new.track_id;
  if not found then
    raise exception 'cart_invalid: el beat no existe';
  end if;
  if t.user_id = new.user_id then
    raise exception 'cart_own: no podés comprar tu propio beat';
  end if;
  if (new.format = 'mp3' and t.price_mp3_ars is null) or (new.format = 'wav' and t.price_wav_ars is null) then
    raise exception 'cart_invalid: ese formato no está a la venta';
  end if;
  if (select count(*) from public.cart_items where user_id = new.user_id) >= 50 then
    raise exception 'cart_full: el carrito tiene 50 cosas como máximo';
  end if;
  return new;
end $$;

drop trigger if exists cart_items_check on public.cart_items;
create trigger cart_items_check before insert on public.cart_items
  for each row execute function public.cart_items_check();
