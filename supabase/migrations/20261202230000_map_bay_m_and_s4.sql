-- Bay M matches G: two columns, three levels, on the right wall under Pipe Area.
-- S4 matches S1: three levels and no column, immediately left of S1.
-- Existing codes are not renamed.

insert into public.storage_locations (code, zone, bay, col, level, sort, notes)
values
  ('M1-1', 'Right Wall Racking', 'M', 1, 1, 1311, null),
  ('M1-2', 'Right Wall Racking', 'M', 1, 2, 1312, null),
  ('M1-3', 'Right Wall Racking', 'M', 1, 3, 1313, null),
  ('M2-1', 'Right Wall Racking', 'M', 2, 1, 1321, null),
  ('M2-2', 'Right Wall Racking', 'M', 2, 2, 1322, null),
  ('M2-3', 'Right Wall Racking', 'M', 2, 3, 1323, null),
  ('S4-1', 'Small Racking', 'S4', null, 1, 2031, null),
  ('S4-2', 'Small Racking', 'S4', null, 2, 2032, null),
  ('S4-3', 'Small Racking', 'S4', null, 3, 2033, null)
on conflict (code) do nothing;
