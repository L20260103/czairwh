import SwiftUI

struct OrdersView: View {
  @Environment(WarehouseSession.self) private var session
  @State private var filter: OrderFilter = .all
  @State private var selected: SupplierOrder?
  @State private var error: String?

  var body: some View {
    let rows = session.snapshot.orders.filter { WarehouseRules.orderMatches($0, filter: filter) }.sorted(by: WarehouseRules.compareOrders)
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "Orders")
        Text("Supplier orders. Nothing here changes stock.")
          .font(.subheadline)
          .foregroundStyle(Theme.secondary)
        ScrollView(.horizontal, showsIndicators: false) {
          HStack(spacing: 8) {
            ForEach(OrderFilter.allCases) { item in
              Button(item.label) { filter = item }
                .buttonStyle(.plain)
                .font(.subheadline.weight(.semibold))
                .padding(.horizontal, 12)
                .frame(minHeight: 36)
                .foregroundStyle(filter == item ? Color.white : Theme.ink)
                .background(filter == item ? Theme.accent : Color.white)
                .clipShape(Capsule())
            }
          }
        }
        ErrorLine(text: error)
        if let notice = session.notice {
          Text(notice).font(.subheadline).foregroundStyle(Theme.accent)
        }
        if rows.isEmpty {
          Text("No orders in this list.")
            .foregroundStyle(Theme.secondary)
        }
        ForEach(rows) { order in
          Button { selected = order } label: { orderCard(order) }
            .buttonStyle(.plain)
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .navigationTitle("Orders")
    .navigationBarTitleDisplayMode(.inline)
    .sheet(item: $selected) { order in
      OrderDetailSheet(order: order, error: $error)
    }
    .accessibilityIdentifier("screen-orders")
  }

  private func orderCard(_ order: SupplierOrder) -> some View {
    Card {
      VStack(alignment: .leading, spacing: 6) {
        HStack {
          Text(order.poNumber).font(.headline)
          Spacer()
          Pill(text: order.status.label, filled: order.status == .awaitingReply)
        }
        Text(session.supplierName(order.supplierId).isEmpty ? "No supplier" : session.supplierName(order.supplierId))
        Text(order.items).lineLimit(2).foregroundStyle(Theme.secondary)
        Text(order.siteAddress).font(.subheadline).foregroundStyle(Theme.secondary)
        HStack {
          Text(order.job)
          Spacer()
          Text(WarehouseRules.formatDue(order.requiredDeliveryAt.isEmpty ? order.replyBy : order.requiredDeliveryAt))
        }
        .font(.subheadline)
        if WarehouseRules.isDeliveryOverdue(order) {
          Text("Overdue").font(.caption.weight(.semibold)).foregroundStyle(Theme.danger)
        } else if WarehouseRules.isReplyLate(order) {
          Text("Reply late").font(.caption.weight(.semibold)).foregroundStyle(Theme.danger)
        }
        if !WarehouseRules.chaseLine(order).isEmpty {
          Text(WarehouseRules.chaseLine(order)).font(.footnote).foregroundStyle(Theme.secondary)
        }
      }
    }
  }
}

struct OrderDetailSheet: View {
  @Environment(WarehouseSession.self) private var session
  @Environment(\.dismiss) private var dismiss
  var order: SupplierOrder
  @Binding var error: String?

  private var current: SupplierOrder {
    session.snapshot.orders.first { $0.id == order.id } ?? order
  }

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 12) {
          Text(current.poNumber).font(.title.bold())
          Text(current.status.label).foregroundStyle(Theme.accent)
          Text(session.supplierName(current.supplierId))
          labeled("Job", current.job)
          labeled("Site", current.siteAddress)
          labeled("Items", current.items)
          labeled("Due", WarehouseRules.formatDue(current.requiredDeliveryAt))
          labeled("Reply by", WarehouseRules.formatDue(current.replyBy))
          if !WarehouseRules.chaseLine(current).isEmpty {
            Text(WarehouseRules.chaseLine(current)).font(.subheadline)
          }
          if current.status == .awaitingReply {
            PrimaryButton(title: "Record a chase") { Task { await run { await session.recordChase(current) } } }
            PrimaryButton(title: "Mark confirmed") { Task { await run { await session.markOrder(current, status: .confirmed) } } }
          }
          if current.status == .awaitingReply || current.status == .confirmed {
            PrimaryButton(title: "Mark partial") { Task { await run { await session.markOrder(current, status: .partial) } } }
          }
          if current.status != .delivered && current.status != .cancelled {
            PrimaryButton(title: "Mark delivered") { Task { await run { await session.markOrder(current, status: .delivered) } } }
          }
          ErrorLine(text: error)
        }
        .padding(20)
      }
      .background(Theme.canvas)
      .navigationTitle("Order")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button("Close") { dismiss() }
        }
      }
    }
  }

  private func labeled(_ title: String, _ value: String) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(title).font(.caption).foregroundStyle(Theme.secondary)
      Text(value.isEmpty ? "—" : value)
    }
  }

  private func run(_ work: () async -> String?) async {
    error = await work()
    if error == nil { dismiss() }
  }
}

struct ReorderView: View {
  @Environment(WarehouseSession.self) private var session

  var body: some View {
    let rows = WarehouseRules.reorderSuggestions(session.snapshot)
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "Reorder")
        Text("Suggested reorder for installation consumables that are under the minimum. This is the only place reorder status is shown.")
          .font(.subheadline)
          .foregroundStyle(Theme.secondary)
        if rows.isEmpty {
          Text("Nothing to reorder.")
            .foregroundStyle(Theme.secondary)
        }
        ForEach(rows) { row in
          Card {
            VStack(alignment: .leading, spacing: 6) {
              Text(row.material.title).font(.headline)
              Text(row.material.sku).font(.subheadline).foregroundStyle(Theme.secondary)
              Text("On hand \(WarehouseRules.formatQty(row.onHand)) \(WarehouseRules.unitInfo(row.material.unit).label)")
              Text("Minimum \(WarehouseRules.formatQty(row.material.minStock))")
              Text("Suggested \(WarehouseRules.formatQty(row.suggested))")
                .font(.headline)
                .foregroundStyle(Theme.accent)
            }
          }
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .navigationTitle("Reorder")
    .navigationBarTitleDisplayMode(.inline)
    .accessibilityIdentifier("screen-reorder")
  }
}
