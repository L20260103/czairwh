import { useState } from "react";

import { CellDetailSheet } from "@/components/CellDetailSheet";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { displayStoredText, materialName } from "@/lib/format";
import { formatQty } from "@/lib/inventory/inventory";
import { cellAt, columnKeys, isRecyclingBinCode, kPipeCells, K_PIPE_LABEL, levelsDescending, RECYCLING_BIN_LABEL, type MaterialPlacement, type StorageLocation } from "@/lib/inventory/locations";
import { getUnit } from "@/lib/inventory/units";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

export function BaySheet({
  bay,
  locations,
  placements,
  highlighted,
  activeCode,
  desktop,
  onClose,
}: {
  bay: string;
  locations: StorageLocation[];
  placements: MaterialPlacement[];
  highlighted: Set<string> | null;
  activeCode: string | null;
  desktop: boolean;
  onClose: () => void;
}) {
  const cells = locations.filter((location) => location.bay === bay).sort((a, b) => a.sort - b.sort);
  const zone = cells[0]?.zone ?? "";
  const shelf = bay.startsWith("S");
  const [openCode, setOpenCode] = useState<string | null>(null);
  const byCode = new Map<string, MaterialPlacement[]>();
  for (const placement of placements) {
    const list = byCode.get(placement.locationCode);
    if (list) list.push(placement);
    else byCode.set(placement.locationCode, [placement]);
  }
  const openCell = openCode ? cells.find((cell) => cell.code === openCode) : undefined;
  const pipe = kPipeCells(cells);
  const openingPipe = Boolean(openCell && pipe?.some((cell) => cell.code === openCell.code));

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && onClose()}>
        <SheetContent
          side={desktop ? "right" : "bottom"}
          data-testid="bay-sheet"
          data-bay={bay}
          className={cn("gap-0 overflow-hidden bg-white p-0", desktop ? "sm:max-w-none" : "rounded-t-2xl")}
          style={desktop ? { width: "min(34rem, 100vw)" } : { maxHeight: "85dvh" }}
        >
          <SheetHeader className="border-b border-[#d5dee6] pr-12">
            <SheetTitle>{shelf ? displayStoredText(bay) : `Bay ${displayStoredText(bay)}`}</SheetTitle>
            <SheetDescription>
              {displayStoredText(zone)}
              {zone ? " · " : ""}
              Front view. Upper levels at the top.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {cells.length === 0 ? (
              <p className="text-sm text-muted-foreground">This bay has no cells.</p>
            ) : (
              <FrontView
                cells={cells}
                byCode={byCode}
                highlighted={highlighted}
                activeCode={activeCode}
                onOpen={setOpenCode}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
      {openCell ? (
        <CellDetailSheet
          key={openingPipe ? "K1-2+K2-2" : openCell.code}
          cell={openingPipe && pipe ? pipe[0] : openCell}
          items={openingPipe && pipe ? pipe.flatMap((cell) => byCode.get(cell.code) ?? []) : (byCode.get(openCell.code) ?? [])}
          title={openingPipe ? K_PIPE_LABEL : undefined}
          noteCodes={openingPipe && pipe ? pipe.map((cell) => cell.code) : undefined}
          desktop={desktop}
          onClose={() => setOpenCode(null)}
        />
      ) : null}
    </>
  );
}

