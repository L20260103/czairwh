import type { PoReceipt } from "./types";

export interface PoReceiptDraft {
  poNumber: string;
  supplierId: string;
  jobNumber: string;
  siteAddress: string;
  receivedOn: string;
  orderedBy: string;
  operator: string;
  items: string;
  slipNote: string;
  location: string;
}

export type PoReceiptErrors = Partial<Record<keyof PoReceiptDraft | "form" | "photo", string>>;

export function emptyPoReceiptDraft(operator = "", receivedOn = ""): PoReceiptDraft {
  return {
    poNumber: "",
    supplierId: "",
    jobNumber: "",
    siteAddress: "",
    receivedOn,
    orderedBy: "",
    operator,
    items: "",
    slipNote: "",
    location: "",
  };
}

export function draftFromPoReceipt(receipt: PoReceipt): PoReceiptDraft {
  return {
    poNumber: receipt.poNumber,
    supplierId: receipt.supplierId,
    jobNumber: receipt.jobNumber,
    siteAddress: receipt.siteAddress,
    receivedOn: receipt.receivedOn,
    orderedBy: receipt.orderedBy,
    operator: receipt.operator,
    items: receipt.items,
    slipNote: receipt.slipNote,
    location: receipt.location,
  };
}

function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function keepLines(value: string): string {
  return value.replace(/^\s+|\s+$/g, "").replace(/\r\n/g, "\n");
}

export function validatePoReceipt(
  draft: PoReceiptDraft,
): { ok: true; value: Omit<PoReceipt, "id" | "photoPath" | "createdAt"> } | { ok: false; errors: PoReceiptErrors } {
  const errors: PoReceiptErrors = {};
  const poNumber = clean(draft.poNumber);
  const operator = clean(draft.operator);
  const orderedBy = clean(draft.orderedBy);
  const jobNumber = clean(draft.jobNumber);
  const siteAddress = clean(draft.siteAddress);
  const items = keepLines(draft.items);
  const slipNote = keepLines(draft.slipNote);
  const location = clean(draft.location);
  if (!poNumber) errors.poNumber = "Enter the PO number.";
  else if (poNumber.length > 40) errors.poNumber = "PO number must be 40 characters or fewer.";
  if (!jobNumber) errors.jobNumber = "Enter the job.";
  else if (jobNumber.length > 80) errors.jobNumber = "Job number must be 80 characters or fewer.";
  if (!orderedBy) errors.orderedBy = "Choose who ordered it.";
  else if (orderedBy.length > 40) errors.orderedBy = "Name must be 40 characters or fewer.";
  if (siteAddress.length > 160) errors.siteAddress = "Site address must be 160 characters or fewer.";
  if (items.length > 2000) errors.items = "Items must be 2,000 characters or fewer.";
  if (slipNote.length > 500) errors.slipNote = "The packing slip note must be 500 characters or fewer.";
  if (location.length > 160) errors.location = "Location must be 160 characters or fewer.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.receivedOn)) errors.receivedOn = "Choose the date it was received.";
  if (!operator) errors.operator = "Choose who received it.";
  else if (operator.length > 40) errors.operator = "Name must be 40 characters or fewer.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      poNumber,
      supplierId: draft.supplierId,
      jobNumber,
      siteAddress,
      receivedOn: draft.receivedOn,
      orderedBy,
      operator,
      items,
      slipNote,
      location,
    },
  };
}

export function poReceiptHaystack(receipt: PoReceipt, supplierName: string): string {
  return [receipt.poNumber, receipt.jobNumber, receipt.siteAddress, receipt.items, receipt.slipNote, receipt.location, receipt.orderedBy, receipt.operator, supplierName]
    .join(" ")
    .toLowerCase();
}

export function packingSlipFileError(file: File): string {
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
  if (file.type && !allowed.includes(file.type)) return "Use a JPEG, PNG, or WebP photo.";
  if (file.size > 5 * 1024 * 1024) return "The photo must be 5 MB or smaller.";
  return "";
}
