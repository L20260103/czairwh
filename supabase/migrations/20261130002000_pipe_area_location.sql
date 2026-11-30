-- 水管区是顶墙 F 和右墙 G 转角的一块空地，不是 2×3 货架。
-- 一个货位即可，编号就是「水管区」。已有这行时不再插入。
insert into public.storage_locations (code, zone, bay, col, level, sort, notes)
values ('水管区', '水管区', '水管区', null, 1, 3001, null)
on conflict (code) do nothing;
