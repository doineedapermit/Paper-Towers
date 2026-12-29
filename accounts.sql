-- Run once in Supabase: project paper-towers > SQL Editor > paste all > Run. Safe to run again.
-- Saves the best results of the three players, so they show on every device.
create table if not exists public.pt_players (
  name text primary key check (name in ('Ivan', 'Alex', 'Nikolai')),
  bests jsonb not null default '{}'
);
insert into public.pt_players (name) values ('Ivan'), ('Alex'), ('Nikolai') on conflict do nothing;

-- The game can read results. It can only write through pt_save, which never makes a result worse.
alter table public.pt_players enable row level security;
revoke all on public.pt_players from anon, authenticated;
grant select on public.pt_players to anon;
drop policy if exists "anyone can read" on public.pt_players;
create policy "anyone can read" on public.pt_players for select to anon using (true);

create or replace function public.pt_save(who text, runs jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare mine jsonb; k text; v jsonb; o jsonb; r jsonb; f text; a numeric; b numeric;
begin
  if jsonb_typeof(runs) is distinct from 'object' or length(runs::text) > 200000 then raise exception 'bad results'; end if;
  select bests into mine from public.pt_players where name = who for update;
  if not found then raise exception 'no such player'; end if;
  for k, v in select * from jsonb_each(runs) loop
    continue when k !~ '^[a-z0-9]{1,20}\.(campaign|endless|speed|chest|iron)\.(regular|veteran|brutal)(\.co)?$' or jsonb_typeof(v) <> 'object';
    o := coalesce(mine -> k, '{}'); r := o;
    foreach f in array array['wave', 'medals', 'time'] loop
      continue when jsonb_typeof(v -> f) is distinct from 'number';
      a := (v ->> f)::numeric; b := (o ->> f)::numeric;
      continue when a < 0 or a > case f when 'wave' then 9999 when 'medals' then 3 else 999999 end;
      if b is null or (f = 'time' and a < b) or (f <> 'time' and a > b) then r := r || jsonb_build_object(f, a); end if;
    end loop;
    if r <> '{}' then mine := mine || jsonb_build_object(k, r); end if;
  end loop;
  if (select count(*) from jsonb_object_keys(mine)) > 3000 then raise exception 'too many results'; end if;
  update public.pt_players set bests = mine where name = who;
  return mine;
end $$;
revoke all on function public.pt_save(text, jsonb) from public;
grant execute on function public.pt_save(text, jsonb) to anon;
notify pgrst, 'reload schema';
