-- Materials have one name in the app, stored in name_en.
-- Copy name_zh only where name_en is blank. Leave name_en that is already set.
-- name_zh stays on the table.

update public.materials
set name_en = name_zh
where char_length(btrim(name_en)) = 0
  and char_length(btrim(name_zh)) > 0;
