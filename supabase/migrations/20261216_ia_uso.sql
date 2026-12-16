-- MUTE · Uso de la IA (Gemini): cuenta cuántas veces por día la usa cada persona,
-- para poner un límite y que nadie gaste la cuota de todos.
-- Solo la usa el servidor (rutas /api/ia/*, con la clave secreta). Nadie la lee desde la app.
-- No toca ninguna tabla existente.

create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('letra', 'etiquetas')),
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_user_kind_time on public.ai_usage (user_id, kind, created_at desc);

-- RLS prendido y sin políticas: desde el navegador no se puede leer ni escribir.
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
