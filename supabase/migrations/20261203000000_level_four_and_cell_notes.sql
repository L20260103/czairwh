-- G, H, and M gain a fourth level. Existing codes are left as they are.
-- K1-2 and K2-2 stay separate codes. Their shared note is the black-pipe slot.
-- L1-1 keeps the non-stock electrical note.

insert into public.storage_locations (code, zone, bay, col, level, sort, notes)
values
  ('G1-4', 'Right Wall Racking', 'G', 1, 4, 714, null),
  ('G2-4', 'Right Wall Racking', 'G', 2, 4, 724, null),
  ('H1-4', 'Right Wall Racking', 'H', 1, 4, 814, null),
  ('H2-4', 'Right Wall Racking', 'H', 2, 4, 824, null),
  ('M1-4', 'Right Wall Racking', 'M', 1, 4, 1314, null),
  ('M2-4', 'Right Wall Racking', 'M', 2, 4, 1324, null)
on conflict (code) do nothing;

update public.storage_locations
set notes = '3 rolls, not in stock'
where code in ('K1-2', 'K2-2');

update public.storage_locations
set notes = 'Profix electrical materials · not in stock'
where code = 'L1-1';
