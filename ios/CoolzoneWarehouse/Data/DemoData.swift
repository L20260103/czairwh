import Foundation

enum DemoData {
  static let supplierIdeal = "sup-ideal"
  static let supplierVic = "sup-vic"
  static let jack = "emp-jack"
  static let sam = "emp-sam"
  static let tape = "mat-tape"
  static let alu = "mat-alu"
  static let duct = "mat-duct"
  static let ties = "mat-ties"
  static let catConsumables = "cat-cons"
  static let catTape = "cat-tape"
  static let catDuct = "cat-duct"

  static func snapshot() -> Snapshot {
    let categories = [
      Category(id: catConsumables, nameZh: "安装耗材", nameEn: "Installation Consumables", parentId: nil, sortOrder: 1),
      Category(id: catTape, nameZh: "胶带", nameEn: "Tape", parentId: catConsumables, sortOrder: 1),
      Category(id: catDuct, nameZh: "风管", nameEn: "Ducting", parentId: nil, sortOrder: 2),
    ]
    let materials = [
      Material(id: tape, sku: "CZ00021", czCode: "CZ00021", nameEn: "Cloth tape 48mm", nameZh: "布胶带 48mm", categoryId: catTape, unit: "piece", minStock: 20, active: true),
      Material(id: alu, sku: "CZ00022", czCode: "CZ00022", nameEn: "Aluminium tape 48mm", nameZh: "铝箔胶带 48mm", categoryId: catTape, unit: "piece", minStock: 10, active: true),
      Material(id: duct, sku: "CZ01001", czCode: "CZ01001", nameEn: "Flexible duct 150mm", nameZh: "软风管 150mm", categoryId: catDuct, unit: "metre", minStock: 8, active: true),
      Material(id: ties, sku: "CZ00023", czCode: "CZ00023", nameEn: "Cable ties", nameZh: "扎带", categoryId: catConsumables, unit: "pack", minStock: 0, active: true),
    ]
    let suppliers = [
      Supplier(id: supplierIdeal, name: "Ideal Vent Supply"),
      Supplier(id: supplierVic, name: "Vic Air Supply"),
    ]
    let offers = [
      SupplierOffer(id: "off-1", materialId: tape, supplierId: supplierIdeal, supplierCode: "IV-TAPE-48", priceExGst: 8.50),
      SupplierOffer(id: "off-2", materialId: alu, supplierId: supplierIdeal, supplierCode: "IV-ALU-48", priceExGst: 6.20),
      SupplierOffer(id: "off-3", materialId: duct, supplierId: supplierVic, supplierCode: "VA-FLEX-150", priceExGst: 12.00),
    ]
    let movements = [
      movement("mv-1", "2026-12-01T00:00:00Z", .receipt, tape, 30, 0, 30, job: "", recipient: ""),
      movement("mv-2", "2026-12-02T01:00:00Z", .issue, tape, 26, 30, 4, job: "JB13037", recipient: "Sam Sun"),
      movement("mv-3", "2026-12-01T02:00:00Z", .receipt, alu, 40, 0, 40, job: "", recipient: ""),
      movement("mv-4", "2026-12-03T03:00:00Z", .receipt, duct, 10, 0, 10, job: "", recipient: ""),
      movement("mv-5", "2026-12-04T04:00:00Z", .issue, duct, 7.5, 10, 2.5, job: "JB13040", recipient: "Lawrence Lao"),
      movement("mv-6", "2026-12-05T05:00:00Z", .receipt, ties, 100, 0, 100, job: "", recipient: ""),
    ]
    let employees = [
      Employee(id: jack, name: "Jack Li", active: true, sortOrder: 0),
      Employee(id: sam, name: "Sam Sun", active: true, sortOrder: 1),
      Employee(id: "emp-lawrence", name: "Lawrence Lao", active: true, sortOrder: 2),
      Employee(id: "emp-ping", name: "Ping", active: false, sortOrder: 3),
    ]
    let cells = [
      StorageCell(code: "A1-1", zone: "Left wall", bay: "A", column: 1, level: 1, sort: 1, notes: ""),
      StorageCell(code: "K1-2", zone: "Pipe", bay: "K", column: 1, level: 2, sort: 2, notes: "3 rolls, not in stock"),
      StorageCell(code: "K2-2", zone: "Pipe", bay: "K", column: 2, level: 2, sort: 3, notes: "3 rolls, not in stock"),
      StorageCell(code: "I1-1", zone: "Floor", bay: "I", column: 1, level: 1, sort: 4, notes: "Recycling bin"),
      StorageCell(code: "G1-1", zone: "Right wall", bay: "G", column: 1, level: 1, sort: 5, notes: ""),
    ]
    let placements = [
      Placement(id: "pl-1", materialId: tape, locationCode: "A1-1", quantity: 4),
      Placement(id: "pl-2", materialId: duct, locationCode: "G1-1", quantity: 2.5),
    ]
    let orders = [
      SupplierOrder(id: "ord-1", poNumber: "PO15010", supplierId: supplierIdeal, job: "JB13037", siteAddress: "12 Example St", items: "Cloth tape 48mm × 20", requiredDeliveryAt: "2026-12-18T03:00:00Z", replyBy: "2026-12-11T03:00:00Z", status: .awaitingReply, confirmedAt: "", lastChasedAt: "", chaseCount: 0, notes: "", createdBy: "Jack Li"),
      SupplierOrder(id: "ord-2", poNumber: "PO15011", supplierId: supplierVic, job: "JB13040", siteAddress: "33 King St, Camberwell", items: "Flexible duct 150mm × 8", requiredDeliveryAt: "2026-12-16T03:00:00Z", replyBy: "2026-12-08T03:00:00Z", status: .awaitingReply, confirmedAt: "", lastChasedAt: "2026-12-09T02:00:00Z", chaseCount: 2, notes: "", createdBy: "Jack Li"),
      SupplierOrder(id: "ord-3", poNumber: "PO15012", supplierId: supplierIdeal, job: "JB13041", siteAddress: "8 River Rd", items: "Aluminium tape × 10", requiredDeliveryAt: "2026-12-15T03:00:00Z", replyBy: "2026-12-09T03:00:00Z", status: .confirmed, confirmedAt: "2026-12-08T01:00:00Z", lastChasedAt: "", chaseCount: 0, notes: "", createdBy: "Jack Li"),
      SupplierOrder(id: "ord-4", poNumber: "PO15013", supplierId: supplierIdeal, job: "JB13042", siteAddress: "4 Bay St", items: "Cable ties × 6", requiredDeliveryAt: "2026-12-12T03:00:00Z", replyBy: "2026-12-07T03:00:00Z", status: .partial, confirmedAt: "2026-12-06T01:00:00Z", lastChasedAt: "", chaseCount: 0, notes: "Backorder of 2 packs", createdBy: "Jack Li"),
      SupplierOrder(id: "ord-5", poNumber: "PO15014", supplierId: supplierVic, job: "JB13020", siteAddress: "1 High St", items: "Grilles", requiredDeliveryAt: "2026-12-02T03:00:00Z", replyBy: "2026-11-28T03:00:00Z", status: .delivered, confirmedAt: "2026-11-27T01:00:00Z", lastChasedAt: "", chaseCount: 0, notes: "", createdBy: "Jack Li"),
      SupplierOrder(id: "ord-6", poNumber: "PO15015", supplierId: supplierIdeal, job: "JB12990", siteAddress: "9 Lane St", items: "Cancelled tape", requiredDeliveryAt: "", replyBy: "2026-11-20T03:00:00Z", status: .cancelled, confirmedAt: "", lastChasedAt: "", chaseCount: 0, notes: "", createdBy: "Jack Li"),
    ]
    let receipts = [
      PoReceipt(id: "por-1", poNumber: "PO14931", supplierId: supplierIdeal, jobNumber: "JB13037", siteAddress: "12 Example St", receivedOn: "2026-12-02", orderedBy: "Jack Li", operatorName: "Jack Li", items: "Cloth tape 48mm", slipNote: "Doc 10985", location: "A1-1", createdAt: "2026-12-02T06:00:00Z"),
    ]
    let tools = [
      ToolCheckout(id: "tool-1", toolName: "Scissor lift", employeeId: sam, checkedOutAt: "2026-12-08T00:00:00Z", job: "JB13037", returnedAt: "", note: "", operatorName: "Jack Li"),
      ToolCheckout(id: "tool-2", toolName: "Rotary hammer", employeeId: jack, checkedOutAt: "2026-12-01T00:00:00Z", job: "JB13020", returnedAt: "2026-12-03T00:00:00Z", note: "", operatorName: "Jack Li"),
    ]
    let services = [
      ServicePartReceipt(
        id: "svc-1",
        poNumber: "PO16001",
        manufacturer: "Daikin Australia",
        receivedAt: "2026-12-06",
        job: "JB13037",
        receivedBy: "Jack Li",
        notes: "Warranty parts",
        createdAt: "2026-12-06T01:00:00Z",
        lines: [
          ServicePartLine(id: "line-1", partName: "Fan motor", partNumber: "DK-100", quantity: 1),
          ServicePartLine(id: "line-2", partName: "Sensor", partNumber: "DK-220", quantity: 2),
        ]
      ),
    ]
    return Snapshot(
      categories: categories,
      materials: materials,
      suppliers: suppliers,
      offers: offers,
      movements: movements,
      employees: employees,
      lastOperator: "Sam Sun",
      commonItems: ["CZ00021", "CZ00022"],
      cells: cells,
      placements: placements,
      orders: orders,
      poReceipts: receipts,
      toolCheckouts: tools,
      serviceReceipts: services
    )
  }

