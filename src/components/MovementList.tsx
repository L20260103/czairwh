import { useState } from "react";

import { MovementEditDialog } from "@/components/MovementEditDialog";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { displayStoredText, formatJobText, formatMelbourneTime, formatPersonText, joinMeta, materialName, movementTypeLabel } from "@/lib/format";
import { supplierName } from "@/lib/inventory/catalog";
import { formatQty } from "@/lib/inventory/inventory";
import type { DerivedMovement, Material, MovementType, Supplier } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { cn } from "@/lib/utils";

function typePill(type: MovementType): string {
  switch (type) {
    case "receipt":
      return "bg-[#e7f6ee] text-[#1f7a45]";
    case "issue":
      return "bg-[#e7f4fb] text-[#0071e3]";
    default:
      return "bg-[#fff4e5] text-[#9a5b12]";
  }
}

/** 出库显示「−」，入库和退库显示「+」。 */
function signedQty(type: MovementType, quantity: number): string {
  const text = formatQty(quantity);
  return type === "issue" ? `−${text}` : `+${text}`;
}

/** Extra line for an issue or a return. Receipts stay as they are. */
function MovementContext({
  type,
  jobNumber,
  recipient,
  prominent = false,
}: {
  type: MovementType;
  jobNumber: string;
  recipient: string;
  prominent?: boolean;
}) {
  const className = prominent
    ? "mt-2 text-sm leading-5 break-words"
    : "mt-1 text-xs leading-4 break-words";
  if (type === "issue") {
    return (
      <p className={className} data-testid="movement-context">
        <span className="text-muted-foreground">Job </span>
        <span className="text-[#1c3144]">{formatJobText(jobNumber)}</span>
      </p>
    );
  }
  if (type === "return") {
    if (prominent) {
      return (
        <div className={className} data-testid="movement-context">
          <p>
            <span className="text-muted-foreground">Returned by </span>
            <span className="text-[#1c3144]">{formatPersonText(recipient)}</span>
          </p>
          <p>
            <span className="text-muted-foreground">From </span>
            <span className="text-[#1c3144]">{formatJobText(jobNumber)}</span>
          </p>
        </div>
      );
    }
    return (
      <p className={className} data-testid="movement-context">
        <span className="text-muted-foreground">Returned by </span>
        <span className="text-[#1c3144]">{formatPersonText(recipient)}</span>
        <span className="text-muted-foreground"> · From </span>
        <span className="text-[#1c3144]">{formatJobText(jobNumber)}</span>
      </p>
    );
  }
  return null;
}

/** Person shown in the dashboard By column: recipient for an issue or return, otherwise the operator. */
function movementBy(row: DerivedMovement): { primary: string; secondary: string } {
  const operator = formatPersonText(row.operator);
  const recipient = formatPersonText(row.recipient);
  if (row.type === "receipt") return { primary: operator, secondary: "" };
  const primary = recipient !== "—" ? recipient : operator;
  const secondary = operator !== "—" && operator !== primary ? operator : "";
  return { primary, secondary };
}

function movementNote(row: DerivedMovement): string {
  return [displayStoredText(row.reference).trim(), displayStoredText(row.notes).trim()].filter(Boolean).join(" · ");
}

function ByLine({ row }: { row: DerivedMovement }) {
  const by = movementBy(row);
  return (
    <div>
      <div className="break-words">{by.primary}</div>
      {by.secondary ? <div className="text-xs text-muted-foreground">{by.secondary}</div> : null}
    </div>
  );
}

