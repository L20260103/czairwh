import { useState } from "react";
import { ChevronRight } from "lucide-react";

import type { SupplierTreeNode } from "@/lib/inventory/supplierTree";
import { cn } from "@/lib/utils";

const countFormat = new Intl.NumberFormat("en-US");

export function SupplierTree({
  nodes,
  total,
  selectedId,
  onSelect,
}: {
  nodes: SupplierTreeNode[];
  total: number;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="grid gap-0.5" data-testid="supplier-tree">
      <TreeRow label="All" count={total} selected={selectedId === ""} depth={0} onClick={() => onSelect("")} />
      {nodes.map((node) => (
        <Branch key={node.id} node={node} expanded={expanded} selectedId={selectedId} onToggle={toggle} onSelect={onSelect} />
      ))}
    </div>
  );
}

function Branch({
  node,
  expanded,
  selectedId,
  onToggle,
  onSelect,
}: {
  node: SupplierTreeNode;
  expanded: Set<string>;
  selectedId: string;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const open = expanded.has(node.id);
  const hasChildren = node.children.length > 0;
  return (
    <div>
      <div className="flex min-w-0 items-stretch" style={{ paddingLeft: node.depth * 12 }}>
        {hasChildren ? (
          <button
            type="button"
            className="grid size-7 shrink-0 place-items-center rounded-md text-[#5d6e7c] hover:bg-[#e7eef3]"
            aria-expanded={open}
            aria-label={open ? `Collapse ${node.label}` : `Expand ${node.label}`}
            onClick={() => onToggle(node.id)}
          >
            <ChevronRight className={cn("size-3.5", open && "rotate-90")} />
          </button>
        ) : (
          <span className="size-7 shrink-0" />
        )}
        <TreeRow
          label={node.label}
          count={node.materialIds.length}
          selected={selectedId === node.id}
          depth={0}
          onClick={() => onSelect(node.id)}
          testId="supplier-tree-node"
        />
      </div>
      {hasChildren && open
        ? node.children.map((child) => (
            <Branch key={child.id} node={child} expanded={expanded} selectedId={selectedId} onToggle={onToggle} onSelect={onSelect} />
          ))
        : null}
    </div>
  );
}

function TreeRow({
  label,
  count,
  selected,
  depth,
  onClick,
  testId,
}: {
  label: string;
  count: number;
  selected: boolean;
  depth: number;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      data-testid={testId}
      data-node-label={label}
      onClick={onClick}
      style={depth > 0 ? { paddingLeft: depth * 12 } : undefined}
      className={cn(
        "flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-[13px]",
        selected ? "bg-[rgba(0,0,0,0.05)] font-semibold text-[#1d1d1f]" : "text-[#1d1d1f] hover:bg-[rgba(0,0,0,0.04)]",
      )}
    >
      <span className="min-w-0 flex-1 break-words">{label}</span>
      <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{countFormat.format(count)}</span>
    </button>
  );
}
