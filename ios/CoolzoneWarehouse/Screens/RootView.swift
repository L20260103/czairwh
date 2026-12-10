import SwiftUI

struct RootView: View {
  @Environment(WarehouseSession.self) private var session
  @State private var tab: PhoneTab = .products
  @State private var path: [AppRoute] = []
  @State private var more = false
  @State private var routed = false
  @State private var rootedDetail: String?

  var body: some View {
    NavigationStack(path: $path) {
      Group {
        if let rootedDetail {
          ProductDetailView(materialId: rootedDetail)
        } else {
          switch tab {
          case .dashboard: DashboardView()
          case .common: CommonView()
          case .stock: StockForm(lockedMaterialId: nil, initialType: .receipt)
          case .products: ProductsView()
          case .more: ProductsView()
          }
        }
      }
      .background(Theme.canvas)
      .navigationDestination(for: AppRoute.self) { route in
        switch route {
        case .product(let id): ProductDetailView(materialId: id)
        case .history: HistoryView()
        case .reorder: ReorderView()
        case .orders: OrdersView()
        case .map: MapView()
        case .receipts: ReceiptsView()
        case .tools: ToolsView()
        case .services: ServicesView()
        }
      }
    }
    .background(Theme.canvas)
    .safeAreaInset(edge: .bottom, spacing: 0) {
      if path.isEmpty && rootedDetail == nil { tabBar }
    }
    .sheet(isPresented: $more) {
      MoreSheet { route in
        more = false
        path.append(route)
      }
      .presentationDetents([.medium, .large])
    }
    .task {
      await session.load()
      applyScreenshot()
    }
  }

  private var tabBar: some View {
    HStack(spacing: 0) {
      ForEach(PhoneTab.allCases) { item in
        Button {
          if item == .more {
            more = true
          } else {
            tab = item
            path = []
          }
        } label: {
          VStack(spacing: 2) {
            Image(systemName: item.symbol)
              .font(.system(size: 20))
            Text(item.label)
              .font(.system(size: 10, weight: .medium))
          }
          .frame(maxWidth: .infinity, minHeight: 44)
          .foregroundStyle(tab == item && item != .more ? Theme.accent : Theme.secondary)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(item.label)
      }
    }
    .padding(.top, 6)
    .background(.white)
    .overlay(alignment: .top) { Theme.hairline.frame(height: 1) }
  }

  private func applyScreenshot() {
    guard !routed, let screen = Launch.screen else { return }
    routed = true
    let tape = session.snapshot.materials.first { $0.czCode == "CZ00021" }?.id
    switch screen {
    case "dashboard": tab = .dashboard
    case "common": tab = .common
    case "products": tab = .products
    case "stock": tab = .stock
    case "detail":
      rootedDetail = tape
    case "history": path = [.history]
    case "reorder": path = [.reorder]
    case "orders": path = [.orders]
    case "map": path = [.map]
    case "receipts": path = [.receipts]
    case "tools": path = [.tools]
    case "services": path = [.services]
    default: tab = .products
    }
  }
}

struct MoreSheet: View {
  var select: (AppRoute) -> Void
  private let items: [(String, String, AppRoute)] = [
    ("clock.arrow.circlepath", "History", .history),
    ("list.bullet.clipboard", "Reorder", .reorder),
    ("envelope", "Orders", .orders),
    ("map", "Warehouse map", .map),
    ("doc.text", "Receipts", .receipts),
    ("wrench", "Tools", .tools),
    ("lifepreserver", "Services", .services),
  ]

  var body: some View {
    NavigationStack {
      List {
        ForEach(items, id: \.1) { item in
          Button {
            select(item.2)
          } label: {
            Label(item.1, systemImage: item.0)
              .frame(minHeight: 44)
          }
        }
      }
      .navigationTitle("More")
      .navigationBarTitleDisplayMode(.inline)
    }
  }
}

struct DashboardView: View {
  @Environment(WarehouseSession.self) private var session

  var body: some View {
    let stocked = WarehouseRules.stockedMaterialIds(session.snapshot).count
    let recent = Array(WarehouseRules.movementsNewestFirst(session.snapshot).prefix(3))
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "Dashboard")
        if let notice = session.notice { noticeCard(notice) }
        HStack(spacing: 12) {
          metric("Stocked", "\(stocked)")
          metric("Movements", "\(session.snapshot.movements.count)")
        }
        Card {
          VStack(alignment: .leading, spacing: 10) {
            Text("Recent")
              .font(.headline)
            if recent.isEmpty {
              Text("No movements yet.")
                .foregroundStyle(Theme.secondary)
            }
            ForEach(recent) { movement in
              movementLine(movement)
            }
          }
        }
        Card {
          VStack(alignment: .leading, spacing: 8) {
            Text("Common")
              .font(.headline)
            let rows = commonMaterials().prefix(4)
            if rows.isEmpty {
              Text("No common items yet.")
                .foregroundStyle(Theme.secondary)
            }
            ForEach(Array(rows)) { material in
              HStack {
                Text(material.title).lineLimit(2)
                Spacer()
                Text(qty(material)).foregroundStyle(Theme.secondary)
              }
              .font(.subheadline)
            }
          }
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .accessibilityIdentifier("screen-dashboard")
  }

  private func metric(_ title: String, _ value: String) -> some View {
    Card {
      VStack(alignment: .leading, spacing: 4) {
        Text(title).font(.subheadline).foregroundStyle(Theme.secondary)
        Text(value).font(.system(size: 28, weight: .bold))
      }
    }
  }

  private func movementLine(_ movement: Movement) -> some View {
    let name = session.material(movement.materialId)?.title ?? "Material"
    return HStack {
      Pill(text: movement.type.label)
      Text(name).lineLimit(1)
      Spacer()
      Text(WarehouseRules.formatQty(movement.quantity))
        .foregroundStyle(Theme.secondary)
    }
    .font(.subheadline)
  }

  private func commonMaterials() -> [Material] {
    session.snapshot.commonItems.compactMap { code in
      session.snapshot.materials.first { $0.czCode == code || $0.sku == code }
    }
  }

  private func qty(_ material: Material) -> String {
    let unit = WarehouseRules.unitInfo(material.unit).label
    return "\(WarehouseRules.formatQty(WarehouseRules.onHand(session.snapshot, materialId: material.id))) \(unit)"
  }

  private func noticeCard(_ text: String) -> some View {
    Text(text)
      .font(.subheadline)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(12)
      .background(Theme.accent.opacity(0.12))
      .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
  }
}

struct CommonView: View {
  @Environment(WarehouseSession.self) private var session

  var body: some View {
    let rows = session.snapshot.commonItems.compactMap { code in
      session.snapshot.materials.first { $0.czCode == code || $0.sku == code }
    }
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "Common")
        if rows.isEmpty {
          Text("No starred materials yet.")
            .foregroundStyle(Theme.secondary)
        } else {
          productCard(rows)
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .accessibilityIdentifier("screen-common")
  }

  private func productCard(_ rows: [Material]) -> some View {
    VStack(spacing: 0) {
      ForEach(rows) { material in
        NavigationLink(value: AppRoute.product(material.id)) {
          ProductRow(material: material)
        }
        .buttonStyle(.plain)
        if material.id != rows.last?.id { Divider().padding(.leading, 16) }
      }
    }
    .background(.white)
    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
  }
}
