import { useMemo, useState } from "react";
import { toast } from "sonner";

import { CatalogueMovementDialog } from "@/components/CatalogueMovementDialog";
import { ScanSearchField } from "@/components/ScanSearchField";
import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { OptionSelect } from "@/components/OptionSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { displayStoredText, formatMelbourneTime, materialName, movementTypeLabel } from "@/lib/format";
import { defaultOperatorName, materialSupplierIds, receiptSupplierId, supplierCodesByMaterial, supplierName } from "@/lib/inventory/catalog";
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
import { isRecyclingBinCode, materialMatchesQuery, RECYCLING_BIN_LABEL, type MaterialPlacement, type StorageLocation } from "@/lib/inventory/locations";
import { specSearchText } from "@/lib/inventory/specs";
import type { Employee, Material, MovementErrors, Supplier } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";
import { useLocations } from "@/store/LocationProvider";

type Action = "issue" | "receipt" | "return" | "place" | "count" | "move" | "edit" | "history" | "note" | null;

type IssueFields = { jobNumber: string; recipient: string; reference: string };

function movementError(errors: MovementErrors): string {
  return errors.form ?? errors.quantity ?? errors.jobNumber ?? errors.recipient ?? errors.operator ?? errors.reference ?? "Could not save";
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
  if (isRecyclingBinCode(cell.code)) {
    return <RecyclingBinSheet cell={cell} desktop={desktop} onClose={onClose} />;
  }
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
          <SheetTitle>{displayStoredText(cell.code)}</SheetTitle>
          <SheetDescription>{noted ? displayStoredText(cell.notes) : selected ? "On this cell" : "Empty"}</SheetDescription>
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
            <p className="text-sm text-muted-foreground">Nothing on this cell.</p>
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
              Issue
            </Button>
            <Button
              type="button"
              className="h-10"
              disabled={!material}
              aria-pressed={materialAction === "receipt"}
              data-testid="cell-action-receipt"
              onClick={() => toggle("receipt")}
            >
              Receipt
            </Button>
            <Button
              type="button"
              className="h-10"
              aria-pressed={action === "place"}
              data-testid="cell-action-place"
              onClick={() => toggle("place")}
            >
              Place material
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
            More
          </Button>
          {more ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <MoreButton disabled={!material} pressed={materialAction === "return"} onClick={() => toggle("return")}>
                Return
              </MoreButton>
              <MoreButton disabled={!material} pressed={materialAction === "count"} onClick={() => toggle("count")}>
                Stocktake
              </MoreButton>
              <MoreButton disabled={!material} pressed={materialAction === "move"} onClick={() => toggle("move")}>
                Move
              </MoreButton>
              <MoreButton disabled={!material} pressed={materialAction === "issue" && issuePreset?.reference === MAP_REMOVE_REFERENCE} onClick={openRemoval}>
                Remove
              </MoreButton>
              <MoreButton disabled={!material} pressed={materialAction === "edit"} onClick={() => toggle("edit")}>
                Edit
              </MoreButton>
              <MoreButton disabled={!selected} pressed={materialAction === "history"} onClick={() => toggle("history")}>
                History
              </MoreButton>
              <MoreButton pressed={action === "note"} onClick={() => toggle("note")} testId="cell-action-note">
                Note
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
                  ? "New goods. On hand increases. Stock already in the warehouse uses Place material."
                  : materialAction === "return"
                    ? "Returned onto this cell. On hand increases too."
                    : issuePreset?.reference === MAP_REMOVE_REFERENCE
                      ? "Removes the goods and issues them. On hand decreases. Keep reference and notes separate."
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
              onHand={fromCents(onHandCents(state, selected.materialId))}
              located={locatedQuantity(placements, selected.materialId)}
              supplierIds={materialSupplierIds(state.supplierProducts, state.suppliers, selected.materialId)}
              suppliers={state.suppliers}
              onSave={async (quantity, notes, issue, chosenSupplier) => {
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
                    toast.error(`Issued, but the cell quantity was not updated. (${saved.error})`);
                    return;
                  }
                  toast.success(quantity > 0 ? "Issued" : `Issued from ${displayStoredText(cell.code)}`);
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
                    const supplier = receiptSupplierId(
                      materialSupplierIds(state.supplierProducts, state.suppliers, selected.materialId),
                      chosenSupplier,
                    );
                    if (!supplier.ok) {
                      setBusy(false);
                      toast.error(supplier.error);
                      return;
                    }
                    const posted = await postMovement({
                      type: "receipt",
                      materialId: selected.materialId,
                      quantity: formatQty(split.receipt),
                      operator: defaultOperatorName(state.employees),
                      jobNumber: "",
                      recipient: "",
                      supplierId: supplier.supplierId,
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
                      split.receipt > 0 ? `Received, but the cell quantity was not updated. Save again. It will not receipt twice. (${saved.error})` : saved.error,
                    );
                    return;
                  }
                  toast.success(split.receipt > 0 ? `Quantity updated. Receipt ${formatQty(split.receipt)}` : "Cell quantity updated");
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
                toast.success("Cell quantity updated");
                setAction(null);
              }}
            />
          ) : null}
          {selected && material && materialAction === "move" ? (
            <MoveForm
              placement={selected}
              unitCode={material.unit}
              codes={locations.map((location) => location.code).filter((code) => code !== cell.code && !isRecyclingBinCode(code))}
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
                toast.success(`Moved to ${displayStoredText(toCode)}`);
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
                  toast.success("Quantity unchanged");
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
                  toast.error(result.errors.form ?? result.errors.quantity ?? result.errors.reference ?? "Could not save the stocktake");
                  return;
                }
                toast.success(diff > 0 ? "Stocktake in saved" : "Stocktake out saved");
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
  const name = material ? materialName(material) || material.sku : "Missing material";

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
          Here {formatQty(placement.quantity)}
          {unit ? ` ${unit.label}` : ""}
        </span>
        {material && unplaced > 0 ? (
          <span className="mt-0.5 block text-xs text-[#8a4b16]">
            {formatQty(fromCents(unplaced))} {unit?.label} unlocated
          </span>
        ) : null}
        {material && unplaced < 0 ? (
          <span className="mt-0.5 block text-xs text-[#8a4b16]">
            Located total is {formatQty(fromCents(-unplaced))} {unit?.label} above on hand
          </span>
        ) : null}
        {placement.notes ? <span className="mt-0.5 block text-xs text-[#5d6e7c]">{displayStoredText(placement.notes)}</span> : null}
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

function RecyclingBinSheet({
  cell,
  desktop,
  onClose,
}: {
  cell: StorageLocation;
  desktop: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={desktop ? "right" : "bottom"}
        data-testid="cell-detail"
        data-location-cell={cell.code}
        data-locked="recycling-bin"
        className={cn("z-[70] gap-0 overflow-hidden bg-white p-0", desktop ? "sm:max-w-none" : "rounded-t-2xl")}
        style={desktop ? { width: "min(28rem, 100vw)" } : { maxHeight: "92dvh" }}
      >
        <SheetHeader className="border-b border-[#d5dee6] pr-12">
          <SheetTitle>{displayStoredText(cell.code)}</SheetTitle>
          <SheetDescription>{RECYCLING_BIN_LABEL}</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  );
}

function LocationNoteForm({ cell, onClose }: { cell: StorageLocation; onClose: () => void }) {
  const { saveLocationNote } = useLocations();
  const [draft, setDraft] = useState(() => displayStoredText(cell.notes));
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
    toast.success(next.trim() ? "Note saved" : "Note cleared");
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
        placeholder="Location note. A cell can be empty."
        aria-label="Location note"
        data-testid="location-note-input"
        maxLength={80}
        className="h-10 bg-white"
        autoFocus
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-9" disabled={busy} data-testid="location-note-save">
          Save
        </Button>
        {hasNote ? (
          <Button type="button" variant="outline" className="h-9 bg-white" disabled={busy} onClick={() => void save("")}>
            Clear
          </Button>
        ) : null}
        <Button type="button" variant="outline" className="h-9 bg-white" disabled={busy} onClick={onClose}>
          Cancel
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
  const [supplierId, setSupplierId] = useState("");
  const [busy, setBusy] = useState(false);
  const supplierCodes = useMemo(() => supplierCodesByMaterial(state.supplierProducts), [state.supplierProducts]);
  const needle = query.trim();
  const matches: Material[] = [];
  let more = false;
  if (needle) {
    for (const material of state.materials) {
      if (
        excludeIds.has(material.id) ||
        !materialMatchesQuery(material, needle, supplierCodes.get(material.id) ?? "", specSearchText(material.specs))
      )
        continue;
      if (matches.length >= 8) {
        more = true;
        break;
      }
      matches.push(material);
    }
  }
  const picked = pickedId ? state.materials.find((item) => item.id === pickedId) : undefined;
  const pickedSuppliers = picked ? materialSupplierIds(state.supplierProducts, state.suppliers, picked.id) : [];
  const parsedPick = picked ? parseQuantity(quantity, picked.unit, "movement") : null;
  const pickReceipt =
    picked && parsedPick?.ok
      ? planCellIncrease(
          fromCents(onHandCents(state, picked.id)),
          locatedQuantity(placements, picked.id),
          parsedPick.value,
        ).receipt
      : 0;

  function choose(material: Material) {
    const onHand = onHandCents(state, material.id);
    const located = placements.reduce((sum, item) => (item.materialId === material.id ? sum + toCents(item.quantity) : sum), 0);
    const unplaced = onHand - located;
    setPickedId(material.id);
    setQuantity(unplaced > 0 ? formatQty(fromCents(unplaced)) : "");
    setSupplierId("");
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
      const supplier = receiptSupplierId(materialSupplierIds(state.supplierProducts, state.suppliers, picked.id), supplierId);
      if (!supplier.ok) {
        setBusy(false);
        toast.error(supplier.error);
        return;
      }
      const posted = await postMovement({
        type: "receipt",
        materialId: picked.id,
        quantity: formatQty(split.receipt),
        operator: defaultOperatorName(state.employees),
        jobNumber: "",
        recipient: "",
        supplierId: supplier.supplierId,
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
      toast.error(split.receipt > 0 ? `Received, but it was not placed. Place again. It will not receipt twice. (${result.error})` : result.error);
      return;
    }
    const placedOn = displayStoredText(locationCode);
    if (split.receipt <= 0) toast.success(`Placed on ${placedOn}`);
    else if (toCents(split.receipt) === toCents(parsed.value)) toast.success(`Placed on ${placedOn}. Receipt ${formatQty(split.receipt)}`);
    else toast.success(`Placed on ${placedOn}. Receipt ${formatQty(split.receipt)} of it`);
    onAdded();
  }

  return (
    <div className="mt-3 grid gap-2">
      <p className="text-[11px] leading-4 text-muted-foreground">Unlocated stock goes on this cell first. Only the extra quantity is received. Operator Jack Li. Returns from a job use Return.</p>
      <ScanSearchField
        value={query}
        onChange={setQuery}
        materials={state.materials}
        offers={state.supplierProducts}
        autoFocus
        clearOnScan
        onScan={(material) => {
          if (excludeIds.has(material.id)) {
            toast.error("That material is already on this cell.");
            return;
          }
          choose(material);
        }}
        ariaLabel={`Scan or search materials on ${displayStoredText(locationCode)}`}
        inputClassName="h-11"
      />
      <Input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Notes (optional)"
        aria-label="Location note"
        maxLength={80}
        className="h-10 bg-white"
      />
      {needle && matches.length === 0 ? <p className="text-xs text-muted-foreground">No matching materials.</p> : null}
      {picked ? (
        <div className="grid gap-2 rounded-md bg-white p-2 ring-1 ring-[#d5dee6]">
          <p className="text-sm font-medium text-[#1c3144]">{materialName(picked) || picked.sku}</p>
          <Input
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            aria-label="Quantity"
            inputMode="decimal"
            className="h-9 bg-white tabular-nums"
          />
          {pickReceipt > 0 ? (
            <ReceiptSupplier
              supplierIds={pickedSuppliers}
              suppliers={state.suppliers}
              value={supplierId}
              onChange={setSupplierId}
            />
          ) : null}
          <Button type="button" className="h-9" disabled={busy} onClick={() => void add()}>
            Place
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
                {materialName(material) || material.sku}
                {material.active ? "" : " · Inactive"}
              </span>
              <span className="block text-xs text-muted-foreground">
                {material.sku} · On hand {formatQty(fromCents(onHandCents(state, material.id)))} {getUnit(material.unit).label}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {more ? <p className="text-xs text-muted-foreground">More matches. Narrow the search.</p> : null}
      <Button type="button" variant="outline" className="h-9 bg-white" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}

function ReceiptSupplier({
  supplierIds,
  suppliers,
  value,
  onChange,
}: {
  supplierIds: string[];
  suppliers: Supplier[];
  value: string;
  onChange: (supplierId: string) => void;
}) {
  if (supplierIds.length === 0) return null;
  if (supplierIds.length === 1) {
    return <p className="text-[11px] leading-4 text-[#1c3144]">Supplier {supplierName(suppliers, supplierIds[0])}</p>;
  }
  return (
    <OptionSelect
      label="Supplier"
      value={value || "choose"}
      onChange={(next) => onChange(next === "choose" ? "" : next)}
      options={[
        { value: "choose", label: "Choose a supplier" },
        ...supplierIds.map((id) => ({ value: id, label: supplierName(suppliers, id) })),
      ]}
    />
  );
}

function EditForm({
  placement,
  unitCode,
  employees,
  operatorName,
  busy,
  onClose,
  onHand,
  located,
  supplierIds,
  suppliers,
  onSave,
}: {
  placement: MaterialPlacement;
  unitCode: string;
  employees: Employee[];
  operatorName: string;
  busy: boolean;
  onClose: () => void;
  onHand: number;
  located: number;
  supplierIds: string[];
  suppliers: Supplier[];
  onSave: (quantity: number, notes: string, issue: IssueFields | null, supplierId: string) => Promise<void>;
}) {
  const [quantity, setQuantity] = useState(formatQty(placement.quantity));
  const [notes, setNotes] = useState(() => displayStoredText(placement.notes));
  const [jobNumber, setJobNumber] = useState("");
  const [recipient, setRecipient] = useState("");
  const [reference, setReference] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const parsed = parseQuantity(quantity, unitCode, "count");
  const decreasing = parsed.ok && toCents(parsed.value) < toCents(placement.quantity);
  const increase = parsed.ok ? fromCents(toCents(parsed.value) - toCents(placement.quantity)) : 0;
  const receipt = increase > 0 ? planCellIncrease(onHand, located, increase).receipt : 0;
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
          setError("A lower quantity is an issue. Enter the job and recipient.");
          return;
        }
        if (receipt > 0 && supplierIds.length > 1 && !supplierIds.includes(supplierId)) {
          setError("Choose a supplier.");
          return;
        }
        setError(null);
        void onSave(
          parsed.value,
          notes,
          decreasing ? { jobNumber, recipient, reference } : null,
          supplierId,
        );
      }}
    >
      <Input value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-label="Quantity on this cell" className="h-9 bg-white tabular-nums" inputMode="decimal" />
      <Input value={notes} onChange={(event) => setNotes(event.target.value)} aria-label="Location note" placeholder="Location note (optional)" maxLength={80} className="h-9 bg-white" />
      {decreasing ? (
        <>
          <Input value={jobNumber} onChange={(event) => setJobNumber(event.target.value)} aria-label="Job" placeholder="Job" className="h-9 bg-white" />
          <EmployeeNameSelect
            label="Recipient"
            value={recipient}
            onChange={setRecipient}
            employees={employees}
            placeholder="Select recipient"
          />
          <Input
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            aria-label="Reference"
            placeholder="Reference (optional)"
            maxLength={80}
            className="h-9 bg-white"
          />
          <p className="text-[11px] leading-4 text-muted-foreground">The reduction is issued. Operator {displayStoredText(operatorName)}. Do not copy the location note into the reference or the movement notes.</p>
        </>
      ) : (
        <p className="text-[11px] leading-4 text-muted-foreground">A higher quantity uses unlocated stock first. Only the extra is a receipt. A job return uses Return. Operator {displayStoredText(operatorName)}.</p>
      )}
      {receipt > 0 ? (
        <ReceiptSupplier supplierIds={supplierIds} suppliers={suppliers} value={supplierId} onChange={setSupplierId} />
      ) : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" className="h-8 px-3" disabled={busy}>Save</Button>
        <Button type="button" variant="outline" className="h-8 bg-white" onClick={onClose}>Cancel</Button>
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
    return codes
      .filter((code) => !needle || code.toLowerCase().includes(needle) || displayStoredText(code).toLowerCase().includes(needle))
      .slice(0, 8);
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
          setError(`Only ${formatQty(placement.quantity)} on this cell.`);
          return;
        }
        const typed = query.trim();
        const toCode = codes.find((code) => code === typed || displayStoredText(code) === typed);
        if (!toCode) {
          setError("Pick a cell from the list.");
          return;
        }
        setError(null);
        void onSave(parsed.value, toCode);
      }}
    >
      <Input value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-label="Quantity to move" className="h-9 bg-white tabular-nums" inputMode="decimal" />
      <Input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Destination" placeholder="Destination, e.g. C2-3" className="h-9 bg-white" />
      <ul className="grid gap-1">
        {matches.map((code) => (
          <li key={code}>
            <button type="button" className="w-full rounded-md bg-white px-2 py-1 text-left text-xs ring-1 ring-[#d5dee6]" onClick={() => setQuery(displayStoredText(code))}>
              {displayStoredText(code)}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-muted-foreground">Changes the cell only. On hand stays the same.</p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" className="h-8 px-3" disabled={busy}>Move</Button>
        <Button type="button" variant="outline" className="h-8 bg-white" onClick={onClose}>Cancel</Button>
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
      <Input value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-label="Counted quantity" className="h-9 bg-white tabular-nums" inputMode="decimal" />
      <p className="text-[11px] leading-4 text-muted-foreground">
        If the count differs, the extra is stocktake in and the shortfall is stocktake out. Operator {displayStoredText(operator)}. No recipient.
      </p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" className="h-8 px-3" disabled={busy}>Save</Button>
        <Button type="button" variant="outline" className="h-8 bg-white" onClick={onClose}>Cancel</Button>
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
  if (rows.length === 0) return <p className="mt-3 text-xs text-muted-foreground">No history for this cell.</p>;
  return (
    <ul className="mt-3 grid gap-1">
      {rows.map((row) => (
        <li key={row.id} className="text-xs text-[#1c3144]">
          <span className="text-muted-foreground">{formatMelbourneTime(row.at)}</span> {movementTypeLabel(row.type)}{" "}
          {row.type === "issue" ? "−" : "+"}
          {formatQty(row.quantity)} {unit}
          {row.reference ? ` · ${displayStoredText(row.reference)}` : ""}
        </li>
      ))}
    </ul>
  );
}
