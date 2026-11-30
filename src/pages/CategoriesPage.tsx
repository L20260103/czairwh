import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";

import { CatalogueMovementDialog } from "@/components/CatalogueMovementDialog";
import { CategoryDialog } from "@/components/CategoryDialog";
import { EmptyState } from "@/components/common";
import { MaterialDetailDialog } from "@/components/MaterialDetailDialog";
import { MaterialDialog } from "@/components/MaterialDialog";
import { Button } from "@/components/ui/button";
import { BilingualName } from "@/components/BilingualName";
import { categoriesInTreeOrder } from "@/lib/inventory/catalog";
import { formatQty, fromCents, onHandCentsByMaterial } from "@/lib/inventory/inventory";
import type { Category, Material, MovementType } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

interface TreeNode {
  category: Category;
  children: TreeNode[];
}

function buildTree(categories: Category[]): TreeNode[] {
  const nodes = new Map<string, TreeNode>();
  const roots: TreeNode[] = [];
  for (const { category } of categoriesInTreeOrder(categories)) {
    const node: TreeNode = { category, children: [] };
    nodes.set(category.id, node);
    const parent = category.parentId ? nodes.get(category.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

function materialsByCategory(materials: Material[]): Map<string, Material[]> {
  const grouped = new Map<string, Material[]>();
  for (const material of materials) {
    const list = grouped.get(material.categoryId) ?? [];
    list.push(material);
    grouped.set(material.categoryId, list);
  }
  for (const list of grouped.values()) list.sort((a, b) => a.sku.localeCompare(b.sku));
  return grouped;
}

function branchMaterials(roots: TreeNode[], grouped: Map<string, Material[]>): Map<string, Material[]> {
  const result = new Map<string, Material[]>();
  const walk = (node: TreeNode): Material[] => {
    const list = [...(grouped.get(node.category.id) ?? [])];
    for (const child of node.children) list.push(...walk(child));
    list.sort((a, b) => a.sku.localeCompare(b.sku));
    result.set(node.category.id, list);
    return list;
  };
  for (const root of roots) walk(root);
  return result;
}

function visibleRows(roots: TreeNode[], expanded: Set<string>): { node: TreeNode; depth: number }[] {
  const rows: { node: TreeNode; depth: number }[] = [];
  const walk = (nodes: TreeNode[], depth: number) => {
    for (const node of nodes) {
      rows.push({ node, depth });
      if (node.children.length > 0 && expanded.has(node.category.id)) walk(node.children, depth + 1);
    }
  };
  walk(roots, 0);
  return rows;
}

/** Categories (#/categories). Top level only until a row is expanded. */
export function CategoriesPage() {
  const { state } = useInventory();
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [shown, setShown] = useState<Set<string>>(() => new Set());
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const [acting, setActing] = useState<{ material: Material; type: MovementType } | null>(null);
  const roots = useMemo(() => buildTree(state.categories), [state.categories]);
  const materials = useMemo(
    () => branchMaterials(roots, materialsByCategory(state.materials)),
    [roots, state.materials],
  );
  const onHand = useMemo(() => onHandCentsByMaterial(state), [state]);
  const rows = visibleRows(roots, expanded);
  const detail = detailId ? state.materials.find((material) => material.id === detailId) ?? null : null;

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleMaterials(id: string) {
    setShown((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function collapseAll() {
    setExpanded(new Set());
    setShown(new Set());
  }

  return (
    <div data-testid="categories-page">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-[#1c3144]">Categories</h1>
          <p className="text-xs text-muted-foreground">Top level only. Show materials lists that whole branch.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {expanded.size > 0 || shown.size > 0 ? (
            <Button type="button" variant="outline" className="h-8 bg-white" onClick={collapseAll}>
              Collapse all
            </Button>
          ) : null}
          <Button type="button" className="h-8 px-3" onClick={() => setEditing("new")}>
            Add
          </Button>
        </div>
      </div>
      {roots.length === 0 ? (
        <EmptyState title="No categories yet">Add a top-level category first, then add children if you need them.</EmptyState>
      ) : (
        <ul className="grid gap-0.5" data-testid="categories-list" data-expanded-count={expanded.size}>
          {rows.map(({ node, depth }) => {
            const open = expanded.has(node.category.id);
            const hasChildren = node.children.length > 0;
            const branch = materials.get(node.category.id) ?? [];
            const showing = shown.has(node.category.id);
            const name = node.category.nameEn.trim() || node.category.nameZh.trim();
            return (
              <li key={node.category.id} className="grid gap-0.5" data-testid="category-row" data-depth={depth}>
                <div
                  className="flex h-7 items-center gap-1 rounded-md bg-white pr-1 ring-1 ring-foreground/10"
                  style={{ marginLeft: depth * 14 }}
                >
                  {hasChildren ? (
                    <button
                      type="button"
                      className="grid size-7 shrink-0 place-items-center text-[#5d6e7c]"
                      aria-expanded={open}
                      aria-label={open ? `Collapse ${name}` : `Expand ${name}`}
                      onClick={() => toggle(node.category.id)}
                    >
                      <ChevronRight className={cn("size-3.5", open && "rotate-90")} />
                    </button>
                  ) : (
                    <span className="size-7 shrink-0" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm">
                    <BilingualName nameZh={node.category.nameZh} nameEn={node.category.nameEn} />
                  </span>
                  {hasChildren ? (
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{node.children.length}</span>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    className="h-6 bg-white px-2 text-xs"
                    aria-expanded={showing}
                    data-testid="show-materials"
                    onClick={() => toggleMaterials(node.category.id)}
                  >
                    {showing ? "Hide materials" : "Show materials"}
                  </Button>
                  <Button type="button" variant="outline" className="h-6 bg-white px-2 text-xs" onClick={() => setEditing(node.category)}>
                    Edit
                  </Button>
                </div>
                {showing && branch.length === 0 ? (
                  <p
                    className="px-2 py-1 text-xs text-muted-foreground"
                    style={{ marginLeft: (depth + 1) * 14 }}
                    data-testid="category-no-materials"
                  >
                    No materials in this category.
                  </p>
                ) : null}
                {showing
                  ? branch.map((material) => {
                      const cents = onHand.get(material.id) ?? 0;
                      const unit = getUnit(material.unit).label;
                      return (
                        <button
                          key={material.id}
                          type="button"
                          className="flex h-7 items-center gap-2 rounded-md bg-[#f7fafc] px-2 text-left ring-1 ring-foreground/10"
                          style={{ marginLeft: (depth + 1) * 14 }}
                          data-testid="category-material"
                          data-sku={material.sku}
                          onClick={() => setDetailId(material.id)}
                        >
                          <span className="w-28 shrink-0 truncate font-mono text-[11px] text-[#5d6e7c]">{material.sku}</span>
                          <span className="min-w-0 flex-1 truncate text-sm">
                            <BilingualName nameZh={material.nameZh} nameEn={material.nameEn} />
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-[#1c3144]">
                            {formatQty(fromCents(cents))} {unit}
                          </span>
                        </button>
                      );
                    })
                  : null}
              </li>
            );
          })}
        </ul>
      )}
      {editing ? (
        <CategoryDialog
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {detail ? (
        <MaterialDetailDialog
          key={detail.id}
          material={detail}
          onClose={() => setDetailId(null)}
          onAct={(type) => setActing({ material: detail, type })}
          onEdit={() => {
            setEditingMaterial(detail);
            setDetailId(null);
          }}
        />
      ) : null}
      {acting ? (
        <CatalogueMovementDialog
          key={`${acting.type}:${acting.material.id}`}
          material={acting.material}
          type={acting.type}
          onClose={() => setActing(null)}
          onRecorded={() => setActing(null)}
        />
      ) : null}
      {editingMaterial ? (
        <MaterialDialog key={editingMaterial.id} material={editingMaterial} onClose={() => setEditingMaterial(null)} />
      ) : null}
    </div>
  );
}
