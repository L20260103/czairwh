import Foundation
import Observation

enum Launch {
  static var screen: String? {
    if let value = ProcessInfo.processInfo.environment["CZ_SCREEN"], !value.isEmpty { return value }
    let args = ProcessInfo.processInfo.arguments
    if let index = args.firstIndex(of: "-CZScreen"), index + 1 < args.count { return args[index + 1] }
    return nil
  }

  static var useMock: Bool {
    let env = ProcessInfo.processInfo.environment
    if env["CZ_MOCK"] == "1" { return true }
    if env["XCTestConfigurationFilePath"] != nil { return true }
    if ProcessInfo.processInfo.arguments.contains("-CZMock") { return true }
    return false
  }
}

enum AppBootstrap {
  @MainActor
  static func make() -> WarehouseSession {
    if Launch.useMock {
      return WarehouseSession(source: MockWarehouse.screenshot())
    }
    return WarehouseSession(source: SupabaseHTTP(config: .production))
  }
}

@MainActor
@Observable
final class WarehouseSession {
  enum Phase: Equatable {
    case loading
    case ready
    case failed(String)
  }

  private(set) var snapshot = Snapshot.empty
  private(set) var phase: Phase = .loading
  var notice: String?
  private let source: any WarehouseSource
  private var lastChase: [String: Date] = [:]

  init(source: any WarehouseSource) {
    self.source = source
  }

  func load() async {
    phase = .loading
    do {
      snapshot = try await source.load()
      phase = .ready
    } catch {
      phase = .failed(error.localizedDescription)
    }
  }

  func supplierName(_ id: String) -> String {
    snapshot.suppliers.first { $0.id == id }?.name ?? ""
  }

  func employeeName(_ id: String) -> String {
    snapshot.employees.first { $0.id == id }?.name ?? ""
  }

  func material(_ id: String) -> Material? {
    snapshot.materials.first { $0.id == id }
  }

  func offers(for materialId: String) -> [SupplierOffer] {
    snapshot.offers.filter { $0.materialId == materialId }
  }

  func placements(for materialId: String) -> [Placement] {
    snapshot.placements.filter { $0.materialId == materialId }
  }

  func postMovement(_ draft: MovementDraft) async -> String? {
    switch WarehouseRules.post(snapshot, draft: draft, id: UUID().uuidString.lowercased(), at: Date()) {
    case .failure(let errors):
      return errors["form"]
        ?? errors["quantity"]
        ?? errors["jobNumber"]
        ?? errors["recipient"]
        ?? errors["operator"]
        ?? errors["materialId"]
        ?? "Could not save this movement."
    case .success(let value):
      do {
        try await source.insertMovement(value.movement)
        snapshot = value.snapshot
        notice = "\(value.movement.type.label) saved."
        return nil
      } catch {
        return error.localizedDescription
      }
    }
  }

  func savePo(_ draft: WarehouseRules.PoDraft) async -> String? {
    switch WarehouseRules.validatePoReceipt(draft) {
    case .failure(let errors):
      return errors.values.first
    case .success(let value):
      let receipt = PoReceipt(
        id: UUID().uuidString.lowercased(),
        poNumber: value.poNumber,
        supplierId: value.supplierId,
        jobNumber: value.jobNumber,
        siteAddress: value.siteAddress,
        receivedOn: value.receivedOn,
        orderedBy: value.orderedBy,
        operatorName: value.operatorName,
        items: value.items,
        slipNote: value.slipNote,
        location: value.location,
        createdAt: WarehouseRules.isoString(Date())
      )
      do {
        try await source.insertPoReceipt(receipt)
        snapshot.poReceipts.insert(receipt, at: 0)
        notice = "Receipt saved. Nothing was added to stock."
        return nil
      } catch {
        return error.localizedDescription
      }
    }
  }

