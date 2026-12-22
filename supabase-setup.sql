-- Execute uma vez no SQL Editor do Supabase.
-- Desative o cadastro público em Authentication > Settings antes de criar o usuário admin.

create table if not exists public.store_settings (
  id integer primary key check (id = 1),
  ingredients jsonb not null
);

insert into public.store_settings (id, ingredients)
values (
  1,
  jsonb_build_object(
    'addOns', array['Granola', 'Jujuba', 'Gotas de chocolate', 'Disquete', 'Farinha láctea', 'Marshmallows', 'Leite em pó', 'Canudinho', 'Amendoim', 'Ovomaltine', 'Paçoca', 'Bis', 'Chocoball', 'Sucrilhos', 'Flocos de arroz'],
    'toppings', array['Leite condensado', 'Morango', 'Chocolate'],
    'fruits', array['Banana'],
    'flavors', array[]::text[],
    'creamFlavors', array['Ninho', 'Ninho com Nutella', 'Morango', 'Chocotella'],
    'bottleFlavors', array['Creme de maracujá', 'Creme de morango', 'Leite em pó', 'Paçoca']
  )
)
on conflict (id) do nothing;

alter table public.store_settings enable row level security;
revoke all on table public.store_settings from anon, authenticated;
grant select on table public.store_settings to anon, authenticated;
grant update on table public.store_settings to authenticated;

drop policy if exists "Public can read store ingredients" on public.store_settings;
create policy "Public can read store ingredients"
  on public.store_settings for select to anon, authenticated
  using (true);

drop policy if exists "Signed-in admin can update store ingredients" on public.store_settings;
create policy "Signed-in admin can update store ingredients"
  on public.store_settings for update to authenticated
  using (true) with check (true);
