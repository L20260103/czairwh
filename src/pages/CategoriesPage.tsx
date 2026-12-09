import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";

import { CatalogueMovementDialog } from "@/components/CatalogueMovementDialog";
import { CategoryDialog } from "@/components/CategoryDialog";
import { EmptyState } from "@/components/common";
import { MaterialDetailDialog } from "@/components/MaterialDetailDialog";
import { MaterialDialog } from "@/components/MaterialDialog";
import { Button } from "@/components/ui/button";
import { BilingualName } from "@/components/BilingualName";
import { materialName } from "@/lib/format";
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

const countFormat = new Intl.NumberFormat("en-US");

function countLabel(count: number, singular: string, plural: string): string {
  return `${count === 1 ? "1" : countFormat.format(count)} ${count === 1 ? singular : plural}`;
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

  function expandAll() {
    const ids = new Set<string>();
    const walk = (nodes: TreeNode[]) => {
      for (const node of nodes) {
        if (node.children.length === 0) continue;
        ids.add(node.category.id);
        walk(node.children);
      }
    };
    walk(roots);
    setExpanded(ids);
  }

  const canExpand = roots.some((node) => node.children.length > 0);

  return (
    <div data-testid="categories-page">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[32px] font-bold tracking-[-0.03em] text-[#1d1d1f] max-lg:sr-only">Categories</h1>
          <p className="mt-1 text-[15px] text-[#6e6e73]">Catalogue</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {canExpand ? (
            <Button type="button" variant="outline" className="h-11 rounded-full bg-white px-3 shadow-[0_0_0_0.5px_rgba(0,0,0,0.08)] lg:h-8" data-testid="expand-all" onClick={expandAll}>
              Expand all
            </Button>
          ) : null}
          {expanded.size > 0 || shown.size > 0 ? (
            <Button type="button" variant="outline" className="h-11 rounded-full bg-white px-3 shadow-[0_0_0_0.5px_rgba(0,0,0,0.08)] lg:h-8" data-testid="collapse-all" onClick={collapseAll}>
              Collapse all
            </Button>
          ) : null}
          <Button type="button" className="h-11 rounded-full px-3.5 lg:h-8" onClick={() => setEditing("new")}>
            Add
          </Button>
        </div>
      </div>
      {roots.length === 0 ? (
        <EmptyState title="No categories yet" />
      ) : (
        <ul className="grid min-w-0 grid-cols-1 overflow-hidden rounded-2xl bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_12px_32px_-22px_rgba(0,0,0,0.28)]" data-testid="categories-list" data-expanded-count={expanded.size}>
          {rows.map(({ node, depth }) => {
            const open = expanded.has(node.category.id);
            const hasChildren = node.children.length > 0;
            const branch = materials.get(node.category.id) ?? [];
            const showing = shown.has(node.category.id);
            const name = node.category.nameEn.trim() || node.category.nameZh.trim();
            const topLevel = depth === 0;
            return (
              <li key={node.category.id} className="grid min-w-0 grid-cols-1 gap-1" data-testid="category-row" data-depth={depth}>
                <div
                  className={cn(
                    "flex min-h-11 min-w-0 flex-col gap-1 border-b border-black/5 px-2 py-1.5 sm:flex-row sm:items-center sm:gap-2 sm:py-0.5 sm:pr-2",
                    topLevel ? "bg-white" : "bg-[#fafafa]",
                  )}
                  style={{ paddingLeft: 8 + depth * 18 }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1">
                    {hasChildren ? (
                      <button
                        type="button"
                        className="grid size-10 shrink-0 place-items-center text-[#5d6e7c]"
                        aria-expanded={open}
                        aria-label={open ? `Collapse ${name}` : `Expand ${name}`}
                        onClick={() => toggle(node.category.id)}
                      >
                        <ChevronRight className={cn("size-4", open && "rotate-90")} />
                      </button>
                    ) : (
                      <span className="size-10 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-sm leading-5 sm:truncate", topLevel ? "font-semibold text-[#2b2b2b]" : "font-medium text-[#3e5160]")}>
                        <BilingualName nameZh={node.category.nameZh} nameEn={node.category.nameEn} />
                      </p>
                      {hasChildren ? (
                        <p className="text-xs leading-4 text-[#86868b] sm:truncate">
                          {countLabel(node.children.length, "subcategory", "subcategories")}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[12px] font-medium text-[#86868b] tabular-nums">{branch.length}</span>
                  </div>
                  <details className="pl-10 lg:hidden">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-[#0071e3] [&::-webkit-details-marker]:hidden">Actions</summary>
                    <div className="flex gap-1.5 pb-1">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10 bg-white px-3"
                        aria-expanded={showing}
                        onClick={() => toggleMaterials(node.category.id)}
                      >
                        {showing ? "Hide materials" : "Show materials"}
                      </Button>
                      <Button type="button" variant="outline" className="h-10 bg-white px-3" onClick={() => setEditing(node.category)}>
                        Edit
                      </Button>
                    </div>
                  </details>
                  <div className="hidden shrink-0 gap-1.5 pl-10 sm:pl-0 lg:flex">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 bg-white px-3"
                      aria-expanded={showing}
                      data-testid="show-materials"
                      onClick={() => toggleMaterials(node.category.id)}
                    >
                      {showing ? "Hide materials" : "Show materials"}
                    </Button>
                    <Button type="button" variant="outline" className="h-10 bg-white px-3" onClick={() => setEditing(node.category)}>
                      Edit
                    </Button>
                  </div>
                </div>
                {showing && branch.length === 0 ? (
                  <p
                    className="px-3 py-2 text-sm text-muted-foreground"
                    style={{ marginLeft: (depth + 1) * 16 }}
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
                          className="grid min-h-11 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-lg bg-white px-3 py-2 text-left ring-1 ring-[#d5dee6] sm:grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] sm:py-0"
                          style={{ marginLeft: (depth + 1) * 16 }}
                          data-testid="category-material"
                          data-sku={material.sku}
                          onClick={() => setDetailId(material.id)}
                        >
                          <span className="col-start-1 row-start-1 truncate font-mono text-xs text-[#5d6e7c] sm:col-start-1 sm:row-start-1">{material.sku}</span>
                          <span className="col-start-1 row-start-2 text-sm leading-5 text-[#1c3144] sm:col-start-2 sm:row-start-1 sm:truncate">
                            {materialName(material)}
                          </span>
                          <span className="col-start-2 row-span-2 row-start-1 self-center text-right text-sm whitespace-nowrap tabular-nums text-[#1c3144] sm:col-start-3 sm:row-span-1">
                            {formatQty(fromCents(cents))} <span className="text-xs font-normal text-[#5d6e7c]">{unit}</span>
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