  func saveTool(_ draft: WarehouseRules.ToolDraft, at: Date) async -> String? {
    switch WarehouseRules.validateTool(draft) {
    case .failure(let errors):
      return errors.values.first
    case .success(let value):
      let checkout = ToolCheckout(
        id: UUID().uuidString.lowercased(),
        toolName: value.toolName,
        employeeId: value.employeeId,
        checkedOutAt: WarehouseRules.isoString(at),
        job: value.job,
        returnedAt: "",
        note: value.note,
        operatorName: value.operatorName
      )
      do {
        try await source.insertTool(checkout)
        snapshot.toolCheckouts.insert(checkout, at: 0)
        notice = "Tool signed out. This is not a stock movement."
        return nil
      } catch {
        return error.localizedDescription
      }
    }
  }

  func returnTool(_ checkout: ToolCheckout) async -> String? {
    let now = WarehouseRules.isoString(Date())
    do {
      try await source.markToolReturned(id: checkout.id, at: now)
      if let index = snapshot.toolCheckouts.firstIndex(where: { $0.id == checkout.id }) {
        snapshot.toolCheckouts[index].returnedAt = now
      }
      notice = "Marked returned. Stock was not changed."
      return nil
    } catch {
      return error.localizedDescription
    }
  }

  func saveService(_ draft: WarehouseRules.ServiceDraft) async -> String? {
    switch WarehouseRules.validateService(draft) {
    case .failure(let errors):
      return errors.values.first
    case .success(let value):
      let id = UUID().uuidString.lowercased()
      let receipt = ServicePartReceipt(
        id: id,
        poNumber: value.poNumber,
        manufacturer: value.manufacturer,
        receivedAt: value.receivedAt,
        job: value.job,
        receivedBy: value.receivedBy,
        notes: value.notes,
        createdAt: WarehouseRules.isoString(Date()),
        lines: value.lines.map { line in
          ServicePartLine(id: UUID().uuidString.lowercased(), partName: line.name, partNumber: line.number, quantity: line.quantity)
        }
      )
      do {
        try await source.insertService(receipt)
        snapshot.serviceReceipts.insert(receipt, at: 0)
        notice = "Service parts saved. Nothing was added to stock."
        return nil
      } catch {
        return error.localizedDescription
      }
    }
  }

  func recordChase(_ order: SupplierOrder) async -> String? {
    guard order.status == .awaitingReply else { return "This order is not awaiting a reply." }
    if let previous = lastChase[order.id], Date().timeIntervalSince(previous) < 3 {
      notice = "Chase recorded"
      return nil
    }
    let count = (order.chaseCount > 0 ? order.chaseCount : (order.lastChasedAt.isEmpty ? 0 : 1)) + 1
    let now = WarehouseRules.isoString(Date())
    do {
      try await source.patchOrder(id: order.id, status: .awaitingReply, confirmedAt: nil, lastChasedAt: now, chaseCount: count)
      if let index = snapshot.orders.firstIndex(where: { $0.id == order.id }) {
        snapshot.orders[index].chaseCount = count
        snapshot.orders[index].lastChasedAt = now
      }
      lastChase[order.id] = Date()
      notice = "Chase recorded"
      return nil
    } catch {
      return error.localizedDescription
    }
  }

  func markOrder(_ order: SupplierOrder, status: OrderStatus) async -> String? {
    let now = WarehouseRules.isoString(Date())
    let confirmed = order.confirmedAt.isEmpty && status != .awaitingReply && status != .cancelled ? now : order.confirmedAt
    do {
      try await source.patchOrder(
        id: order.id,
        status: status,
        confirmedAt: confirmed.isEmpty ? nil : confirmed,
        lastChasedAt: nil,
        chaseCount: nil
      )
      if let index = snapshot.orders.firstIndex(where: { $0.id == order.id }) {
        snapshot.orders[index].status = status
        if !confirmed.isEmpty { snapshot.orders[index].confirmedAt = confirmed }
      }
      notice = "Marked \(status.label.lowercased())."
      return nil
    } catch {
      return error.localizedDescription
    }
  }
}
