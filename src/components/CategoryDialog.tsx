import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common";
import { OptionSelect } from "@/components/OptionSelect";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { categorySelectOptions, descendantIds } from "@/lib/inventory/catalog";
import type { Category, CategoryErrors } from "@/lib/inventory/types";
import { useInventory } from "@/store/InventoryProvider";

/** 新增或编辑类别。中英文至少填一个，界面显示成「中文 English」。 */
export function CategoryDialog({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const { state, saveCategory, removeCategory } = useInventory();
  const [nameZh, setNameZh] = useState(category?.nameZh ?? "");
  const [nameEn, setNameEn] = useState(category?.nameEn ?? "");
  const [parentId, setParentId] = useState(category?.parentId ?? "root");
  const [sortOrder, setSortOrder] = useState(category ? String(category.sortOrder) : "0");
  const [errors, setErrors] = useState<CategoryErrors>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const excluded = category ? descendantIds(state.categories, category.id) : new Set<string>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const result = await saveCategory({ nameZh, nameEn, parentId, sortOrder }, category?.id);
      if (!result.ok) {
        setErrors(result.errors);
        toast.error(result.errors.form ?? "Fix the highlighted fields");
        return;
      }
      toast.success(category ? "Category updated" : "Category added");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!category) return;
    const result = await removeCategory(category.id);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Category deleted");
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg" style={{ maxWidth: "32rem" }}>
        <DialogHeader>
          <DialogTitle>{category ? "Edit category" : "Add category"}</DialogTitle>
          <DialogDescription>Enter a Chinese name, an English name, or both. The list shows the English name when one is set. You can place it under a parent.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <FormField label="Chinese name" htmlFor="category-zh" error={errors.nameZh}>
            <Input id="category-zh" value={nameZh} onChange={(event) => setNameZh(event.target.value)} className="h-11" placeholder="Optional if the English name is set" />
          </FormField>
          <FormField label="English name" htmlFor="category-en" error={errors.nameEn}>
            <Input
              id="category-en"
              value={nameEn}
              onChange={(event) => setNameEn(event.target.value)}
              className="h-11"
              placeholder="e.g. Ducting & Air Distribution"
            />
          </FormField>
          <FormField label="Parent" htmlFor="category-parent" error={errors.parentId} hint="Top level has no parent.">
            <OptionSelect
              id="category-parent"
              label="Parent category"
              value={parentId}
              onChange={setParentId}
              options={[{ value: "root", label: "None (top level)" }, ...categorySelectOptions(state.categories, excluded)]}
            />
          </FormField>
          <FormField label="Sort" htmlFor="category-sort" error={errors.sortOrder} hint="Lower numbers come first, then the name.">
            <Input id="category-sort" inputMode="numeric" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className="h-11 tabular-nums" />
          </FormField>
          {errors.form ? <p className="text-sm text-destructive">{errors.form}</p> : null}
          <DialogFooter>
            {category && !confirmDelete ? (
              <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save category"}
            </Button>
          </DialogFooter>
          {confirmDelete ? (
            <div className="rounded-lg bg-[#fff1ef] p-3 text-sm text-[#8d2f2f]">
              <p>Cannot delete a category that has subcategories or materials.</p>
              <div className="mt-2 flex gap-2">
                <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>
                  Keep
                </Button>
                <Button type="button" variant="destructive" onClick={() => void handleDelete()}>
                  Delete
                </Button>
              </div>
            </div>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}
