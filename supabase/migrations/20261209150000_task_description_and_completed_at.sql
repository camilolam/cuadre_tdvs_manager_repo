-- Descripción de la tarea (obligatoria en tareas nuevas) y fecha fin real
alter table public.tasks add column description text not null default '';
alter table public.tasks add column completed_at date;

-- Tareas ya finalizadas: se toma como fecha fin real el día de su última modificación (hora de Colombia)
alter table public.tasks disable trigger tasks_touch;
update public.tasks set completed_at = (updated_at at time zone 'America/Bogota')::date where status = 'finalizada';
alter table public.tasks enable trigger tasks_touch;

create or replace function public.tasks_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'America/Bogota')::date;
begin
  -- Descripción obligatoria al crear, y no se puede dejar vacía al editarla
  if length(trim(coalesce(new.description, ''))) = 0
     and (tg_op = 'INSERT' or new.description is distinct from old.description) then
    raise exception 'La descripción de la tarea es obligatoria.' using errcode = '23514';
  end if;

  -- Fecha fin real: se fija al pasar a finalizada; solo un administrador la puede corregir
  if new.status = 'finalizada' then
    if tg_op = 'INSERT' or old.status <> 'finalizada' then
      if new.completed_at is null or not public.is_admin() then new.completed_at := today; end if;
    elsif new.completed_at is distinct from old.completed_at and not public.is_admin() then
      new.completed_at := old.completed_at;
    end if;
    if new.completed_at is null then new.completed_at := today; end if;
  else
    new.completed_at := null;
  end if;
  return new;
end; $$;
revoke execute on function public.tasks_rules() from public, anon, authenticated;
create trigger tasks_rules before insert or update on public.tasks for each row execute function public.tasks_rules();