function FrontView({
  cells,
  byCode,
  highlighted,
  activeCode,
  onOpen,
}: {
  cells: StorageLocation[];
  byCode: Map<string, MaterialPlacement[]>;
  highlighted: Set<string> | null;
  activeCode: string | null;
  onOpen: (code: string) => void;
}) {
  const cols = columnKeys(cells);
  const levels = levelsDescending(cells);
  const single = cols.length === 1 && cols[0] == null;

  if (single) {
    return (
      <div className="grid gap-3">
        {levels.map((level) => {
          const cell = cellAt(cells, null, level);
          if (!cell) return null;
          return (
            <div key={cell.code}>
              <p className="mb-1 text-xs text-muted-foreground">Level {level}</p>
              <LocationCell
                cell={cell}
                items={byCode.get(cell.code) ?? []}
                highlighted={highlighted?.has(cell.code) ?? false}
                active={cell.code === activeCode}
                onOpen={onOpen}
              />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `auto repeat(${cols.length}, minmax(0, 1fr))` }}>
      <div />
      {cols.map((col) => (
        <div key={String(col)} className="pb-1 text-center text-xs text-muted-foreground">
          {col == null ? "" : `Col ${col}`}
        </div>
      ))}
      {levels.map((level) => (
        <LevelRow
          key={level}
          level={level}
          cols={cols}
          cells={cells}
          byCode={byCode}
          highlighted={highlighted}
          activeCode={activeCode}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}

function LevelRow({
  level,
  cols,
  cells,
  byCode,
  highlighted,
  activeCode,
  onOpen,
}: {
  level: number;
  cols: Array<number | null>;
  cells: StorageLocation[];
  byCode: Map<string, MaterialPlacement[]>;
  highlighted: Set<string> | null;
  activeCode: string | null;
  onOpen: (code: string) => void;
}) {
  return (
    <>
      <div className="pt-2 text-xs whitespace-nowrap text-muted-foreground">Level {level}</div>
      {cols.map((col) => {
        const cell = cellAt(cells, col, level);
        if (!cell) return <div key={`${col}-${level}`} />;
        const pipe = kPipeCells(cells);
        if (pipe && cell.code === pipe[1].code) return null;
        if (pipe && cell.code === pipe[0].code) {
          const items = pipe.flatMap((slot) => byCode.get(slot.code) ?? []);
          return (
            <LocationCell
              key="K1-2+K2-2"
              cell={pipe[0]}
              label={K_PIPE_LABEL}
              note={pipe.find((slot) => slot.notes.trim())?.notes ?? ""}
              span={2}
              codes={pipe.map((slot) => slot.code)}
              items={items}
              highlighted={pipe.some((slot) => highlighted?.has(slot.code))}
              active={pipe.some((slot) => slot.code === activeCode)}
              onOpen={onOpen}
            />
          );
        }
        return (
          <LocationCell
            key={cell.code}
            cell={cell}
            items={byCode.get(cell.code) ?? []}
            highlighted={highlighted?.has(cell.code) ?? false}
            active={cell.code === activeCode}
            onOpen={onOpen}
          />
        );
      })}
    </>
  );
}

function LocationCell({
  cell,
  items,
  highlighted,
  active,
  onOpen,
  label,
  note: noteOverride,
  span,
  codes,
}: {
  cell: StorageLocation;
  items: MaterialPlacement[];
  highlighted: boolean;
  active: boolean;
  onOpen: (code: string) => void;
  label?: string;
  note?: string;
  span?: number;
  codes?: string[];
}) {
  const { state } = useInventory();
  const filled = items.length > 0;
  const lockedBin = isRecyclingBinCode(cell.code);
  const note = lockedBin ? RECYCLING_BIN_LABEL : (noteOverride ?? cell.notes).trim();
  const shownCodes = codes ?? [cell.code];

  return (
    <button
      type="button"
      data-testid="location-cell"
      data-location-cell={shownCodes.join("+")}
      data-location-note={note}
      data-locked={lockedBin ? "recycling-bin" : undefined}
      onClick={() => onOpen(cell.code)}
      style={span && span > 1 ? { gridColumn: `span ${span}` } : undefined}
      className={cn(
        "min-h-16 min-w-0 rounded-lg border p-2 text-left",
        filled ? "border-[#e2b48a] bg-[#f8eadb]" : "border-[#d5dee6] bg-white",
        active ? "ring-2 ring-[#143044]" : highlighted ? "ring-2 ring-[#1f5f78]" : "",
      )}
    >
      <p className="font-semibold break-words text-[#1c3144]">{displayStoredText(label ?? cell.code)}</p>
      {items.map((item) => {
        const material = state.materials.find((entry) => entry.id === item.materialId);
        const name = material ? materialName(material) || material.sku : "Unknown material";
        const unit = material ? getUnit(material.unit).label : "";
        return (
          <p key={item.id} className="mt-1 text-xs leading-4 text-[#1c3144]">
            <span className="line-clamp-2">{name}</span>
            <span className="tabular-nums text-[#5d6e7c]">
              {formatQty(item.quantity)}
              {unit ? ` ${unit}` : ""}
            </span>
          </p>
        );
      })}
      {note ? (
        <p className="mt-1 text-xs leading-4 break-words whitespace-normal text-[#1c3144]" data-testid="location-note">
          {lockedBin ? RECYCLING_BIN_LABEL : displayStoredText(note)}
        </p>
      ) : null}
    </button>
  );
}
