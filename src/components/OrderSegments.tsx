type OrderTab = "sent" | "receipts";

export function OrderSegments({ tab }: { tab: OrderTab }) {
  function choose(next: OrderTab) {
    if (next === tab) return;
    window.location.hash = next === "receipts" ? "#/orders?tab=receipts" : "#/orders?tab=sent";
  }

  return (
    <div className="order-segments mb-4" data-tab={tab} role="tablist" aria-label="Orders" data-testid="order-segments">
      <span className="order-segments-thumb" aria-hidden />
      <button type="button" role="tab" aria-selected={tab === "sent"} data-testid="order-tab-sent" onClick={() => choose("sent")}>
        Orders Sent
      </button>
      <button type="button" role="tab" aria-selected={tab === "receipts"} data-testid="order-tab-receipts" onClick={() => choose("receipts")}>
        Receipts
      </button>
    </div>
  );
}
