-- Execute no SQL Editor para atualizar um projeto que já existe.
alter table public.tickets add column if not exists department text;
update public.tickets set department = 'OUTRO' where department is null;
alter table public.tickets alter column department set default 'OUTRO';
alter table public.tickets alter column department set not null;
alter table public.tickets drop constraint if exists tickets_department_check;
alter table public.tickets add constraint tickets_department_check
  check (department in ('FATURAMENTO', 'FINANCEIRO', 'OFICINA', 'PEÇAS', 'AGENDAMENTO', 'CONSULTORES', 'OUTRO'));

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

-- Esta função é chamada somente pelo trigger de cadastro, não via RPC da API.
revoke all on function public.create_profile_for_user() from public, anon, authenticated;
-- Algumas instâncias têm um event trigger para ligar RLS automaticamente; ele não deve ser RPC público.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;
