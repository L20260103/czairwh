import Foundation

enum MovementType: String, Codable, CaseIterable, Identifiable {
  case receipt
  case issue
  case `return`

  var id: String { rawValue }

  var label: String {
    switch self {
    case .receipt: return "Receipt"
    case .issue: return "Issue"
    case .return: return "Return"
    }
  }
}

struct Category: Identifiable, Equatable, Sendable {
  var id: String
  var nameZh: String
  var nameEn: String
  var parentId: String?
  var sortOrder: Int

  var title: String {
    let english = nameEn.trimmingCharacters(in: .whitespacesAndNewlines)
    return english.isEmpty ? nameZh : english
  }
}

struct Material: Identifiable, Equatable, Sendable {
  var id: String
  var sku: String
  var czCode: String
  var nameEn: String
  var nameZh: String
  var categoryId: String
  var unit: String
  var minStock: Double
  var active: Bool

  var title: String {
    let english = nameEn.trimmingCharacters(in: .whitespacesAndNewlines)
    return english.isEmpty ? nameZh : english
  }
}

struct Supplier: Identifiable, Equatable, Sendable {
  var id: String
  var name: String
}

struct SupplierOffer: Identifiable, Equatable, Sendable {
  var id: String
  var materialId: String
  var supplierId: String
  var supplierCode: String
  var priceExGst: Double
}

struct Movement: Identifiable, Equatable, Sendable {
  var id: String
  var at: String
  var type: MovementType
  var materialId: String
  var quantity: Double
  var beforeQty: Double
  var afterQty: Double
  var operatorName: String
  var jobNumber: String
  var recipient: String
  var supplierId: String
  var supplierCode: String
  var unitPriceExGst: Double?
  var reference: String
  var notes: String
  var locationCode: String
  var poNumber: String
}

struct Employee: Identifiable, Equatable, Sendable {
  var id: String
  var name: String
  var active: Bool
  var sortOrder: Int
}

struct StorageCell: Identifiable, Equatable, Sendable {
  var code: String
  var zone: String
  var bay: String
  var column: Int?
  var level: Int
  var sort: Int
  var notes: String

  var id: String { code }
}

struct Placement: Identifiable, Equatable, Sendable {
  var id: String
  var materialId: String
  var locationCode: String
  var quantity: Double
}

enum OrderStatus: String, Codable, CaseIterable, Identifiable, Sendable {
  case awaitingReply = "awaiting_reply"
  case confirmed
  case partial
  case delivered
  case cancelled

  var id: String { rawValue }

  var label: String {
    switch self {
    case .awaitingReply: return "Awaiting reply"
    case .confirmed: return "Confirmed"
    case .partial: return "Partial"
    case .delivered: return "Delivered"
    case .cancelled: return "Cancelled"
    }
  }
}

enum OrderFilter: String, CaseIterable, Identifiable {
  case all
  case awaitingReply
  case confirmed
  case chased
  case partial
  case delivered

  var id: String { rawValue }

  var label: String {
    switch self {
    case .all: return "All"
    case .awaitingReply: return "Awaiting reply"
    case .confirmed: return "Confirmed"
    case .chased: return "Chased"
    case .partial: return "Partial"
    case .delivered: return "Delivered"
    }
  }

  var status: OrderStatus? {
    switch self {
    case .all, .chased: return nil
    case .awaitingReply: return .awaitingReply
    case .confirmed: return .confirmed
    case .partial: return .partial
    case .delivered: return .delivered
    }
  }
}

struct SupplierOrder: Identifiable, Equatable, Sendable {
  var id: String
  var poNumber: String
  var supplierId: String
  var job: String
  var siteAddress: String
  var items: String
  var requiredDeliveryAt: String
  var replyBy: String
  var status: OrderStatus
  var confirmedAt: String
  var lastChasedAt: String
  var chaseCount: Int
  var notes: String
  var createdBy: String
}

struct PoReceipt: Identifiable, Equatable, Sendable {
  var id: String
  var poNumber: String
  var supplierId: String
  var jobNumber: String
  var siteAddress: String
  var receivedOn: String
  var orderedBy: String
  var operatorName: String
  var items: String
  var slipNote: String
  var location: String
  var createdAt: String
}

struct ToolCheckout: Identifiable, Equatable, Sendable {
  var id: String
  var toolName: String
  var employeeId: String
  var checkedOutAt: String
  var job: String
  var returnedAt: String
  var note: String
  var operatorName: String
}

struct ServicePartLine: Identifiable, Equatable, Sendable {
  var id: String
  var partName: String
  var partNumber: String
  var quantity: Int
}

struct ServicePartReceipt: Identifiable, Equatable, Sendable {
  var id: String
  var poNumber: String
  var manufacturer: String
  var receivedAt: String
  var job: String
  var receivedBy: String
  var notes: String
  var createdAt: String
  var lines: [ServicePartLine]
}

struct Snapshot: Equatable, Sendable {
  var categories: [Category]
  var materials: [Material]
  var suppliers: [Supplier]
  var offers: [SupplierOffer]
  var movements: [Movement]
  var employees: [Employee]
  var lastOperator: String
  var commonItems: [String]
  var cells: [StorageCell]
  var placements: [Placement]
  var orders: [SupplierOrder]
  var poReceipts: [PoReceipt]
  var toolCheckouts: [ToolCheckout]
  var serviceReceipts: [ServicePartReceipt]

  static let empty = Snapshot(
    categories: [],
    materials: [],
    suppliers: [],
    offers: [],
    movements: [],
    employees: [],
    lastOperator: "",
    commonItems: [],
    cells: [],
    placements: [],
    orders: [],
    poReceipts: [],
    toolCheckouts: [],
    serviceReceipts: []
  )
}

struct MovementDraft: Equatable {
  var type: MovementType
  var materialId: String
  var quantity: String
  var operatorName: String
  var jobNumber: String
  var recipient: String
  var reference: String
  var notes: String
}

struct ReorderSuggestion: Equatable, Identifiable {
  var material: Material
  var onHand: Double
  var suggested: Double
  var id: String { material.id }
}

struct JobBalance: Equatable {
  var issued: Double
  var returned: Double
  var returnable: Double
}

enum AppRoute: Hashable {
  case product(String)
  case history
  case reorder
  case orders
  case map
  case receipts
  case tools
  case services
}

enum PhoneTab: String, CaseIterable, Identifiable {
  case dashboard
  case common
  case stock
  case products
  case more

  var id: String { rawValue }

  var label: String {
    switch self {
    case .dashboard: return "Dashboard"
    case .common: return "Common"
    case .stock: return "Stock"
    case .products: return "Products"
    case .more: return "More"
    }
  }

  var symbol: String {
    switch self {
    case .dashboard: return "square.grid.2x2"
    case .common: return "star"
    case .stock: return "arrow.left.arrow.right"
    case .products: return "shippingbox"
    case .more: return "ellipsis"
    }
  }
}
