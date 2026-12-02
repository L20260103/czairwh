import type { CustomReceipt } from "./types";

export interface CustomReceiptDraft {
  poNumber: string;
  supplierId: string;
  jobText: string;
  description: string;
  quantity: string;
  receivedOn: string;
  operator: string;
  note: string;
  location: string;
}

export interface CustomIssueDraft {
  issuedOn: string;
  issuedJob: string;
  issuedTo: string;
  note: string;
}

export type CustomReceiptErrors = Partial<Record<keyof CustomReceiptDraft | "form", string>>;
export type CustomIssueErrors = Partial<Record<keyof CustomIssueDraft | "form", string>>;

export function emptyCustomReceiptDraft(operator = "", receivedOn = ""): CustomReceiptDraft {
  return {
    poNumber: "",
    supplierId: "",
    jobText: "",
    description: "",
    quantity: "1",
    receivedOn,
    operator,
    note: "",
    location: "",
  };
}

function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function validateCustomReceipt(draft: CustomReceiptDraft): { ok: true; value: Omit<CustomReceipt, "id" | "status" | "issuedOn" | "issuedJob" | "issuedTo"> } | { ok: false; errors: CustomReceiptErrors } {
  const errors: CustomReceiptErrors = {};
  const poNumber = clean(draft.poNumber);
  const description = clean(draft.description);
  const operator = clean(draft.operator);
  const quantity = Number(draft.quantity);
  if (!poNumber) errors.poNumber = "Enter the PO number.";
  else if (poNumber.length > 40) errors.poNumber = "PO number must be 40 characters or fewer.";
  if (!draft.supplierId) errors.supplierId = "Choose the supplier.";
  if (!description) errors.description = "Describe the custom item.";
  else if (description.length > 240) errors.description = "Description must be 240 characters or fewer.";
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 99999.99) errors.quantity = "Enter a quantity greater than 0.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.receivedOn)) errors.receivedOn = "Choose the date it was received.";
  if (!operator) errors.operator = "Choose who received it.";
  else if (operator.length > 40) errors.operator = "Name must be 40 characters or fewer.";
  if (clean(draft.jobText).length > 120) errors.jobText = "Job or site must be 120 characters or fewer.";
  if (clean(draft.note).length > 200) errors.note = "Note must be 200 characters or fewer.";
  if (clean(draft.location).length > 40) errors.location = "Location must be 40 characters or fewer.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      poNumber,
      supplierId: draft.supplierId,
      jobText: clean(draft.jobText),
      description,
      quantity,
      receivedOn: draft.receivedOn,
      operator,
      note: clean(draft.note),
      location: clean(draft.location),
    },
  };
}

export function validateCustomIssue(draft: CustomIssueDraft): { ok: true; value: Pick<CustomReceipt, "issuedOn" | "issuedJob" | "issuedTo" | "note"> } | { ok: false; errors: CustomIssueErrors } {
  const errors: CustomIssueErrors = {};
  const issuedJob = clean(draft.issuedJob);
  const issuedTo = clean(draft.issuedTo);
  if (!issuedJob) errors.issuedJob = "Enter the job or site it is going to.";
  else if (issuedJob.length > 120) errors.issuedJob = "Job or site must be 120 characters or fewer.";
  if (!issuedTo) errors.issuedTo = "Enter who took it.";
  else if (issuedTo.length > 40) errors.issuedTo = "Name must be 40 characters or fewer.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.issuedOn)) errors.issuedOn = "Choose the issue date.";
  if (clean(draft.note).length > 200) errors.note = "Note must be 200 characters or fewer.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { issuedOn: draft.issuedOn, issuedJob, issuedTo, note: clean(draft.note) } };
}

export function customReceiptHaystack(receipt: CustomReceipt, supplierName: string): string {
  return [receipt.poNumber, receipt.jobText, receipt.description, receipt.operator, receipt.location, receipt.issuedJob, receipt.issuedTo, supplierName]
    .join(" ")
    .toLowerCase();
}
