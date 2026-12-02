-- Tools and equipment leave the warehouse without becoming stock.
-- The first row is the scissor lift Sam Sun took on 2 Dec 2026 at 16:19 Sydney.

create table if not exists public.tool_checkouts (
  id uuid primary key default gen_random_uuid(),
  tool_name text not null,
  employee_id uuid not null,
  checked_out_at timestamptz not null default now(),
  job text not null default '',
  returned_at timestamptz,
  note text not null default '',
  operator text not null,
  created_at timestamptz not null default now(),
  constraint tool_checkouts_employee_id_fkey
    foreign key (employee_id) references public.employees (id) on delete restrict,
  constraint tool_checkouts_tool_len check (char_length(btrim(tool_name)) between 1 and 80),
  constraint tool_checkouts_job_len check (char_length(job) <= 80),
  constraint tool_checkouts_note_len check (char_length(note) <= 500),
  constraint tool_checkouts_operator_len check (char_length(btrim(operator)) between 1 and 40),
  constraint tool_checkouts_return_after check (returned_at is null or returned_at >= checked_out_at)
);

comment on table public.tool_checkouts is
  'A tool or piece of equipment signed out to a person. Not a material, and not a stock movement.';

create index if not exists tool_checkouts_out_idx on public.tool_checkouts (checked_out_at desc) where returned_at is null;
create index if not exists tool_checkouts_employee_id_idx on public.tool_checkouts (employee_id);
create index if not exists tool_checkouts_checked_out_idx on public.tool_checkouts (checked_out_at desc);

alter table public.tool_checkouts enable row level security;

grant select, insert, update, delete on table public.tool_checkouts to anon, authenticated;

drop policy if exists tool_checkouts_select_open on public.tool_checkouts;
drop policy if exists tool_checkouts_insert_open on public.tool_checkouts;
drop policy if exists tool_checkouts_update_open on public.tool_checkouts;
drop policy if exists tool_checkouts_delete_open on public.tool_checkouts;

create policy tool_checkouts_select_open on public.tool_checkouts for select to anon, authenticated using (true);
create policy tool_checkouts_insert_open on public.tool_checkouts for insert to anon, authenticated with check (true);
create policy tool_checkouts_update_open on public.tool_checkouts for update to anon, authenticated using (true) with check (true);
create policy tool_checkouts_delete_open on public.tool_checkouts for delete to anon, authenticated using (true);

alter table public.tool_checkouts replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tool_checkouts'
  ) then
    alter publication supabase_realtime add table public.tool_checkouts;
  end if;
end $$;

insert into public.tool_checkouts (tool_name, employee_id, checked_out_at, job, returned_at, note, operator)
select
  'Scissor lift',
  employees.id,
  timestamptz '2026-12-02 16:19:00 Australia/Sydney',
  'JB16868',
  null,
  '',
  'Jack Li'
from public.employees
where employees.name = 'Sam Sun'
  and not exists (
    select 1
    from public.tool_checkouts existing
    where existing.employee_id = employees.id
      and existing.tool_name = 'Scissor lift'
      and existing.checked_out_at = timestamptz '2026-12-02 16:19:00 Australia/Sydney'
  );

update public.tool_checkouts
set job = 'JB16868'
where tool_name = 'Scissor lift'
  and checked_out_at = timestamptz '2026-12-02 16:19:00 Australia/Sydney'
  and job = '';
