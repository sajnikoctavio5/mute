-- Arreglo: la política de temas privados usaba is_admin(), que los visitantes sin cuenta (anon) no pueden ejecutar,
-- así que sin cuenta no se veía ningún tema. Se separa en dos políticas: sin cuenta, los públicos; con cuenta, igual que antes.
alter policy "temas visibles" on public.tracks to authenticated;

create policy "temas publicos sin cuenta" on public.tracks
  for select to anon
  using (not is_private);
