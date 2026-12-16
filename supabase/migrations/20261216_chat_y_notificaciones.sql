-- Chat uno a uno + notificaciones nuevas (venta y "grabó sobre tu beat").
-- Solo AGREGA cosas: dos tablas nuevas, un tipo nuevo de aviso y triggers. No borra ni cambia datos.
-- Correrlo entero en Supabase → SQL Editor. Se puede correr dos veces sin romper nada.

/* =====================================================================
   1) Notificaciones: tipos nuevos
   - sale:   te compraron un beat (cuando el pago queda aprobado)
   - credit: alguien te puso en los créditos de su tema (por ejemplo, grabó sobre tu beat)
   ===================================================================== */

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in ('like','comment','reply','follow','rating','post_reply','sale','credit'));

-- Detalle corto del aviso (el rol del crédito: "voz", "produccion"…). Opcional.
alter table public.notifications add column if not exists detail text;
alter table public.notifications drop constraint if exists notifications_detail_len;
alter table public.notifications
  add constraint notifications_detail_len check (detail is null or char_length(detail) <= 40);

create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);

-- Venta: cuando una orden pasa a aprobada, le avisa al vendedor.
create or replace function public.notify_sale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare first_track uuid;
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    select track_id into first_track from public.order_items where order_id = new.id order by id limit 1;
    insert into public.notifications (user_id, actor_id, type, track_id)
    values (new.seller_id, new.buyer_id, 'sale', first_track);
  end if;
  return null;
end $$;

drop trigger if exists notify_orders_sale on public.orders;
create trigger notify_orders_sale
  after update of status on public.orders
  for each row execute function public.notify_sale();

-- Créditos: si subís un tema y ponés a alguien con @usuario en los créditos, le llega un aviso
-- (solo la primera vez que aparece, y no si el tema es privado).
create or replace function public.notify_credits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb;
  target uuid;
  old_names text[] := '{}';
begin
  if coalesce(new.is_private, false) then
    return null;
  end if;
  if tg_op = 'UPDATE' and not coalesce(old.is_private, false) then
    select coalesce(array_agg(lower(e->>'username')), '{}') into old_names
    from jsonb_array_elements(coalesce(old.credits, '[]'::jsonb)) e
    where e->>'username' is not null;
  end if;
  for c in select value from jsonb_array_elements(coalesce(new.credits, '[]'::jsonb)) loop
    continue when c->>'username' is null or lower(c->>'username') = any(old_names);
    select id into target from public.profiles where username = lower(c->>'username');
    if target is not null and target <> new.user_id then
      insert into public.notifications (user_id, actor_id, type, track_id, detail)
      values (target, new.user_id, 'credit', new.id, left(c->>'role', 40));
    end if;
  end loop;
  return null;
end $$;

drop trigger if exists notify_tracks_credits on public.tracks;
create trigger notify_tracks_credits
  after insert or update of credits, is_private on public.tracks
  for each row execute function public.notify_credits();


/* =====================================================================
   2) Chat uno a uno
   conversations: una por par de personas (user_a < user_b).
   messages: texto y/o un tema compartido. recipient_id lo completa la base.
   ===================================================================== */

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  last_message_preview text,
  last_sender_id uuid references public.profiles(id) on delete set null,
  constraint conversations_order check (user_a < user_b),
  constraint conversations_pair unique (user_a, user_b)
);

create index if not exists conversations_a_idx on public.conversations (user_a, last_message_at desc);
create index if not exists conversations_b_idx on public.conversations (user_b, last_message_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text,
  track_id uuid references public.tracks(id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint messages_body_len check (body is null or char_length(body) between 1 and 1000),
  constraint messages_not_empty check (body is not null or track_id is not null)
);

create index if not exists messages_conv_idx on public.messages (conversation_id, created_at desc);
create index if not exists messages_unread_idx on public.messages (recipient_id) where read_at is null;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Leer: solo las dos personas de la conversación.
drop policy if exists "ver mis conversaciones" on public.conversations;
create policy "ver mis conversaciones" on public.conversations
  for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));

drop policy if exists "ver mis mensajes" on public.messages;
create policy "ver mis mensajes" on public.messages
  for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));

