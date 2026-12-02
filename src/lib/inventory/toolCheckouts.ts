import type { ToolCheckout } from "./types";

export interface ToolCheckoutDraft {
  toolName: string;
  employeeId: string;
  date: string;
  time: string;
  job: string;
  note: string;
  operator: string;
}

export type ToolCheckoutErrors = Partial<Record<keyof ToolCheckoutDraft | "form", string>>;

const ZONE = "Australia/Sydney";

export function emptyToolCheckoutDraft(operator = "", now = new Date()): ToolCheckoutDraft {
  const parts = sydneyParts(now);
  return {
    toolName: "",
    employeeId: "",
    date: `${parts.day}/${parts.month}/${parts.year}`,
    time: `${parts.hour}:${parts.minute}`,
    job: "",
    note: "",
    operator,
  };
}

function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function keepLines(value: string): string {
  return value.replace(/^\s+|\s+$/g, "").replace(/\r\n/g, "\n");
}

export function sydneyParts(value: Date): { day: string; month: string; year: string; hour: string; minute: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { day: get("day"), month: get("month"), year: get("year"), hour: get("hour"), minute: get("minute") };
}

export function formatSydney(iso: string): string {
  const parts = sydneyParts(new Date(iso));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

export function sydneyDateKey(iso: string): string {
  const parts = sydneyParts(new Date(iso));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Interpret a Sydney wall-clock time as a UTC instant. */
export function sydneyLocalToIso(dateAu: string, time: string): string {
  const match = dateAu.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match || !/^\d{2}:\d{2}$/.test(time)) return "";
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const [hour, minute] = time.split(":").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return "";
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let utc = desired;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(utc)).map((part) => [part.type, part.value]));
    const shown = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
    const diff = desired - shown;
    if (diff === 0) return new Date(utc).toISOString();
    utc += diff;
  }
  return "";
}

export function formatOutDuration(fromIso: string, until: Date): string {
  const minutes = Math.max(0, Math.floor((until.getTime() - new Date(fromIso).getTime()) / 60000));
  const days = Math.floor(minutes / (60 * 24));
  const hours = Math.floor((minutes % (60 * 24)) / 60);
  const rest = minutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${rest}m`;
  return `${rest}m`;
}

export function validateToolCheckout(
  draft: ToolCheckoutDraft,
): { ok: true; value: { toolName: string; employeeId: string; checkedOutAt: string; job: string; note: string; operator: string } } | { ok: false; errors: ToolCheckoutErrors } {
  const errors: ToolCheckoutErrors = {};
  const toolName = clean(draft.toolName);
  const operator = clean(draft.operator);
  const job = clean(draft.job);
  const note = keepLines(draft.note);
  const checkedOutAt = sydneyLocalToIso(draft.date, draft.time);
  if (!toolName) errors.toolName = "Enter the tool.";
  else if (toolName.length > 80) errors.toolName = "Tool name must be 80 characters or fewer.";
  if (!draft.employeeId) errors.employeeId = "Choose who has it.";
  if (!checkedOutAt) errors.date = "Enter the time as dd/mm/yyyy and HH:mm.";
  if (job.length > 80) errors.job = "Job must be 80 characters or fewer.";
  if (note.length > 500) errors.note = "Note must be 500 characters or fewer.";
  if (!operator) errors.operator = "Choose who recorded it.";
  else if (operator.length > 40) errors.operator = "Name must be 40 characters or fewer.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { toolName, employeeId: draft.employeeId, checkedOutAt, job, note, operator } };
}

export function validateReturnTime(date: string, time: string, checkedOutAt: string): { ok: true; returnedAt: string } | { ok: false; error: string } {
  const returnedAt = sydneyLocalToIso(date, time);
  if (!returnedAt) return { ok: false, error: "Enter the return time as dd/mm/yyyy and HH:mm." };
  if (new Date(returnedAt).getTime() < new Date(checkedOutAt).getTime()) {
    return { ok: false, error: "The return is before it was taken." };
  }
  return { ok: true, returnedAt };
}

export function previousToolNames(rows: ToolCheckout[]): string[] {
  const names = new Set<string>();
  for (const row of rows) {
    const name = row.toolName.trim();
    if (name) names.add(name);
  }
  return [...names].sort((a, b) => a.localeCompare(b, "en"));
}
