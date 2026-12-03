import { supabase } from "@/lib/supabase/client";
import type { ServicePartLine, ServicePartReceipt } from "@/lib/inventory/serviceParts";

export type ServiceFailure = { ok: false; error: string };

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function mapLine(value: unknown): ServicePartLine {
  const row = value as Record<string, unknown>;
  const qty = typeof row.qty === "number" ? row.qty : Number(row.qty);
  return {
    id: text(row.id),
    partName: text(row.part_name),
    partNumber: text(row.part_number),
    qty: Number.isFinite(qty) ? qty : 1,
  };
}

export async function listServiceReceipts(): Promise<{ ok: true; receipts: ServicePartReceipt[] } | ServiceFailure> {
  const receipts = await supabase.from("service_part_receipts").select("id, po_number, manufacturer, received_at, job, received_by, notes, created_at").order("received_at", { ascending: false }).limit(500);
  if (receipts.error) return { ok: false, error: `Could not load service parts (${receipts.error.message})` };
  const lines = await supabase.from("service_part_lines").select("id, receipt_id, part_name, part_number, qty").limit(2000);
  if (lines.error) return { ok: false, error: `Could not load service parts (${lines.error.message})` };
  const byReceipt = new Map<string, ServicePartLine[]>();
  for (const line of lines.data ?? []) {
    const row = line as Record<string, unknown>;
    const receiptId = text(row.receipt_id);
    const list = byReceipt.get(receiptId) ?? [];
    list.push(mapLine(row));
    byReceipt.set(receiptId, list);
  }
  return {
    ok: true,
    receipts: (receipts.data ?? []).map((item) => {
      const row = item as Record<string, unknown>;
      const id = text(row.id);
      return {
        id,
        poNumber: text(row.po_number),
        manufacturer: text(row.manufacturer),
        receivedAt: text(row.received_at).slice(0, 10),
        job: text(row.job),
        receivedBy: text(row.received_by),
        notes: text(row.notes),
        createdAt: text(row.created_at),
        lines: byReceipt.get(id) ?? [],
      };
    }),
  };
}

export async function saveServiceReceipt(input: {
  id?: string;
  poNumber: string;
  manufacturer: string;
  receivedAt: string;
  job: string;
  receivedBy: string;
  notes: string;
  lines: { partName: string; partNumber: string; qty: number }[];
}): Promise<{ ok: true } | ServiceFailure> {
  const id = input.id ?? crypto.randomUUID();
  const header = {
    po_number: input.poNumber,
    manufacturer: input.manufacturer,
    received_at: input.receivedAt,
    job: input.job,
    received_by: input.receivedBy,
    notes: input.notes,
  };
  const saved = input.id
    ? await supabase.from("service_part_receipts").update(header).eq("id", id)
    : await supabase.from("service_part_receipts").insert({ id, ...header });
  if (saved.error) return { ok: false, error: `Could not save this delivery (${saved.error.message})` };
  if (input.id) {
    const removed = await supabase.from("service_part_lines").delete().eq("receipt_id", id);
    if (removed.error) return { ok: false, error: `Could not update the parts (${removed.error.message})` };
  }
  const inserted = await supabase.from("service_part_lines").insert(
    input.lines.map((line) => ({
      receipt_id: id,
      part_name: line.partName,
      part_number: line.partNumber,
      qty: line.qty,
    })),
  );
  if (inserted.error) return { ok: false, error: `Could not save the parts (${inserted.error.message})` };
  return { ok: true };
}
