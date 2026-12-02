import { useEffect, useState, type ComponentType } from "react";
import { Boxes, ChevronRight, PackageMinus, PackagePlus, ScrollText, Star, Undo2 } from "lucide-react";

import { PageHeader } from "@/components/common";
import { MovementForm } from "@/components/MovementForm";
import { MovementList } from "@/components/MovementList";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { materialName, movementTypeLabel } from "@/lib/format";
import { getUnit } from "@/lib/inventory/units";
import { formatQty, getOnHand, movementsNewestFirst, stockedMaterialIds } from "@/lib/inventory/inventory";
import { Link } from "@/lib/router";
import { useAppLayout } from "@/lib/layout";
import { cn } from "@/lib/utils";
import type { MovementType } from "@/lib/inventory/types";
import { useInventory } from "@/store/InventoryProvider";

const panelClass = "min-w-0 rounded-2xl bg-white p-4 ring-1 ring-[#e7eef4] shadow-[0_10px_28px_-22px_rgba(18,96,158,0.7)]";
const kpiClass = "flex h-full min-w-0 flex-col rounded-2xl bg-white p-4 shadow-[0_10px_28px_-22px_rgba(18,96,158,0.7)] ring-1";

const QUICK_ACTIONS: { type: MovementType; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { type: "receipt", label: "Receipt", icon: PackagePlus },
  { type: "issue", label: "Issue", icon: PackageMinus },
  { type: "return", label: "Return", icon: Undo2 },
];

