import { useMemo, useState } from "react";
import { toast } from "sonner";

import { CatalogueMovementDialog } from "@/components/CatalogueMovementDialog";
import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatMelbourneTime, movementTypeLabel } from "@/lib/format";
import { defaultOperatorName, RECIPIENT_PLACEHOLDER } from "@/lib/inventory/catalog";
import {
  MAP_PLACE_REFERENCE,
  MAP_REMOVE_REFERENCE,
  STOCKTAKE_ISSUE_REFERENCE,
  STOCKTAKE_RECEIPT_REFERENCE,
  formatQty,
  fromCents,
  onHandCents,
  parseQuantity,
  planCellIncrease,
  toCents,
} from "@/lib/inventory/inventory";
import { materialMatchesQuery, type MaterialPlacement, type StorageLocation } from "@/lib/inventory/locations";
import type { Employee, Material, MovementErrors } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";
import { useLocations } from "@/store/LocationProvider";

type Action = "issue" | "receipt" | "return" | "place" | "count" | "move" | "edit" | "history" | "note" | null;

type IssueFields = { jobNumber: string; recipient: string; reference: string };

function movementError(errors: MovementErrors): string {
  return errors.form ?? errors.quantity ?? errors.jobNumber ?? errors.recipient ?? errors.operator ?? errors.reference ?? "没能记账";
}

function locatedQuantity(placements: MaterialPlacement[], materialId: string): number {
  const cents = placements.reduce((sum, item) => (item.materialId === materialId ? sum + toCents(item.quantity) : sum), 0);
  return fromCents(cents);
}

