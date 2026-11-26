-- Execute uma única vez no SQL Editor do projeto Supabase.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'requester' check (role in ('requester', 'technician', 'admin')),
  must_change_password boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists must_change_password boolean not null default false;

create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  requester_name text not null default '',
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 3 and 10000),
  department text not null default 'OUTRO' check (department in ('FATURAMENTO', 'FINANCEIRO', 'OFICINA', 'PEÇAS', 'AGENDAMENTO', 'CONSULTORES', 'OUTRO')),
  category text not null default 'it' check (category in ('it', 'systems', 'access', 'equipment', 'network', 'other')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Adiciona departamento a bancos já existentes e mantém tickets antigos como não informados.
alter table public.tickets add column if not exists department text;
update public.tickets set department = 'OUTRO' where department is null;
alter table public.tickets alter column department set default 'OUTRO';
alter table public.tickets alter column department set not null;
alter table public.tickets drop constraint if exists tickets_department_check;
alter table public.tickets add constraint tickets_department_check
  check (department in ('FATURAMENTO', 'FINANCEIRO', 'OFICINA', 'PEÇAS', 'AGENDAMENTO', 'CONSULTORES', 'OUTRO'));

-- Atualiza a restrição caso a tabela já tenha sido criada numa versão anterior.
alter table public.tickets drop constraint if exists tickets_status_check;
alter table public.tickets add constraint tickets_status_check
  check (status in ('open', 'in_progress', 'resolved', 'closed', 'cancelled'));

create or replace function public.set_urgent_priority_for_department()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.department in ('OFICINA', 'FATURAMENTO') then new.priority := 'urgent'; end if;
  elsif new.department is distinct from old.department then
    if new.department in ('OFICINA', 'FATURAMENTO') then new.priority := 'urgent'; end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tickets_department_urgent_priority on public.tickets;
create trigger tickets_department_urgent_priority
  before insert or update of department on public.tickets
  for each row execute function public.set_urgent_priority_for_department();

create table if not exists public.ticket_comments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '',
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index if not exists tickets_user_created_idx on public.tickets (user_id, created_at desc);
create index if not exists tickets_status_created_idx on public.tickets (status, created_at desc);
create index if not exists comments_ticket_created_idx on public.ticket_comments (ticket_id, created_at);

create or replace function public.create_profile_for_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.create_profile_for_user() from public, anon, authenticated;
-- Algumas instâncias têm um event trigger para ligar RLS automaticamente; ele não deve ser RPC público.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.create_profile_for_user();

create or replace function public.complete_forced_password_change()
returns boolean language plpgsql security definer set search_path = '' as $$
declare rows_changed integer;
begin
  update public.profiles
  set must_change_password = false
  where id = (select auth.uid());
  get diagnostics rows_changed = row_count;
  return rows_changed = 1;
end;
$$;
revoke all on function public.complete_forced_password_change() from public;
grant execute on function public.complete_forced_password_change() to authenticated;

alter table public.profiles enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_comments enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "Users can read their own tickets and staff can read all" on public.tickets;
create policy "Users can read their own tickets and staff can read all" on public.tickets
  for select to authenticated using (
    user_id = (select auth.uid()) or exists (
      select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'technician')
    )
  );

drop policy if exists "Users can create their own tickets" on public.tickets;
create policy "Users can create their own tickets" on public.tickets
  for insert to authenticated with check (user_id = (select auth.uid()) and status = 'open');

drop policy if exists "Staff can update tickets" on public.tickets;
create policy "Staff can update tickets" on public.tickets
  for update to authenticated using (
    exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'technician'))
  ) with check (
    exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'technician'))
  );

drop policy if exists "Ticket participants can read comments" on public.ticket_comments;
create policy "Ticket participants can read comments" on public.ticket_comments
  for select to authenticated using (exists (
    select 1 from public.tickets t where t.id = ticket_id
  ));

drop policy if exists "Ticket participants can add comments" on public.ticket_comments;
create policy "Ticket participants can add comments" on public.ticket_comments
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (select 1 from public.tickets t where t.id = ticket_id)
  );

grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update on public.tickets to authenticated;
grant select, insert on public.ticket_comments to authenticated;
