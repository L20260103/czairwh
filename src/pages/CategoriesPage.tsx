import { useState } from "react";

import { CategoryDialog } from "@/components/CategoryDialog";
import { EmptyState, PageHeader } from "@/components/common";
import { StickyToolbar } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { BilingualName } from "@/components/BilingualName";
import { categoriesInTreeOrder } from "@/lib/inventory/catalog";
import type { Category } from "@/lib/inventory/types";
import { useInventory } from "@/store/InventoryProvider";

/** 类别（#/categories）。名称中英双语，可以有上级。 */
export function CategoriesPage() {
  const { state } = useInventory();
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const rows = categoriesInTreeOrder(state.categories);

  return (
    <div>
      <PageHeader title="Categories">
        Every material needs a category. Enter a Chinese name, an English name, or both. The list shows the English name when one is set. A category can have a parent. Categories are not built into the app.
      </PageHeader>
      <StickyToolbar>
        <Button className="h-11 px-4" onClick={() => setEditing("new")}>
          Add category
        </Button>
      </StickyToolbar>
      {rows.length === 0 ? (
        <EmptyState title="No categories yet">Add a top-level category first, then add children if you need them. An empty warehouse does not come with categories.</EmptyState>
      ) : (
        <ul className="grid gap-2">
          {rows.map(({ category, depth }) => (
            <li key={category.id} className="rounded-xl bg-white p-4 ring-1 ring-foreground/10" style={{ marginLeft: depth * 16 }}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="min-w-0 font-semibold">
                    <BilingualName nameZh={category.nameZh} nameEn={category.nameEn} />
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Sort {category.sortOrder}
                    {depth === 0 ? " · Top level" : " · Child"}
                  </p>
                </div>
                <Button variant="outline" className="h-10 bg-white" onClick={() => setEditing(category)}>
                  Edit
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <CategoryDialog
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