/** Dashboard recent movements: one fact per column, and a stacked card on a phone. */
function SummaryMovements({
  rows,
  materials,
}: {
  rows: DerivedMovement[];
  materials: Material[];
}) {
  const materialById = new Map(materials.map((material) => [material.id, material]));
  return (
    <>
      <div className="hidden lg:block">
        <Table aria-label="Recent movements" className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[14%]">Time</TableHead>
              <TableHead className="w-[10%]">Type</TableHead>
              <TableHead className="w-[22%]">Material</TableHead>
              <TableHead className="w-[10%]">Qty</TableHead>
              <TableHead className="w-[14%]">By</TableHead>
              <TableHead className="w-[14%]">Job</TableHead>
              <TableHead className="w-[16%]">Notes</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const material = materialById.get(row.materialId);
              const unitLabel = material ? getUnit(material.unit).label : "";
              const note = movementNote(row);
              return (
                <TableRow key={row.id}>
                  <TableCell className="text-muted-foreground">{formatMelbourneTime(row.at)}</TableCell>
                  <TableCell>
                    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", typePill(row.type))}>
                      {movementTypeLabel(row.type)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{material ? materialName(material) : "Missing material"}</div>
                    <div className="text-xs text-muted-foreground">{material?.sku || "—"}</div>
                  </TableCell>
                  <TableCell className="font-medium whitespace-nowrap tabular-nums text-[#2b2b2b]">
                    {signedQty(row.type, row.quantity)} {unitLabel}
                  </TableCell>
                  <TableCell>
                    <ByLine row={row} />
                  </TableCell>
                  <TableCell className="break-words">{formatJobText(row.jobNumber)}</TableCell>
                  <TableCell className="break-words text-muted-foreground">{note || "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ul className="grid lg:hidden">
        {rows.map((row) => {
          const material = materialById.get(row.materialId);
          const unitLabel = material ? getUnit(material.unit).label : "";
          const note = movementNote(row);
          return (
            <li key={row.id} className="max-w-full border-b border-[#eef3f7] py-2 last:border-0 md:py-3">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", typePill(row.type))}>
                    {movementTypeLabel(row.type)}
                  </span>
                  <p className="mt-1 font-medium">{material ? materialName(material) : "Missing material"}</p>
                  <p className="text-xs text-muted-foreground">{material?.sku || "—"}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatMelbourneTime(row.at)}</p>
                </div>
                <p className="app-phone-qty shrink-0 text-lg font-semibold whitespace-nowrap tabular-nums text-[#2b2b2b]">
                  {signedQty(row.type, row.quantity)}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">{unitLabel}</span>
                </p>
              </div>
              <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-xs md:mt-2">
                <div>
                  <dt className="text-muted-foreground">By</dt>
                  <dd>
                    <ByLine row={row} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Job</dt>
                  <dd className="break-words">{formatJobText(row.jobNumber)}</dd>
                </div>
              </dl>
              {note ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{note}</p> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** 流水列表：大屏用表格，小屏用卡片。compact 用于总览页。 */
export function MovementList({
  rows,
  materials,
  suppliers = [],
  compact = false,
  editable = false,
  summary = false,
}: {
  rows: DerivedMovement[];
  materials: Material[];
  suppliers?: Supplier[];
  compact?: boolean;
  /** 流水页可以改操作人、工单、领用、参考和备注。 */
  editable?: boolean;
  /** Dashboard: split job, person, and notes into their own columns. */
  summary?: boolean;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const materialById = new Map(materials.map((m) => [m.id, m]));
  const editing = editable ? rows.find((row) => row.id === editingId) : undefined;
  const editingMaterial = editing ? materialById.get(editing.materialId) : undefined;
  if (rows.length === 0) {
    return <p className="px-1 py-6 text-sm text-muted-foreground">No movements match.</p>;
  }
  if (summary) return <SummaryMovements rows={rows} materials={materials} />;
  return (
    <>
      <div className="hidden lg:block">
        <Table aria-label="Stock history" className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className={compact ? "w-[18%]" : "w-[12%]"}>Time</TableHead>
              <TableHead className={compact ? "w-[14%]" : "w-[7%]"}>Type</TableHead>
              <TableHead className={compact ? "w-[30%]" : "w-[22%]"}>Material</TableHead>
              <TableHead className={compact ? "w-[16%]" : "w-[9%]"}>Quantity</TableHead>
              <TableHead className={compact ? "w-[22%]" : "w-[12%]"}>Before → after</TableHead>
              {compact ? null : <TableHead className="w-[10%]">Operator</TableHead>}
              {compact ? null : <TableHead className="w-[14%]">Job / recipient</TableHead>}
              {compact ? null : <TableHead className="w-[14%]">Reference / notes</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const material = materialById.get(row.materialId);
              const unitLabel = material ? getUnit(material.unit).label : "";
              return (
                <TableRow key={row.id}>
                  <TableCell className="text-muted-foreground">
                    <div>{formatMelbourneTime(row.at)}</div>
                    {editable ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-1 h-8 bg-white"
                        onClick={() => setEditingId(row.id)}
                        aria-label={`Edit movement ${formatMelbourneTime(row.at)}`}
                      >
                        Edit
                      </Button>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", compact && "whitespace-nowrap", typePill(row.type))}>{movementTypeLabel(row.type)}</span>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">
                      {material ? materialName(material) : "Missing material"}
                    </div>
                    <div className="text-xs text-muted-foreground">{joinMeta([material?.sku])}</div>
                    {row.locationCode ? <div className="text-xs text-muted-foreground">Location {displayStoredText(row.locationCode)}</div> : null}
                    {compact ? <MovementContext type={row.type} jobNumber={row.jobNumber} recipient={row.recipient} /> : null}
                  </TableCell>
                  <TableCell className="font-medium whitespace-nowrap tabular-nums text-[#2b2b2b]">
                    {signedQty(row.type, row.quantity)} {unitLabel}
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {formatQty(row.derivedBefore)} → {formatQty(row.derivedAfter)} {unitLabel}
                  </TableCell>
                  {compact ? null : (
                    <TableCell>
                      <div>{displayStoredText(row.operator)}</div>
                    </TableCell>
                  )}
                  {compact ? null : (
                    <TableCell>
                      <div className="break-words">{formatJobText(row.jobNumber)}</div>
                      <div className="text-xs text-muted-foreground">
                        {row.type === "return" ? `Returned by ${formatPersonText(row.recipient)}` : formatPersonText(row.recipient)}
                      </div>
                    </TableCell>
                  )}
                  {compact ? null : (
                    <TableCell>
                      <div>{[row.supplierId ? supplierName(suppliers, row.supplierId) : "", displayStoredText(row.reference)].filter(Boolean).join(" · ") || "—"}</div>
                      <div className="text-xs text-muted-foreground">{displayStoredText(row.notes) || "—"}</div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ul className="app-inset-list max-w-full overflow-hidden rounded-2xl bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)] lg:hidden">
        {rows.map((row) => {
          const material = materialById.get(row.materialId);
          const unitLabel = material ? getUnit(material.unit).label : "";
          return (
            <li key={row.id} className="max-w-full border-t border-black/5 px-3 py-3 first:border-t-0">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", typePill(row.type))}>{movementTypeLabel(row.type)}</p>
                  <p className="mt-0.5 font-medium break-words">
                    {material ? materialName(material) : "Missing material"}
                  </p>
                  <p className="text-xs text-muted-foreground">{joinMeta([material?.sku])}</p>
                  {row.locationCode ? <p className="text-xs text-muted-foreground">Location {displayStoredText(row.locationCode)}</p> : null}
                  <MovementContext type={row.type} jobNumber={row.jobNumber} recipient={row.recipient} prominent />
                </div>
                <p className="app-phone-qty shrink-0 text-lg font-semibold whitespace-nowrap tabular-nums text-[#2b2b2b]">
                  {signedQty(row.type, row.quantity)}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">{unitLabel}</span>
                </p>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-muted-foreground">Change</dt>
                  <dd className="tabular-nums">
                    {formatQty(row.derivedBefore)} → {formatQty(row.derivedAfter)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Time (Melbourne)</dt>
                  <dd>{formatMelbourneTime(row.at)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Operator</dt>
                  <dd>{displayStoredText(row.operator)}</dd>
                </div>
                {row.type === "issue" || row.type === "return" ? null : (
                  <>
                    <div>
                      <dt className="text-muted-foreground">Job</dt>
                      <dd className="break-words">{formatJobText(row.jobNumber)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Recipient</dt>
                      <dd className="break-words">{formatPersonText(row.recipient)}</dd>
                    </div>
                  </>
                )}
                <div>
                  <dt className="text-muted-foreground">Reference</dt>
                  <dd>{displayStoredText(row.reference) || "—"}</dd>
                </div>
              </dl>
              {row.supplierId ? <p className="mt-2 text-xs text-muted-foreground">Supplier {supplierName(suppliers, row.supplierId)}</p> : null}
              {row.notes ? <p className="mt-2 text-xs leading-5 text-muted-foreground">{displayStoredText(row.notes)}</p> : null}
              {editable ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 h-10 w-full bg-white"
                  onClick={() => setEditingId(row.id)}
                  aria-label={`Edit movement ${formatMelbourneTime(row.at)}`}
                >
                  Edit
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {editing ? (
        <MovementEditDialog
          key={editing.id}
          movement={editing}
          material={editingMaterial}
          supplierLabel={editing.supplierId ? supplierName(suppliers, editing.supplierId) : ""}
          onClose={() => setEditingId(null)}
        />
      ) : null}
    </>
  );
}
