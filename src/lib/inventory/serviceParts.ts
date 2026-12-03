export const SERVICE_MANUFACTURERS = ["Daikin Australia", "Hisense"] as const;

export interface ServicePartLine {
  id: string;
  partName: string;
  partNumber: string;
  qty: number;
}

export interface ServicePartReceipt {
  id: string;
  poNumber: string;
  manufacturer: string;
  receivedAt: string;
  job: string;
  receivedBy: string;
  notes: string;
  createdAt: string;
  lines: ServicePartLine[];
}

export interface ServicePartLineDraft {
  key: string;
  partName: string;
  partNumber: string;
  qty: string;
}

export interface ServicePartDraft {
  poNumber: string;
  manufacturer: string;
  otherManufacturer: string;
  receivedOn: string;
  job: string;
  receivedBy: string;
  notes: string;
  lines: ServicePartLineDraft[];
}

export interface ServicePartErrors {
  poNumber?: string;
  manufacturer?: string;
  receivedOn?: string;
  lines?: string;
}

export function emptyLine(): ServicePartLineDraft {
  return { key: crypto.randomUUID(), partName: "", partNumber: "", qty: "1" };
}

export function emptyServiceDraft(today: string): ServicePartDraft {
  return {
    poNumber: "",
    manufacturer: SERVICE_MANUFACTURERS[0],
    otherManufacturer: "",
    receivedOn: today,
    job: "",
    receivedBy: "",
    notes: "",
    lines: [emptyLine(), emptyLine()],
  };
}

function auToIso(value: string): string {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return "";
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const check = new Date(`${iso}T00:00:00Z`);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() + 1 !== month || check.getUTCDate() !== day) return "";
  return iso;
}

export function isoToAu(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export function melbourneToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne" }).format(now);
}

export function partsSummary(count: number): string {
  return count === 1 ? "1 part" : `${count} parts`;
}

export function validateServiceDraft(draft: ServicePartDraft): { ok: true; poNumber: string; manufacturer: string; receivedAt: string; job: string; receivedBy: string; notes: string; lines: { partName: string; partNumber: string; qty: number }[] } | { ok: false; errors: ServicePartErrors } {
  const errors: ServicePartErrors = {};
  const poNumber = draft.poNumber.trim().replace(/\s+/g, " ");
  const manufacturer = (draft.manufacturer === "other" ? draft.otherManufacturer : draft.manufacturer).trim().replace(/\s+/g, " ");
  const receivedAt = auToIso(draft.receivedOn);
  if (!poNumber || poNumber.length > 40) errors.poNumber = "Enter the PO number.";
  if (!manufacturer || manufacturer.length > 80) errors.manufacturer = "Choose the manufacturer.";
  if (!receivedAt) errors.receivedOn = "Enter the date as dd/mm/yyyy.";
  const lines = draft.lines
    .map((line) => ({
      partName: line.partName.trim().replace(/\s+/g, " "),
      partNumber: line.partNumber.trim().replace(/\s+/g, " "),
      qty: Number(line.qty),
    }))
    .filter((line) => line.partName || line.partNumber);
  if (lines.length === 0 || lines.some((line) => !line.partName || !Number.isInteger(line.qty) || line.qty < 1 || line.qty > 9999)) {
    errors.lines = "Each part needs a name and a quantity of at least 1.";
  }
  if (Object.keys(errors).length > 0 || !receivedAt) return { ok: false, errors };
  return {
    ok: true,
    poNumber,
    manufacturer,
    receivedAt,
    job: draft.job.trim().slice(0, 160),
    receivedBy: draft.receivedBy.trim().slice(0, 40),
    notes: draft.notes.trim().slice(0, 500),
    lines,
  };
}