/** 总览（#/）。 */
export function CountUp({ value }: { value: string }) {
  const target = Number(value);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!Number.isFinite(target)) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || window.innerWidth >= 1024) {
      setShown(String(target));
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 180);
      setShown(String(Math.round(target * t)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return <>{shown}</>;
}

export function DashboardPage() {
  const { state } = useInventory();
  const layout = useAppLayout();
  const [moveType, setMoveType] = useState<MovementType | null>(null);
  const recent = movementsNewestFirst(state).slice(0, 6);
  const preview = recent.slice(0, 3);
  const lowStock = state.materials.filter((material) => material.needsRestock).length;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const todayCount = state.movements.filter((row) => Date.parse(row.at) >= startOfDay.getTime()).length;
  const stockedIds = stockedMaterialIds(state);
  const stockedCount = state.materials.reduce((count, material) => count + (stockedIds.has(material.id) ? 1 : 0), 0);
  const stats: { href: string; label: string; value: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
    { href: "/inventory", label: "Stocked materials", value: String(stockedCount), icon: Boxes },
    { href: "/history", label: "Movements", value: String(state.movements.length), icon: ScrollText },
  ];

  return (
    <div>
      <PageHeader title="Dashboard" />

      {layout !== "desktop" ? (
        <section className="oui-home" aria-label="Warehouse">
          <Link href="/inventory" className="oui-hero app-card">
            <p className="oui-kicker">Stocked</p>
            <p className="oui-hero-num">
              <CountUp value={String(stockedCount)} />
            </p>
            <p className="oui-hero-caption">Stocked materials</p>
          </Link>
          <Link href="/history" className="oui-side app-card" style={{ animationDelay: "40ms" }}>
            <p className="oui-kicker">History</p>
            <p className="oui-side-num">
              <CountUp value={String(state.movements.length)} />
            </p>
            <p className="oui-hero-caption">Movements</p>
          </Link>
          <div className="oui-action-row">
            {QUICK_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.type}
                  type="button"
                  className="oui-action"
                  onClick={() => {
                    window.location.hash = `#/move?type=${action.type}`;
                  }}
                >
                  <Icon className="size-5" strokeWidth={1.75} />
                  {action.label}
                </button>
              );
            })}
          </div>
          {lowStock > 0 ? (
            <Link href="/low-stock" className="oui-attention oui-span">
              <span>{lowStock}</span>
              <span className="flex-1">Need restock</span>
              <ChevronRight className="size-5" />
            </Link>
          ) : null}
          <Link href="/history" className="oui-panel oui-span">
            <div className="flex items-baseline justify-between">
              <p className="oui-kicker">Today</p>
              <p className="text-sm font-semibold text-[#12609e]">All history</p>
            </div>
            <p className="oui-side-num">{todayCount}</p>
            <p className="oui-hero-caption">Movements recorded today</p>
          </Link>
          <section className="oui-panel oui-span">
            <p className="oui-kicker">Recent</p>
            <ul>
              {preview.map((row) => {
                const material = state.materials.find((item) => item.id === row.materialId);
                const Icon = row.type === "receipt" ? PackagePlus : row.type === "return" ? Undo2 : PackageMinus;
                return (
                  <li key={row.id} className="oui-move">
                    <span className="oui-move-icon" aria-hidden>
                      <Icon className="size-4" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="oui-name-2 font-medium">{material ? materialName(material) : "Material"}</span>
                      <span className="block text-xs text-[#8e8e93]">{movementTypeLabel(row.type)}</span>
                    </span>
                    <span className="oui-move-qty">
                      {formatQty(row.quantity)}
                      <span>{material ? getUnit(material.unit).label : ""}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="oui-panel oui-span" data-testid="common-preview">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-[#1c1c1e]">Common items</h2>
              <Link href="/common" className="shrink-0 text-sm font-semibold text-[#12609e]">
                See all
              </Link>
            </div>
            {state.commonItems.length === 0 ? (
              <p className="mt-2 text-sm font-normal text-[#8e8e93]">Star an item to keep it here.</p>
            ) : (
              <ul className="mt-1">
                {state.commonItems.slice(0, 4).map((code) => {
                  const material = state.materials.find((item) => item.czCode === code);
                  const unit = material ? getUnit(material.unit).label : "";
                  return (
                    <li key={code}>
                      <Link
                        href={material ? `/materials?item=${encodeURIComponent(material.id)}` : "/common"}
                        className="oui-common"
                        data-testid="common-preview-row"
                      >
                        <span className="oui-move-icon" aria-hidden>
                          <Star className="size-4" strokeWidth={1.75} />
                        </span>
                        <span className="oui-common-name oui-name-2 min-w-0">{material ? materialName(material) : code}</span>
                        <span className="oui-move-qty shrink-0 whitespace-nowrap">
                          {material ? formatQty(getOnHand(state, material.id)) : ""}
                          <span>{unit}</span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-[#8e8e93]" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </section>
      ) : null}

      <div className={cn("grid grid-cols-1 items-stretch gap-2 sm:grid-cols-3 md:gap-3", layout !== "desktop" && "hidden")}>
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.href}
              href={stat.href}
              className={cn(kpiClass, "app-card min-h-20 ring-[#e7eef4] transition hover:ring-[#b7d7ea] md:min-h-36")}
              style={{ animationDelay: `${stats.indexOf(stat) * 24}ms` }}
            >
              <div className="flex min-h-8 items-start justify-between gap-3">
                <p className="text-xs font-medium text-[#5c6d7a]">{stat.label}</p>
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#e7f4fb] text-[#12609e]">
                  <Icon className="size-4" strokeWidth={1.75} />
                </span>
              </div>
              <p className="mt-1 truncate text-2xl font-semibold tabular-nums text-[#2b2b2b] md:mt-3">
                <CountUp value={stat.value} />
              </p>
            </Link>
          );
        })}

        <section className={cn(kpiClass, "ring-[#e7eef4]")}>
          <p className="flex min-h-8 items-center text-xs font-medium text-[#5c6d7a]">Quick actions</p>
          <div className="mt-2 grid min-h-14 flex-1 grid-cols-3 gap-2 md:mt-3 md:min-h-20">
            {QUICK_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.type}
                  type="button"
                  className="flex h-full min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl bg-[#f3f8fc] px-2 text-sm font-semibold text-[#2b2b2b] ring-1 ring-[#d5e6f2] transition hover:bg-[#e7f4fb] hover:ring-[#2a93d0] active:translate-y-px active:bg-[#dcedf8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12609e] md:min-h-20 md:gap-1.5"
                  onClick={() => {
                    if (window.innerWidth < 1024) {
                      window.location.hash = `#/move?type=${action.type}`;
                      return;
                    }
                    setMoveType(action.type);
                  }}
                >
                  <Icon className="size-5 text-[#12609e]" strokeWidth={1.75} />
                  {action.label}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {layout === "desktop" ? (
        <section className={cn(panelClass, "mt-3 md:mt-5")}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-semibold text-[#2b2b2b]">Recent movements</h2>
            <Link href="/history" className="text-sm font-medium text-[#12609e]">
              All history
            </Link>
          </div>
          <MovementList rows={recent} materials={state.materials} suppliers={state.suppliers} summary />
        </section>
      ) : null}

      {moveType ? (
        <Dialog open onOpenChange={(open) => !open && setMoveType(null)}>
          <DialogContent className="sm:max-w-5xl" style={{ maxWidth: "64rem" }}>
            <DialogHeader>
              <DialogTitle>{movementTypeLabel(moveType)}</DialogTitle>
              <DialogDescription className="sr-only">{movementTypeLabel(moveType)}</DialogDescription>
            </DialogHeader>
            <MovementForm
              key={moveType}
              initialType={moveType}
              initialMaterialId=""
              unknownMaterial={false}
              onMaterialChange={() => {}}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