/** 点开一个货位后的唯一操作层。出库、入库、放入在外面，其余收在「更多」里。 */
export function CellDetailSheet({
  cell,
  items,
  desktop,
  onClose,
}: {
  cell: StorageLocation;
  items: MaterialPlacement[];
  desktop: boolean;
  onClose: () => void;
}) {
  const { state, postMovement } = useInventory();
  const { placements, locations, updatePlacement, transferPlacement } = useLocations();
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id ?? null);
  const [action, setAction] = useState<Action>(null);
  const [issuePreset, setIssuePreset] = useState<{ quantity: string; reference: string } | null>(null);
  const [issueSeed, setIssueSeed] = useState(0);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;
  const material = selected ? state.materials.find((item) => item.id === selected.materialId) : undefined;
  const materialAction = selected && material ? action : action === "place" || action === "note" ? action : null;
  const noted = cell.notes.trim().length > 0;

  function toggle(next: Action) {
    if (next === "issue") setIssuePreset(null);
    setAction((current) => (current === next ? null : next));
  }

  function choose(id: string) {
    setSelectedId(id);
    setAction((current) => (current === "place" || current === "note" ? current : null));
  }

  function openRemoval() {
    if (!selected) return;
    setMore(true);
    setIssuePreset({ quantity: formatQty(selected.quantity), reference: MAP_REMOVE_REFERENCE });
    setIssueSeed((seed) => seed + 1);
    setAction("issue");
  }

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={desktop ? "right" : "bottom"}
        data-testid="cell-detail"
        data-location-cell={cell.code}
        className={cn("z-[70] gap-0 overflow-hidden bg-white p-0", desktop ? "sm:max-w-none" : "rounded-t-2xl")}
        style={desktop ? { width: "min(28rem, 100vw)" } : { maxHeight: "92dvh" }}
      >
        <SheetHeader className="border-b border-[#d5dee6] pr-12">
          <SheetTitle>{cell.code}</SheetTitle>
          <SheetDescription>{noted ? cell.notes : selected ? "本位置物料" : "空"}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {items.length > 0 ? (
            <ul className="grid gap-2">
              {items.map((item) => (
                <MaterialRow
                  key={item.id}
                  placement={item}
                  selected={item.id === selected?.id}
                  onSelect={() => choose(item.id)}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">这个格子没有物料。</p>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2">
            <Button
              type="button"
              className="h-10"
              disabled={!material}
              aria-pressed={materialAction === "issue"}
              data-testid="cell-action-issue"
              onClick={() => toggle("issue")}
            >
              出库
            </Button>
            <Button
              type="button"
              className="h-10"
              disabled={!material}
              aria-pressed={materialAction === "receipt"}
              data-testid="cell-action-receipt"
              onClick={() => toggle("receipt")}
            >
              入库
            </Button>
            <Button
              type="button"
              className="h-10"
              aria-pressed={action === "place"}
              data-testid="cell-action-place"
              onClick={() => toggle("place")}
            >
              放入物料
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            className="mt-2 h-10 w-full bg-white"
            aria-expanded={more}
            data-testid="cell-action-more"
            onClick={() => setMore((open) => !open)}
          >
            更多
          </Button>
          {more ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <MoreButton disabled={!material} pressed={materialAction === "return"} onClick={() => toggle("return")}>
                退库
              </MoreButton>
              <MoreButton disabled={!material} pressed={materialAction === "count"} onClick={() => toggle("count")}>
                盘点
              </MoreButton>
              <MoreButton disabled={!material} pressed={materialAction === "move"} onClick={() => toggle("move")}>
                移到别处
              </MoreButton>
              <MoreButton disabled={!material} pressed={materialAction === "issue" && issuePreset?.reference === MAP_REMOVE_REFERENCE} onClick={openRemoval}>
                移出
              </MoreButton>
              <MoreButton disabled={!material} pressed={materialAction === "edit"} onClick={() => toggle("edit")}>
                编辑
              </MoreButton>
              <MoreButton disabled={!selected} pressed={materialAction === "history"} onClick={() => toggle("history")}>
                本位置记录
              </MoreButton>
              <MoreButton pressed={action === "note"} onClick={() => toggle("note")} testId="cell-action-note">
                备注
              </MoreButton>
            </div>
          ) : null}

          {action === "place" ? (
            <MaterialPicker
              locationCode={cell.code}
              excludeIds={new Set(items.map((item) => item.materialId))}
              onCancel={() => setAction(null)}
              onAdded={() => setAction(null)}
            />
          ) : null}
          {action === "note" ? <LocationNoteForm cell={cell} onClose={() => setAction(null)} /> : null}
          {selected && material && (materialAction === "issue" || materialAction === "receipt" || materialAction === "return") ? (
            <CatalogueMovementDialog
              key={materialAction === "issue" ? `${selected.id}-issue-${issueSeed}` : `${selected.id}-${materialAction}`}
              embedded
              material={material}
              type={materialAction}
              lockedLocationCode={cell.code}
              maxLocationQuantity={materialAction === "issue" ? selected.quantity : undefined}
              initialQuantity={materialAction === "issue" ? (issuePreset?.quantity ?? "") : ""}
              initialReference={materialAction === "issue" ? (issuePreset?.reference ?? "") : ""}
              notice={
                materialAction === "receipt"
                  ? "新到货，总库存会增加。已在库的请用放入物料。"
                  : materialAction === "return"
                    ? "退回这个格子，总库存一起增加。"
                    : issuePreset?.reference === MAP_REMOVE_REFERENCE
                      ? "移出并出库，总库存减少。参考单号和备注分开写。"
                      : undefined
              }
              onClose={() => setAction(null)}
              onRecorded={() => setAction(null)}
            />
          ) : null}
          {selected && material && materialAction === "edit" ? (
            <EditForm
              placement={selected}
              unitCode={material.unit}
              employees={state.employees}
              operatorName={defaultOperatorName(state.employees)}
              busy={busy}
              onClose={() => setAction(null)}
              onSave={async (quantity, notes, issue) => {
                const oldCents = toCents(selected.quantity);
                const nextCents = toCents(quantity);
                if (nextCents < oldCents) {
                  if (!issue) return;
                  setBusy(true);
                  const posted = await postMovement({
                    type: "issue",
                    materialId: selected.materialId,
                    quantity: formatQty(fromCents(oldCents - nextCents)),
                    operator: defaultOperatorName(state.employees),
                    jobNumber: issue.jobNumber,
                    recipient: issue.recipient,
                    supplierId: "",
                    reference: issue.reference,
                    notes: "",
                    locationCode: cell.code,
                  });
                  if (!posted.ok) {
                    setBusy(false);
                    toast.error(movementError(posted.errors));
                    return;
                  }
                  const saved = await updatePlacement({
                    materialId: selected.materialId,
                    locationCode: cell.code,
                    quantity,
                    notes,
                  });
                  setBusy(false);
                  if (!saved.ok) {
                    toast.error(`已出库，货位数量没改成。（${saved.error}）`);
                    return;
                  }
                  toast.success(quantity > 0 ? "已出库" : `已从 ${cell.code} 出库`);
                  setAction(null);
                  return;
                }
                if (nextCents > oldCents) {
                  const split = planCellIncrease(
                    fromCents(onHandCents(state, selected.materialId)),
                    locatedQuantity(placements, selected.materialId),
                    fromCents(nextCents - oldCents),
                  );
                  setBusy(true);
                  if (split.receipt > 0) {
                    const posted = await postMovement({
                      type: "receipt",
                      materialId: selected.materialId,
                      quantity: formatQty(split.receipt),
                      operator: defaultOperatorName(state.employees),
                      jobNumber: "",
                      recipient: "",
                      supplierId: "",
                      reference: MAP_PLACE_REFERENCE,
                      notes: "",
                      locationCode: cell.code,
                      skipLocationAdjust: true,
                    });
                    if (!posted.ok) {
                      setBusy(false);
                      toast.error(movementError(posted.errors));
                      return;
                    }
                  }
                  const saved = await updatePlacement({
                    materialId: selected.materialId,
                    locationCode: cell.code,
                    quantity,
                    notes,
                  });
                  setBusy(false);
                  if (!saved.ok) {
                    toast.error(
                      split.receipt > 0 ? `已入库，但格子数量没改成。再保存一次即可，不会重复入库。（${saved.error}）` : saved.error,
                    );
                    return;
                  }
                  toast.success(split.receipt > 0 ? `已改数量，入库 ${formatQty(split.receipt)}` : "已改这个货位的数量");
                  setAction(null);
                  return;
                }
                setBusy(true);
                const saved = await updatePlacement({
                  materialId: selected.materialId,
                  locationCode: cell.code,
                  quantity,
                  notes,
                });
                setBusy(false);
                if (!saved.ok) {
                  toast.error(saved.error);
                  return;
                }
                toast.success("已改这个货位的数量");
                setAction(null);
              }}
            />
          ) : null}
          {selected && material && materialAction === "move" ? (
            <MoveForm
              placement={selected}
              unitCode={material.unit}
              codes={locations.map((location) => location.code).filter((code) => code !== cell.code)}
              busy={busy}
              onClose={() => setAction(null)}
              onSave={async (quantity, toCode) => {
                setBusy(true);
                const result = await transferPlacement({
                  materialId: selected.materialId,
                  fromCode: cell.code,
                  toCode,
                  quantity,
                });
                setBusy(false);
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success(`已移到 ${toCode}`);
                setAction(null);
              }}
            />
          ) : null}
          {selected && material && materialAction === "count" ? (
            <CountForm
              placement={selected}
              unitCode={material.unit}
              operator={defaultOperatorName(state.employees)}
              busy={busy}
              onClose={() => setAction(null)}
              onSave={async (counted) => {
                const diff = toCents(counted) - toCents(selected.quantity);
                if (diff === 0) {
                  toast.success("数量没有变化");
                  setAction(null);
                  return;
                }
                setBusy(true);
                const result = await postMovement({
                  type: diff > 0 ? "receipt" : "issue",
                  materialId: selected.materialId,
                  quantity: formatQty(fromCents(Math.abs(diff))),
                  operator: defaultOperatorName(state.employees),
                  jobNumber: "",
                  recipient: "",
                  supplierId: "",
                  reference: diff > 0 ? STOCKTAKE_RECEIPT_REFERENCE : STOCKTAKE_ISSUE_REFERENCE,
                  notes: "",
                  locationCode: cell.code,
                  stocktake: true,
                  countedQuantity: counted,
                });
                setBusy(false);
                if (!result.ok) {
                  toast.error(result.errors.form ?? result.errors.quantity ?? result.errors.reference ?? "没能盘点");
                  return;
                }
                toast.success(diff > 0 ? "已按盘点入库" : "已按盘点出库");
                setAction(null);
              }}
            />
          ) : null}
          {selected && materialAction === "history" ? (
            <HistoryList materialId={selected.materialId} locationCode={cell.code} />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function MaterialRow({
  placement,
  selected,
  onSelect,
}: {
  placement: MaterialPlacement;
  selected: boolean;
  onSelect: () => void;
}) {
  const { state } = useInventory();
  const { placements } = useLocations();
  const material = state.materials.find((item) => item.id === placement.materialId);
  const unit = material ? getUnit(material.unit) : null;
  const onHand = material ? fromCents(onHandCents(state, material.id)) : 0;
  const located = placements.reduce(
    (sum, item) => (item.materialId === placement.materialId ? sum + toCents(item.quantity) : sum),
    0,
  );
  const unplaced = toCents(onHand) - located;
  const name = material ? material.nameZh.trim() || material.nameEn.trim() || material.sku : "物料已不在目录里";

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={cn(
          "w-full rounded-lg px-3 py-2 text-left ring-1",
          selected ? "bg-white ring-[#1f5f78]" : "bg-white/70 ring-[#d5dee6]",
        )}
      >
        <span className="block text-sm font-medium text-[#1c3144]">{name}</span>
        <span className="mt-0.5 block text-xs font-medium text-[#1c3144]" data-testid="location-qty">
          本位置 {formatQty(placement.quantity)}
          {unit ? ` ${unit.label}` : ""}
        </span>
        {material && unplaced > 0 ? (
          <span className="mt-0.5 block text-xs text-[#8a4b16]">
            另有 {formatQty(fromCents(unplaced))} {unit?.label} 未定位
          </span>
        ) : null}
        {material && unplaced < 0 ? (
          <span className="mt-0.5 block text-xs text-[#8a4b16]">
            货位合计比库存多 {formatQty(fromCents(-unplaced))} {unit?.label}
          </span>
        ) : null}
        {placement.notes ? <span className="mt-0.5 block text-xs text-[#5d6e7c]">{placement.notes}</span> : null}
      </button>
    </li>
  );
}

function MoreButton({
  children,
  onClick,
  pressed,
  disabled,
  testId,
}: {
  children: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-9 bg-white"
      aria-pressed={pressed}
      disabled={disabled}
      data-testid={testId}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

function LocationNoteForm({ cell, onClose }: { cell: StorageLocation; onClose: () => void }) {
  const { saveLocationNote } = useLocations();
  const [draft, setDraft] = useState(cell.notes);
  const [busy, setBusy] = useState(false);
  const hasNote = cell.notes.trim().length > 0;

  async function save(next: string) {
    setBusy(true);
    const result = await saveLocationNote(cell.code, next);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(next.trim() ? "已保存位置备注" : "已清除位置备注");
    onClose();
  }

  return (
    <form
      className="mt-3 grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save(draft);
      }}
    >
      <Input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="位置备注，可不放物料"
        aria-label="位置备注"
        data-testid="location-note-input"
        maxLength={80}
        className="h-10 bg-white"
        autoFocus
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-9" disabled={busy} data-testid="location-note-save">
          保存
        </Button>
        {hasNote ? (
          <Button type="button" variant="outline" className="h-9 bg-white" disabled={busy} onClick={() => void save("")}>
            清除
          </Button>
        ) : null}
        <Button type="button" variant="outline" className="h-9 bg-white" disabled={busy} onClick={onClose}>
          取消
        </Button>
      </div>
    </form>
  );
}

function MaterialPicker({
  locationCode,
  excludeIds,
  onCancel,
  onAdded,
}: {
  locationCode: string;
  excludeIds: Set<string>;
  onCancel: () => void;
  onAdded: () => void;
}) {
  const { state, postMovement } = useInventory();
  const { placements, placeMaterial } = useLocations();
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState("");
  const [busy, setBusy] = useState(false);
  const needle = query.trim();
  const matches: Material[] = [];
  let more = false;
  if (needle) {
    for (const material of state.materials) {
      if (excludeIds.has(material.id) || !materialMatchesQuery(material, needle)) continue;
      if (matches.length >= 8) {
        more = true;
        break;
      }
      matches.push(material);
    }
  }
  const picked = pickedId ? state.materials.find((item) => item.id === pickedId) : undefined;

  function choose(material: Material) {
    const onHand = onHandCents(state, material.id);
    const located = placements.reduce((sum, item) => (item.materialId === material.id ? sum + toCents(item.quantity) : sum), 0);
    const unplaced = onHand - located;
    setPickedId(material.id);
    setQuantity(unplaced > 0 ? formatQty(fromCents(unplaced)) : "");
  }

  async function add() {
    if (!picked) return;
    const parsed = parseQuantity(quantity, picked.unit, "movement");
    if (!parsed.ok) {
      toast.error(parsed.error);
      return;
    }
    const split = planCellIncrease(
      fromCents(onHandCents(state, picked.id)),
      locatedQuantity(placements, picked.id),
      parsed.value,
    );
    setBusy(true);
    if (split.receipt > 0) {
      const posted = await postMovement({
        type: "receipt",
        materialId: picked.id,
        quantity: formatQty(split.receipt),
        operator: defaultOperatorName(state.employees),
        jobNumber: "",
        recipient: "",
        supplierId: "",
        reference: MAP_PLACE_REFERENCE,
        notes: "",
        locationCode,
        skipLocationAdjust: true,
      });
      if (!posted.ok) {
        setBusy(false);
        toast.error(movementError(posted.errors));
        return;
      }
    }
    const result = await placeMaterial({ materialId: picked.id, locationCode, quantity: parsed.value, notes: note });
    setBusy(false);
    if (!result.ok) {
      toast.error(split.receipt > 0 ? `已入库，但没放进格子。再放一次即可，不会重复入库。（${result.error}）` : result.error);
      return;
    }
    if (split.receipt <= 0) toast.success(`已放入 ${locationCode}`);
    else if (toCents(split.receipt) === toCents(parsed.value)) toast.success(`已放入 ${locationCode}，入库 ${formatQty(split.receipt)}`);
    else toast.success(`已放入 ${locationCode}，其中入库 ${formatQty(split.receipt)}`);
    onAdded();
  }

  return (
    <div className="mt-3 grid gap-2">
      <p className="text-[11px] leading-4 text-muted-foreground">未上架的库存直接归到这个格子。超出的部分才入库，操作人 Jack Li。工地退回请用退库。</p>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="名称或 SKU"
        aria-label={`在 ${locationCode} 搜索物料`}
        className="h-10 bg-white"
        autoFocus
      />
      <Input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="备注（选填）"
        aria-label="货位备注"
        maxLength={80}
        className="h-10 bg-white"
      />
      {needle && matches.length === 0 ? <p className="text-xs text-muted-foreground">没有匹配的物料。</p> : null}
      {picked ? (
        <div className="grid gap-2 rounded-md bg-white p-2 ring-1 ring-[#d5dee6]">
          <p className="text-sm font-medium text-[#1c3144]">{picked.nameZh || picked.nameEn}</p>
          <Input
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            aria-label="放入数量"
            inputMode="decimal"
            className="h-9 bg-white tabular-nums"
          />
          <Button type="button" className="h-9" disabled={busy} onClick={() => void add()}>
            放入
          </Button>
        </div>
      ) : null}
      <ul className="grid gap-1">
        {matches.map((material) => (
          <li key={material.id}>
            <button
              type="button"
              disabled={busy}
              onClick={() => choose(material)}
              className="w-full rounded-md bg-white px-2 py-1.5 text-left ring-1 ring-[#d5dee6] hover:ring-[#1f5f78] disabled:opacity-50"
            >
              <span className="block text-sm font-medium text-[#1c3144]">
                {material.nameZh || material.nameEn}
                {material.active ? "" : " · 已停用"}
              </span>
              <span className="block text-xs text-muted-foreground">
                {material.sku}
                {material.nameEn && material.nameZh ? ` · ${material.nameEn}` : ""} · 库存 {formatQty(fromCents(onHandCents(state, material.id)))}{" "}
                {getUnit(material.unit).label}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {more ? <p className="text-xs text-muted-foreground">还有更多，请再缩小一点。</p> : null}
      <Button type="button" variant="outline" className="h-9 bg-white" onClick={onCancel}>
        取消
      </Button>
    </div>
  );
}

function EditForm({
  placement,
  unitCode,
  employees,
  operatorName,
  busy,
  onClose,
  onSave,
}: {
  placement: MaterialPlacement;
  unitCode: string;
  employees: Employee[];
  operatorName: string;
  busy: boolean;
  onClose: () => void;
  onSave: (quantity: number, notes: string, issue: IssueFields | null) => Promise<void>;
}) {
  const [quantity, setQuantity] = useState(formatQty(placement.quantity));
  const [notes, setNotes] = useState(placement.notes);
  const [jobNumber, setJobNumber] = useState("");
  const [recipient, setRecipient] = useState("");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const parsed = parseQuantity(quantity, unitCode, "count");
  const decreasing = parsed.ok && toCents(parsed.value) < toCents(placement.quantity);
  return (
    <form
      className="mt-3 grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!parsed.ok) {
          setError(parsed.error);
          return;
        }
        if (decreasing && (!jobNumber.trim() || !recipient.trim())) {
          setError("减少数量要出库，请填工单号和领用人。");
          return;
        }
        setError(null);
        void onSave(
          parsed.value,
          notes,
          decreasing ? { jobNumber, recipient, reference } : null,
        );
      }}
    >
      <Input value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-label="本位置数量" className="h-9 bg-white tabular-nums" inputMode="decimal" />
      <Input value={notes} onChange={(event) => setNotes(event.target.value)} aria-label="货位备注" placeholder="货位备注（选填）" maxLength={80} className="h-9 bg-white" />
      {decreasing ? (
        <>
          <Input value={jobNumber} onChange={(event) => setJobNumber(event.target.value)} aria-label="工单号" placeholder="工单号" className="h-9 bg-white" />
          <EmployeeNameSelect
            label="领用人"
            value={recipient}
            onChange={setRecipient}
            employees={employees}
            placeholder={RECIPIENT_PLACEHOLDER}
          />
          <Input
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            aria-label="参考单号"
            placeholder="参考单号（选填）"
            maxLength={80}
            className="h-9 bg-white"
          />
          <p className="text-[11px] leading-4 text-muted-foreground">减少的数量会出库。操作人 {operatorName}。参考单号和备注分开写，货位备注不会抄进流水。</p>
        </>
      ) : (
        <p className="text-[11px] leading-4 text-muted-foreground">数量增加时，未上架的先归位，多出来的才入库。工地退回请用退库。操作人 {operatorName}。</p>
      )}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" className="h-8 px-3" disabled={busy}>保存</Button>
        <Button type="button" variant="outline" className="h-8 bg-white" onClick={onClose}>取消</Button>
      </div>
    </form>
  );
}

function MoveForm({
  placement,
  unitCode,
  codes,
  busy,
  onClose,
  onSave,
}: {
  placement: MaterialPlacement;
  unitCode: string;
  codes: string[];
  busy: boolean;
  onClose: () => void;
  onSave: (quantity: number, toCode: string) => Promise<void>;
}) {
  const [quantity, setQuantity] = useState(formatQty(placement.quantity));
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return codes.filter((code) => !needle || code.toLowerCase().includes(needle)).slice(0, 8);
  }, [codes, query]);
  return (
    <form
      className="mt-3 grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = parseQuantity(quantity, unitCode, "movement");
        if (!parsed.ok) {
          setError(parsed.error);
          return;
        }
        if (toCents(parsed.value) > toCents(placement.quantity)) {
          setError(`本位置只有 ${formatQty(placement.quantity)}。`);
          return;
        }
        const toCode = query.trim();
        if (!codes.includes(toCode)) {
          setError("请从列表里选一个货位。");
          return;
        }
        setError(null);
        void onSave(parsed.value, toCode);
      }}
    >
      <Input value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-label="移动数量" className="h-9 bg-white tabular-nums" inputMode="decimal" />
      <Input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="目标货位" placeholder="目标货位，例如 C2-3" className="h-9 bg-white" />
      <ul className="grid gap-1">
        {matches.map((code) => (
          <li key={code}>
            <button type="button" className="w-full rounded-md bg-white px-2 py-1 text-left text-xs ring-1 ring-[#d5dee6]" onClick={() => setQuery(code)}>
              {code}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-muted-foreground">只换格子，不改总库存。</p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" className="h-8 px-3" disabled={busy}>移动</Button>
        <Button type="button" variant="outline" className="h-8 bg-white" onClick={onClose}>取消</Button>
      </div>
    </form>
  );
}

function CountForm({
  placement,
  unitCode,
  operator,
  busy,
  onClose,
  onSave,
}: {
  placement: MaterialPlacement;
  unitCode: string;
  operator: string;
  busy: boolean;
  onClose: () => void;
  onSave: (counted: number) => Promise<void>;
}) {
  const [quantity, setQuantity] = useState(formatQty(placement.quantity));
  const [error, setError] = useState<string | null>(null);
  const unit = getUnit(unitCode);
  return (
    <form
      className="mt-3 grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = parseQuantity(quantity, unitCode, "count");
        if (!parsed.ok) {
          setError(parsed.error);
          return;
        }
        setError(null);
        void onSave(parsed.value);
      }}
    >
      <Input value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-label="盘点数量" className="h-9 bg-white tabular-nums" inputMode="decimal" />
      <p className="text-[11px] leading-4 text-muted-foreground">
        和本位置 {formatQty(placement.quantity)} {unit.label} 不一样时，多的记盘点入库，少的记盘点出库。操作人 {operator}，不用领用人。
      </p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" className="h-8 px-3" disabled={busy}>确认盘点</Button>
        <Button type="button" variant="outline" className="h-8 bg-white" onClick={onClose}>取消</Button>
      </div>
    </form>
  );
}

function HistoryList({ materialId, locationCode }: { materialId: string; locationCode: string }) {
  const { state } = useInventory();
  const material = state.materials.find((item) => item.id === materialId);
  const unit = material ? getUnit(material.unit).label : "";
  const rows = state.movements
    .filter((movement) => movement.materialId === materialId && movement.locationCode === locationCode)
    .slice()
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id))
    .slice(0, 6);
  if (rows.length === 0) return <p className="mt-3 text-xs text-muted-foreground">这个货位还没有流水。</p>;
  return (
    <ul className="mt-3 grid gap-1">
      {rows.map((row) => (
        <li key={row.id} className="text-xs text-[#1c3144]">
          <span className="text-muted-foreground">{formatMelbourneTime(row.at)}</span> {movementTypeLabel(row.type)}{" "}
          {row.type === "issue" ? "−" : "+"}
          {formatQty(row.quantity)} {unit}
          {row.reference ? ` · ${row.reference}` : ""}
        </li>
      ))}
    </ul>
  );
}
