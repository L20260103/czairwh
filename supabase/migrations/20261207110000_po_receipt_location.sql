-- Adds po_receipts.location (where received goods are stored) and moves the 5 existing 'on shelf' notes out of slip_note into it. Does not change stock, materials, prices, map or movements. Original slip_note values backed up first.
alter table public.po_receipts add column if not exists location text;
create table if not exists public.po_receipts_slip_note_backup_20261207 as select id, po_number, slip_note, now() as backed_up_at from public.po_receipts where slip_note ilike '%on shelf%';
alter table public.po_receipts_slip_note_backup_20261207 enable row level security;
update public.po_receipts set location = 'L1-3/L2-3', slip_note = 'Ventech ready for pickup 23 Oct 2026 (ref 21516); Jack asked the same day to deliver to the office.' where id = 'db038e3f-b618-4ac3-bedc-64be1022261e' and location is null;
update public.po_receipts set location = 'L1-3/L2-3', slip_note = 'Location per Jack 2026-12-03; actual delivery date unknown' where id in ('c4d665cf-d50b-45d2-9aff-bcb25dbfc80d','e20cb44c-5dae-4053-afa2-9d1092d38ee2','6d11af83-2b25-4509-8db2-5107a5e3f921','89474dd6-9c2c-4b3b-8c87-6a49a1379c40') and location is null;