-- Mandar: solo como vos, en una conversación tuya y si la otra persona no te bloqueó.
-- (recipient_id lo pisa el trigger de abajo, no se puede inventar.)
drop policy if exists "mandar mensajes" on public.messages;
create policy "mandar mensajes" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)
    )
  );

-- Marcar como leído: solo quien lo recibe, y solo la columna read_at (permiso por columna).
drop policy if exists "marcar leidos" on public.messages;
create policy "marcar leidos" on public.messages
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

-- Borrar: cada uno sus propios mensajes ("anular envío").
drop policy if exists "borrar mis mensajes" on public.messages;
create policy "borrar mis mensajes" on public.messages
  for delete to authenticated
  using (sender_id = (select auth.uid()));

revoke all on public.conversations from anon, authenticated;
grant select on public.conversations to authenticated;
revoke all on public.messages from anon, authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;

-- Antes de guardar un mensaje: completa el destinatario, frena bloqueos y spam (20 por minuto).
create or replace function public.before_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare c record; n int;
begin
  select user_a, user_b into c from public.conversations where id = new.conversation_id;
  if not found then raise exception 'chat_invalido: la conversación no existe'; end if;
  new.recipient_id := case when new.sender_id = c.user_a then c.user_b else c.user_a end;
  new.created_at := now();
  new.read_at := null;
  if exists (
    select 1 from public.blocks
    where (blocker_id = new.recipient_id and blocked_id = new.sender_id)
       or (blocker_id = new.sender_id and blocked_id = new.recipient_id)
  ) then
    raise exception 'chat_bloqueado: no podés mandarle mensajes a esta persona';
  end if;
  select count(*) into n from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 minute';
  if n >= 20 then raise exception 'rate_limit: Vas muy rápido, esperá un ratito.'; end if;
  return new;
end $$;

drop trigger if exists messages_before_insert on public.messages;
create trigger messages_before_insert
  before insert on public.messages
  for each row execute function public.before_message();

-- Después de guardar: actualiza la vista previa de la bandeja.
create or replace function public.after_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set last_message_at = new.created_at,
      last_sender_id = new.sender_id,
      last_message_preview = case
        when new.body is not null then left(new.body, 120)
        else 'Compartió un tema'
      end
  where id = new.conversation_id;
  return null;
end $$;

drop trigger if exists messages_after_insert on public.messages;
create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.after_message();

-- Abrir (o crear) la conversación con alguien. Devuelve su id.
create or replace function public.start_conversation(other uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  a uuid; b uuid; cid uuid;
begin
  if me is null then raise exception 'chat_invalido: necesitás una cuenta'; end if;
  if other is null or other = me then raise exception 'chat_invalido: no podés escribirte a vos mismo'; end if;
  if not exists (select 1 from public.profiles where id = other) then raise exception 'chat_invalido: esa cuenta no existe'; end if;
  if exists (
    select 1 from public.blocks
    where (blocker_id = other and blocked_id = me) or (blocker_id = me and blocked_id = other)
  ) then
    raise exception 'chat_bloqueado: no podés mandarle mensajes a esta persona';
  end if;
  a := least(me, other); b := greatest(me, other);
  select id into cid from public.conversations where user_a = a and user_b = b;
  if cid is null then
    insert into public.conversations (user_a, user_b) values (a, b)
    on conflict (user_a, user_b) do nothing
    returning id into cid;
    if cid is null then select id into cid from public.conversations where user_a = a and user_b = b; end if;
  end if;
  return cid;
end $$;

revoke all on function public.start_conversation(uuid) from public, anon;
grant execute on function public.start_conversation(uuid) to authenticated;

-- Marcar leída toda una conversación de una (lo que te mandaron a vos).
create or replace function public.mark_conversation_read(conv uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.messages set read_at = now()
  where conversation_id = conv and recipient_id = (select auth.uid()) and read_at is null;
$$;

revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;


/* =====================================================================
   3) Tiempo real (Supabase Realtime). Respeta RLS: cada uno recibe solo lo suyo.
   ===================================================================== */

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'conversations') then
    alter publication supabase_realtime add table public.conversations;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