  private static func movement(
    _ id: String,
    _ at: String,
    _ type: MovementType,
    _ materialId: String,
    _ quantity: Double,
    _ before: Double,
    _ after: Double,
    job: String,
    recipient: String
  ) -> Movement {
    Movement(
      id: id,
      at: at,
      type: type,
      materialId: materialId,
      quantity: quantity,
      beforeQty: before,
      afterQty: after,
      operatorName: "Jack Li",
      jobNumber: job,
      recipient: recipient,
      supplierId: "",
      supplierCode: "",
      unitPriceExGst: nil,
      reference: "",
      notes: "",
      locationCode: "",
      poNumber: ""
    )
  }
}

@MainActor
final class MockWarehouse: WarehouseSource {
  private var snapshot: Snapshot

  init(snapshot: Snapshot) {
    self.snapshot = snapshot
  }

  static func screenshot() -> MockWarehouse {
    MockWarehouse(snapshot: DemoData.snapshot())
  }

  func load() async throws -> Snapshot { snapshot }

  func insertMovement(_ movement: Movement) async throws {
    snapshot.movements.append(movement)
  }

  func insertPoReceipt(_ receipt: PoReceipt) async throws {
    snapshot.poReceipts.insert(receipt, at: 0)
  }

  func insertTool(_ checkout: ToolCheckout) async throws {
    snapshot.toolCheckouts.insert(checkout, at: 0)
  }

  func markToolReturned(id: String, at: String) async throws {
    guard let index = snapshot.toolCheckouts.firstIndex(where: { $0.id == id }) else { return }
    snapshot.toolCheckouts[index].returnedAt = at
  }

  func insertService(_ receipt: ServicePartReceipt) async throws {
    snapshot.serviceReceipts.insert(receipt, at: 0)
  }

  func patchOrder(id: String, status: OrderStatus, confirmedAt: String?, lastChasedAt: String?, chaseCount: Int?) async throws {
    guard let index = snapshot.orders.firstIndex(where: { $0.id == id }) else { return }
    snapshot.orders[index].status = status
    if let confirmedAt { snapshot.orders[index].confirmedAt = confirmedAt }
    if let lastChasedAt { snapshot.orders[index].lastChasedAt = lastChasedAt }
    if let chaseCount { snapshot.orders[index].chaseCount = chaseCount }
  }
}
